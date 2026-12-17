import {Feature} from '../feature';
import {addClass, removeClass, hasClass, removeElm} from '../dom';
import {EMPTY_FN} from '../types';
import {defaultsStr, defaultsFn} from '../settings';
import {
    ACTIVE_HEADER_CLASS,
    ACTIVE_CELL_CLASS,
    activeColumnCellSelector
} from '../components/active-column-contract.js';

const ACTIVE_COLUMN_TAG = 'tf-active-column';

/**
 * Visual indicator for filtered columns
 * @export
 * @class MarkActiveColumns
 * @extends {Feature}
 */
export class MarkActiveColumns extends Feature {

    /**
     * Create an instance of MarkActiveColumns
     * @param {TableFilter} tf TableFilter instance
     */
    constructor(tf) {
        super(tf, MarkActiveColumns);

        let config = this.config.mark_active_columns || {};

        /**
         * Css class for filtered (active) columns
         * @type {String}
         */
        this.headerCssClass = defaultsStr(config.header_css_class,
            ACTIVE_HEADER_CLASS);

        /**
         * Css class for filtered (active) column cells
         * @type {String}
         */
        this.cellCssClass = defaultsStr(config.cell_css_class,
            ACTIVE_CELL_CLASS);

        /**
         * Enable/disable column highlighting
         * @type {Boolean}
         */
        this.highlightColumn = Boolean(config.highlight_column);

        /**
         * Callback fired before a column is marked as filtered
         * @type {Function}
         */
        this.onBeforeActiveColumn = defaultsFn(config.on_before_active_column,
            EMPTY_FN);

        /**
         * Callback fired after a column is marked as filtered
         * @type {Function}
         */
        this.onAfterActiveColumn = defaultsFn(config.on_after_active_column,
            EMPTY_FN);

        /**
         * `<tf-active-column>` hosts, keyed by column index.
         * @type {Array}
         * @private
         */
        this.ceHosts = [];

        /**
         * Whether active columns render through `<tf-active-column>`.
         * Resolved in `init()`.
         * @type {Boolean}
         * @private
         */
        this.useCE = false;

        /**
         * Host configuration key last synced onto the markers.
         * @type {?String}
         * @private
         */
        this._ceSyncedConfig = null;

        /**
         * Bound `before-filtering` handler
         * @type {Function}
         * @private
         */
        this._onBeforeFiltering = () => this.clearActiveColumns();

        /**
         * Bound `cell-processed` handler
         * @type {Function}
         * @private
         */
        this._onCellProcessed = (tf, colIndex) =>
            this.markActiveColumn(colIndex);
    }

    /**
     * Initialise MarkActiveColumns instance
     */
    init() {
        if (this.initialized) {
            return;
        }

        // TODO(#965): drop `clearLegacyActiveColumns`,
        // `markLegacyActiveColumn` and `eachColumnCell` once
        // `<tf-active-column>` is part of the published bundle.
        this.useCE = this.canUseCE();

        this.emitter.on(['before-filtering'], this._onBeforeFiltering);
        this.emitter.on(['cell-processed'], this._onCellProcessed);

        /** @inherited */
        this.initialized = true;
    }

    /**
     * Whether active columns render through `<tf-active-column>`.
     * A definition is accepted when it exposes the bridge methods and
     * the shadow slot the bridge renders into.
     * @returns {Boolean} True when the bridge renders through the element
     * @private
     */
    canUseCE() {
        const El = typeof customElements === 'undefined' ? null :
            customElements.get(ACTIVE_COLUMN_TAG);
        if (!El ||
            typeof El.prototype.setActive !== 'function' ||
            typeof El.prototype.setHeaderCssClass !== 'function' ||
            typeof El.prototype.setCellCssClass !== 'function' ||
            typeof El.prototype.setColIndex !== 'function' ||
            typeof El.prototype.setHighlightColumn !== 'function') {
            return false;
        }

        let probe;
        try {
            probe = document.createElement(ACTIVE_COLUMN_TAG);
        } catch (e) {
            return false;
        }
        const shadow = probe.shadowRoot;
        return Boolean(shadow &&
            shadow.querySelector('[part="content-slot"]'));
    }

    /**
     * Key of the configuration synced onto the marker attributes.
     * @returns {String} Current configuration key
     * @private
     */
    _ceConfigKey() {
        return `${this.headerCssClass}\u0000${this.cellCssClass}` +
            `\u0000${this.highlightColumn}`;
    }

    /**
     * Find the `<tf-active-column>` markers in a header cell.
     * @param {Element} header Header cell
     * @returns {Array<Element>} Markers in the header
     * @private
     */
    findCEHosts(header) {
        return Array.from(header.querySelectorAll(ACTIVE_COLUMN_TAG))
            .filter((marker) => marker.closest('th, td') === header);
    }

    /**
     * Find an existing `<tf-active-column>` marker in a header cell.
     * @param {Element} header Header cell
     * @returns {?Element} Existing marker in the header, or null
     * @private
     */
    findCEHost(header) {
        return this.findCEHosts(header)[0] || null;
    }

    /**
     * Create or reuse the `<tf-active-column>` host of each column and
     * sync every host from the current configuration. Headers resolve
     * through `getHeaderElement()`.
     * @private
     */
    ensureCEHosts() {
        let tf = this.tf;
        tf.eachCol((idx) => {
            let header = tf.getHeaderElement(idx);
            if (!header) {
                return;
            }
            let host = this.ceHosts[idx];
            if (!host || !header.contains(host)) {
                if (host && host.parentNode) {
                    removeElm(host);
                }
                host = this.findCEHost(header);
                if (host) {
                    host.setActive(false);
                } else {
                    host = document.createElement(ACTIVE_COLUMN_TAG);
                    header.appendChild(host);
                }
                host.setAttribute('for', tf.dom().id);
                host.setColIndex(idx);
                this.ceHosts[idx] = host;
            }
            host.setHeaderCssClass(this.headerCssClass);
            host.setCellCssClass(this.cellCssClass);
            host.setHighlightColumn(this.highlightColumn);
        });
        this._ceSyncedConfig = this._ceConfigKey();
    }

    /**
     * Clear filtered columns visual indicator (background color)
     */
    clearActiveColumns() {
        if (this.useCE) {
            this.clearCEActiveColumns();
        } else {
            this.clearLegacyActiveColumns();
        }
    }

    /**
     * Clear active column markers.
     * @private
     */
    clearCEActiveColumns() {
        this.ceHosts.forEach((host) => {
            if (host) {
                host.setActive(false);
            }
        });
        this.tf.eachCol((idx) => {
            const header = this.tf.getHeaderElement(idx);
            if (header) {
                this.findCEHosts(header).forEach(
                    (host) => host.setActive(false));
            }
        });
    }

    /**
     * Clear active column classes from headers and cells.
     * @private
     */
    clearLegacyActiveColumns() {
        let tf = this.tf;
        tf.eachCol((idx) => {
            removeClass(tf.getHeaderElement(idx), this.headerCssClass);

            if (this.highlightColumn) {
                this.eachColumnCell(idx,
                    (cell) => removeClass(cell, this.cellCssClass));
            }
        });
    }

    /**
     * Mark currently filtered column
     * @param  {Number} colIndex Column index
     */
    markActiveColumn(colIndex) {
        if (this.useCE) {
            this.markCEActiveColumn(colIndex);
        } else {
            this.markLegacyActiveColumn(colIndex);
        }
    }

    /**
     * Mark a filtered column through its `<tf-active-column>` marker.
     * @param {Number} colIndex Column index
     * @private
     */
    markCEActiveColumn(colIndex) {
        let host = this.ceHosts[colIndex];
        const header = this.tf.getHeaderElement(colIndex);
        const synced = this._ceSyncedConfig === this._ceConfigKey();
        if (!host || !host.isConnected || !header ||
            !header.contains(host) || !synced) {
            this.ensureCEHosts();
            host = this.ceHosts[colIndex];
        }
        if (!host || host.hasAttribute('active')) {
            return;
        }
        this.onBeforeActiveColumn(this, colIndex);
        host.setActive(true);
        this.onAfterActiveColumn(this, colIndex);
    }

    /**
     * Mark a filtered column directly on the header and cell classes.
     * @param {Number} colIndex Column index
     * @private
     */
    markLegacyActiveColumn(colIndex) {
        let tf = this.tf;
        let header = tf.getHeaderElement(colIndex);
        if (hasClass(header, this.headerCssClass)) {
            return;
        }

        this.onBeforeActiveColumn(this, colIndex);

        addClass(header, this.headerCssClass);

        if (this.highlightColumn) {
            this.eachColumnCell(colIndex,
                (cell) => addClass(cell, this.cellCssClass));
        }

        this.onAfterActiveColumn(this, colIndex);
    }

    /**
     * Column cells iterator
     * TODO: make public and move into TableFilter if used elsewhere
     * @param {Number} colIndex
     * @param {Function} fn
     * @param {DOMElement} tbl
     * @private
     */
    eachColumnCell(colIndex, fn = EMPTY_FN, tbl = this.tf.dom()) {
        // TODO: remove [].forEach when polyfill for PhanthomJs is available
        [].forEach.call(
            tbl.querySelectorAll(activeColumnCellSelector(colIndex)), fn);
    }

    /**
     * Remove feature
     */
    destroy() {
        if (!this.initialized) {
            return;
        }

        this.clearActiveColumns();
        this.emitter.off(['before-filtering'], this._onBeforeFiltering);
        this.emitter.off(['cell-processed'], this._onCellProcessed);

        if (this.useCE) {
            this.ceHosts.forEach((host) => {
                if (host && host.parentNode) {
                    removeElm(host);
                }
            });
            this.ceHosts = [];
            this._ceSyncedConfig = null;
        }

        /** @inherited */
        this.initialized = false;
    }
}
