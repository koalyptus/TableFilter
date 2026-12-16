import {Feature} from '../../feature';
import {createElm, removeElm, elm} from '../../dom';
import {EMPTY_FN, isNull} from '../../types';
import {addEvt, removeEvt} from '../../event';
import {sanitizeHtml} from '../../sanitize';
import {
    defaultsBool, defaultsStr, defaultsFn, defaultsNb,
} from '../../settings';
import {RIGHT} from '../../modules/toolbar';

/**
 * Default CSS class names of the legacy filters visibility markup. The
 * element reproduces these looks in its shadow parts, so a configured
 * button class other than the default keeps the legacy structure.
 * @type {Object}
 */
const LEGACY_CSS_CLASSES = {
    btn: 'btnExpClpFlt',
    cont: 'expClpFlt'
};

/**
 * Filters Visibility extension
 */
export default class FiltersVisibility extends Feature {

    /**
     * Creates an instance of FiltersVisibility
     * @param {TableFilter} tf TableFilter instance
     * @param {Object} Configuration object
     */
    constructor(tf, f) {
        super(tf, FiltersVisibility);

        /**
         * Module name
         * @type {String}
         */
        this.name = f.name;

        /**
         * Module description
         * @type {String}
         */
        this.desc = defaultsStr(f.description,
            'Filters row visibility manager');

        /**
         * Extension's stylesheet filename
         * @type {String}
         */
        this.stylesheet = defaultsStr(f.stylesheet , 'filtersVisibility.css');

        /**
         * Expand icon filename
         * @type {String}
         */
        this.icnExpand = defaultsStr(f.expand_icon_name, 'icn_exp.png');

        /**
         * Collapse icon filename
         * @type {String}
         */
        this.icnCollapse = defaultsStr(f.collapse_icon_name, 'icn_clp.png');

        /**
         * Main container element
         * @private
         */
        this.contEl = null;

        /**
         * Button element
         * @private
         */
        this.btnEl = null;

        /**
         * `<tf-filters-visibility>` host element
         * @type {DOMElement}
         * @private
         */
        this.el = null;

        /**
         * Bound `<tf-filters-visibility>` event handlers
         * @private
         */
        this.ceEvt = null;

        /**
         * Expand icon HTML
         * @private
         */
        this.icnExpandHtml = '<img src="' + tf.themesPath + this.icnExpand +
            '" alt="Expand filters" >';

        /**
         * Collapse icon HTML
         * @private
         */
        this.icnCollapseHtml = '<img src="' + tf.themesPath + this.icnCollapse +
            '" alt="Collapse filters" >';

        /**
         * Default text
         * @private
         */
        this.defaultText = 'Toggle filters';

        /**
         * ID of main container element
         * @type {String}
         */
        this.targetId = f.target_id || null;

        /**
         * Enable expand/collapse icon, defaults to true
         * @type {Boolean}
         */
        this.enableIcon = defaultsBool(f.enable_icon, true);

        /**
         * Custom text for button
         * @type {String}
         */
        this.btnText = defaultsStr(f.btn_text, '');

        /**
         * Collapse button HTML
         * @private
         */
        this.collapseBtnHtml = this.enableIcon ?
            this.icnCollapseHtml + this.btnText :
            this.btnText || this.defaultText;

        /**
         * Expand button HTML
         * @private
         */
        this.expandBtnHtml = this.enableIcon ?
            this.icnExpandHtml + this.btnText :
            this.btnText || this.defaultText;

        /**
         * Button's custom HTML
         * @type {String}
         */
        this.btnHtml = defaultsStr(f.btn_html, null);

        /**
         * Css class for expand/collapse filters button
         * @type {String}
         */
        this.btnCssClass = defaultsStr(f.btn_css_class,
            LEGACY_CSS_CLASSES.btn);

        /**
         * Css class for main container
         * @type {String}
         */
        this.contCssClass = defaultsStr(f.cont_css_class,
            LEGACY_CSS_CLASSES.cont);

        /**
         * Filters row index
         * @type {Number}
         */
        this.filtersRowIndex = defaultsNb(f.filters_row_index,
            tf.getFiltersRowIndex());

        /**
         * Make filters visible at initialization, defaults to true
         * @type {Boolean}
         */
        this.visibleAtStart = defaultsNb(f.visible_at_start, true);

        /**
         * Default position in toolbar ('left'|'center'|'right')
         * @type {String}
         */
        this.toolbarPosition = defaultsStr(f.toolbar_position, RIGHT);

        /**
         * Callback fired before filters row is shown
         * @type {Function}
         */
        this.onBeforeShow = defaultsFn(f.on_before_show, EMPTY_FN);

        /**
         * Callback fired after filters row is shown
         * @type {Function}
         */
        this.onAfterShow = defaultsFn(f.on_after_show, EMPTY_FN);

        /**
         * Callback fired before filters row is hidden
         * @type {Function}
         */
        this.onBeforeHide = defaultsFn(f.on_before_hide, EMPTY_FN);

        /**
         * Callback fired after filters row is hidden
         * @type {Function}
         */
        this.onAfterHide = defaultsFn(f.on_after_hide, EMPTY_FN);

        /**
         * Bound `show-filters` emitter handler
         * @private
         */
        this._onShowFilters = (tf, visible) => this.show(visible);

        //Import extension's stylesheet
        tf.import(f.name + 'Style', tf.getStylePath() + this.stylesheet, null,
            'link');

        this.enable();
    }

    /**
     * Initialise extension
     */
    init() {
        if (this.initialized) {
            return;
        }

        this.emitter.emit('initializing-extension', this,
            !isNull(this.targetId));

        // TODO(#965): remove once the legacy webpack pipeline is retired.
        if (this.canUseCE()) {
            this.buildCE();
        } else {
            this.buildUI();
        }

        /** @inherited */
        this.initialized = true;

        this.emitter.on(['show-filters'], this._onShowFilters);
        this.emitter.emit('filters-visibility-initialized', this.tf, this);
        this.emitter.emit('extension-initialized', this);
    }

    /**
     * Whether the extension renders through `<tf-filters-visibility>`.
     * A definition is accepted when it exposes the bridge methods and
     * the shadow parts the bridge renders into. Custom button HTML and
     * a button CSS class other than the legacy default keep the legacy
     * structure. The container class is applied to the host, so the
     * element carries the configured value.
     * @returns {Boolean} True when the bridge renders through the element
     * @private
     */
    canUseCE() {
        const El = typeof customElements === 'undefined' ? null :
            customElements.get('tf-filters-visibility');
        if (!El ||
            typeof El.prototype.setExpanded !== 'function' ||
            typeof El.prototype.setText !== 'function') {
            return false;
        }
        let probe;
        try {
            probe = document.createElement('tf-filters-visibility');
        } catch (e) {
            return false;
        }
        const shadow = probe.shadowRoot;
        if (!shadow ||
            !shadow.querySelector('[part="button"]') ||
            !shadow.querySelector('[part="icon"]') ||
            !shadow.querySelector('[part="text"]') ||
            !shadow.querySelector('slot')) {
            return false;
        }
        return !this.btnHtml &&
            this.btnCssClass === LEGACY_CSS_CLASSES.btn;
    }

    /**
     * Read a configured HTML string as text.
     * @param {String} html Markup
     * @returns {String} Text content
     * @private
     */
    _htmlText(html) {
        const temp = createElm('div');
        temp.innerHTML = sanitizeHtml(html || '');
        return temp.textContent;
    }

    /**
     * The filters row element, from the grid layout header table when
     * grid layout is active.
     * @returns {DOMElement} Filters row
     * @private
     */
    _filtersRow() {
        let tf = this.tf;
        let tbl = tf.gridLayout ? tf.feature('gridLayout').headTbl : tf.dom();
        return tbl.rows[this.filtersRowIndex];
    }

    /**
     * Drive the `before` bridge callbacks from `<tf-filters-visibility>`
     * state changes, before the button state changes
     * @param {CustomEvent} event Element `before-expanded-change` event
     * @private
     */
    _onCEBeforeExpandedChange(event) {
        if (!event.detail) {
            return;
        }
        this._beforeShowHide(event.detail.expanded);
    }

    /**
     * Fire the `on_before_show`/`on_before_hide` callback for a state.
     * @param {Boolean} visible Whether the filters row is shown
     * @private
     */
    _beforeShowHide(visible) {
        if (visible) {
            this.onBeforeShow(this);
        } else {
            this.onBeforeHide(this);
        }
    }

    /**
     * Apply the filters row visibility and drive the `after` bridge
     * callbacks from `<tf-filters-visibility>` state changes, after the
     * button state changed
     * @param {CustomEvent} event Element `expanded-change` event
     * @private
     */
    _onCEExpandedChange(event) {
        if (!event.detail) {
            return;
        }
        this._afterShowHide(event.detail.expanded);
    }

    /**
     * Apply the filters row display for a state, fire the
     * `on_after_show`/`on_after_hide` callback, and emit
     * `filters-toggled`.
     * @param {Boolean} visible Whether the filters row is shown
     * @private
     */
    _afterShowHide(visible) {
        let fltRow = this._filtersRow();
        if (fltRow) {
            fltRow.style.display = visible ? '' : 'none';
        }
        if (visible) {
            this.onAfterShow(this);
        } else {
            this.onAfterHide(this);
        }
        this.emitter.emit('filters-toggled', this.tf, this, visible);
    }

    /**
     * Build the toggle UI using `<tf-filters-visibility>`
     * @private
     */
    buildCE() {
        let tf = this.tf;
        const host = document.createElement('tf-filters-visibility');
        host.className = this.contCssClass;
        if (this.btnText) {
            host.setText(this._htmlText(this.btnText));
        } else if (!this.enableIcon) {
            host.setText(this.defaultText);
        }
        if (this.enableIcon) {
            host.setAttribute('enable-icon', '');
            host.setAttribute('expand-icon',
                tf.themesPath + this.icnExpand);
            host.setAttribute('collapse-icon',
                tf.themesPath + this.icnCollapse);
        }
        host.setAttribute('tooltip', this.btnText || this.defaultText);

        let fltRow = this._filtersRow();
        if (fltRow) {
            if (!fltRow.id) {
                fltRow.id = tf.id + '-filters-row';
            }
            host.setAttribute('controls', fltRow.id);
        }
        host.setAttribute('expanded', '');

        this.ceEvt = {
            beforeExpandedChange: (event) =>
                this._onCEBeforeExpandedChange(event),
            expandedChange: (event) => this._onCEExpandedChange(event)
        };
        addEvt(host, 'before-expanded-change',
            this.ceEvt.beforeExpandedChange);
        addEvt(host, 'expanded-change', this.ceEvt.expandedChange);

        // Container element (rdiv or custom element)
        let targetEl = !this.targetId ?
            tf.feature('toolbar').container(this.toolbarPosition) :
            elm(this.targetId);

        if (!this.targetId) {
            let firstChild = targetEl.firstChild;
            firstChild.parentNode.insertBefore(host, firstChild);
        } else {
            targetEl.appendChild(host);
        }

        this.el = host;
        this.contEl = host;
        this.btnEl = host;

        if (!this.visibleAtStart) {
            this.toggle();
        }
    }

    /**
     * Build UI elements
     */
    buildUI() {
        let tf = this.tf;
        let span = createElm('span');
        span.className = this.contCssClass;

        // Container element (rdiv or custom element)
        let targetEl = !this.targetId ?
            tf.feature('toolbar').container(this.toolbarPosition) :
            elm(this.targetId);

        if (!this.targetId) {
            let firstChild = targetEl.firstChild;
            firstChild.parentNode.insertBefore(span, firstChild);
        } else {
            targetEl.appendChild(span);
        }

        let btn;
        if (!this.btnHtml) {
            btn = createElm('a', ['href', 'javascript:void(0);']);
            btn.className = this.btnCssClass;
            btn.title = this.btnText || this.defaultText;
            btn.innerHTML = this.collapseBtnHtml;
            span.appendChild(btn);
        } else { // Custom html
            span.innerHTML = this.btnHtml;
            btn = span.firstChild;
        }

        addEvt(btn, 'click', () => this.toggle());

        this.contEl = span;
        this.btnEl = btn;

        if (!this.visibleAtStart) {
            this.toggle();
        }
    }

    /**
     * Disable filtersVisibility and reflect the state on the
     * `<tf-filters-visibility>` host
     */
    disable() {
        super.disable();
        if (this.el) {
            this.el.setAttribute('disabled', '');
        }
    }

    /**
     * Enable filtersVisibility and reflect the state on the
     * `<tf-filters-visibility>` host
     */
    enable() {
        super.enable();
        if (this.el) {
            this.el.removeAttribute('disabled');
        }
    }

    /**
     * Toggle filters visibility
     */
    toggle() {
        if (this.el) {
            this.el.setExpanded(!this.el.hasAttribute('expanded'));
            return;
        }
        let fltRow = this._filtersRow();
        let isDisplayed = fltRow.style.display === '';

        this.show(!isDisplayed);
    }

    /**
     * Show or hide filters
     *
     * @param {boolean} [visible=true] Visibility flag
     */
    show(visible = true) {
        if (this.el) {
            const target = Boolean(visible);
            if (target === this.el.hasAttribute('expanded')) {
                this._beforeShowHide(target);
                this._afterShowHide(target);
                return;
            }
            this.el.setExpanded(target);
            return;
        }
        let fltRow = this._filtersRow();

        this._beforeShowHide(visible);

        fltRow.style.display = visible ? '' : 'none';
        if (this.enableIcon && !this.btnHtml) {
            this.btnEl.innerHTML = visible ?
                this.collapseBtnHtml : this.expandBtnHtml;
        }

        this._afterShowHide(visible);
    }

    /**
     * Destroy the UI
     */
    destroy() {
        if (!this.initialized) {
            return;
        }

        this.emitter.off(['show-filters'], this._onShowFilters);

        if (this.el) {
            if (this.ceEvt) {
                removeEvt(this.el, 'before-expanded-change',
                    this.ceEvt.beforeExpandedChange);
                removeEvt(this.el, 'expanded-change',
                    this.ceEvt.expandedChange);
            }
            removeElm(this.el);
            this.el = null;
            this.ceEvt = null;
            this.contEl = null;
            this.btnEl = null;
            this.initialized = false;
            return;
        }

        this.btnEl.innerHTML = '';
        removeElm(this.btnEl);
        this.btnEl = null;

        this.contEl.innerHTML = '';
        removeElm(this.contEl);
        this.contEl = null;
        this.initialized = false;
    }

}
