/**
 * `<tf-active-column>` custom element: active-column marker for a
 * column header (#1162).
 *
 * An open shadow root exposing a single `content-slot` part. The element
 * renders no control of its own: consumer markup projects through the
 * default slot. While the `active` attribute is present, the element
 * applies the `header-css-class` tokens (default `activeHeader`) to the
 * closest `<th>` ancestor and, with `highlight-column` present, the
 * `cell-css-class` tokens (default `activeCell`) to the cells of that
 * column in the body table. The `for` attribute names the body table by
 * id; without it, the closest `<table>` ancestor supplies the cells.
 * The `col-index` attribute names the logical column index of the
 * cells; without it, the header's cell index supplies the column.
 * Removing `active`, or disconnecting the element, removes the tokens
 * the element applied. One marker serves one column header.
 *
 * The MarkActiveColumns bridge (#1162) inserts one marker per column
 * header and toggles `active` from the `cell-processed` and
 * `before-filtering` emitter events. The shipped stylesheet and themes
 * paint the tokens on the light-DOM header and cells, so the element
 * ships no class or presentational style of its own: the template
 * carries `part` hooks only, for `--tf-*` custom properties and
 * `::part()` consumers.
 *
 * Importing this module registers the element. It is not part of the
 * legacy webpack bundle; consumers load it as a module.
 */

const DEFAULT_HEADER_CLASS = 'activeHeader';
const DEFAULT_CELL_CLASS = 'activeCell';

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
    <slot part="content-slot"></slot>
`;

/**
 * Split a class attribute value into its tokens.
 * @param {String} value Class attribute value
 * @return {Array<String>} Class tokens
 */
function classTokens(value) {
    return value.split(/\s+/).filter(Boolean);
}

/**
 * Active-column marker applying configured classes to its column header
 * and cells.
 */
export class TfActiveColumnElement extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this.shadowRoot.appendChild(TEMPLATE.content.cloneNode(true));
        this._appliedHeader = null;
        this._appliedHeaderTokens = [];
        this._appliedCells = [];
    }

    /**
     * Host attributes rendered as column classes and highlighting.
     * @return {Array<String>}
     */
    static get observedAttributes() {
        return ['active', 'header-css-class', 'cell-css-class',
            'highlight-column', 'for', 'col-index'];
    }

    /**
     * Apply the configured classes for the current host attributes.
     */
    connectedCallback() {
        this._update();
    }

    /**
     * Remove the applied classes from the header and cells.
     */
    disconnectedCallback() {
        this._clearApplied();
    }

    /**
     * Render the changed host attributes as column classes.
     * @param {String} name Attribute name
     * @param {?String} oldValue Previous attribute value
     * @param {?String} newValue New attribute value
     */
    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) {
            return;
        }
        this._update();
    }

    /**
     * Set the active state. Active marks the column header and, with
     * `highlight-column`, its cells.
     * @param {Boolean} active Whether the column is active
     */
    setActive(active) {
        if (active) {
            if (this.getAttribute('active') !== '') {
                this.setAttribute('active', '');
            }
        } else if (this.hasAttribute('active')) {
            this.removeAttribute('active');
        }
    }

    /**
     * Set the class tokens applied to the column header. An empty value
     * restores the `activeHeader` default.
     * @param {*} tokens Header class tokens
     */
    setHeaderCssClass(tokens) {
        const value = tokens == null ? '' : String(tokens);
        if (this.getAttribute('header-css-class') !== value) {
            this.setAttribute('header-css-class', value);
        }
    }

    /**
     * Set the class tokens applied to the column cells. An empty value
     * restores the `activeCell` default.
     * @param {*} tokens Cell class tokens
     */
    setCellCssClass(tokens) {
        const value = tokens == null ? '' : String(tokens);
        if (this.getAttribute('cell-css-class') !== value) {
            this.setAttribute('cell-css-class', value);
        }
    }

    /**
     * Set whether the column cells carry the cell class.
     * @param {Boolean} highlight Whether cells are highlighted
     */
    setHighlightColumn(highlight) {
        if (highlight) {
            if (this.getAttribute('highlight-column') !== '') {
                this.setAttribute('highlight-column', '');
            }
        } else if (this.hasAttribute('highlight-column')) {
            this.removeAttribute('highlight-column');
        }
    }

    /**
     * Set the logical column index of the highlighted cells. A null
     * value removes the index; the header cell index then applies.
     * @param {*} index Logical column index
     */
    setColIndex(index) {
        if (index == null) {
            if (this.hasAttribute('col-index')) {
                this.removeAttribute('col-index');
            }
        } else {
            const value = String(index);
            if (this.getAttribute('col-index') !== value) {
                this.setAttribute('col-index', value);
            }
        }
    }

    /**
     * Render the active state: drop the previously applied classes,
     * then apply the current tokens while `active` is present.
     */
    _update() {
        this._clearApplied();
        if (!this.hasAttribute('active')) {
            return;
        }

        const header = this.closest('th');
        if (!header) {
            return;
        }

        const headerTokens = classTokens(
            this.getAttribute('header-css-class') || DEFAULT_HEADER_CLASS);
        this._appliedHeaderTokens = this._addTokens(header, headerTokens);
        this._appliedHeader = header;

        if (!this.hasAttribute('highlight-column')) {
            return;
        }
        const cellTokens = classTokens(
            this.getAttribute('cell-css-class') || DEFAULT_CELL_CLASS);
        this._appliedCells = this._columnCells(header)
            .map((cell) => ({
                cell,
                tokens: this._addTokens(cell, cellTokens)
            }))
            .filter((entry) => entry.tokens.length);
    }

    /**
     * Add the tokens missing from an element and return the added ones.
     * @param {Element} el Target element
     * @param {Array<String>} tokens Class tokens to apply
     * @return {Array<String>} Tokens added to the element
     */
    _addTokens(el, tokens) {
        return tokens.filter((token) => !el.classList.contains(token))
            .map((token) => {
                el.classList.add(token);
                return token;
            });
    }

    /**
     * Remove the classes this element applied, and forget them.
     */
    _clearApplied() {
        if (this._appliedHeader) {
            this._appliedHeaderTokens.forEach((token) =>
                this._appliedHeader.classList.remove(token));
            this._appliedHeader = null;
            this._appliedHeaderTokens = [];
        }
        this._appliedCells.forEach(({cell, tokens}) => {
            tokens.forEach((token) => cell.classList.remove(token));
        });
        this._appliedCells = [];
    }

    /**
     * The body cells sharing the header's column index.
     * @param {Element} header Column header
     * @return {Array<Element>} Body cells
     */
    _columnCells(header) {
        const table = this._bodyTable();
        if (!table) {
            return [];
        }
        const rawIndex = this.getAttribute('col-index');
        const colIndex = rawIndex !== null && /^\d+$/.test(rawIndex) ?
            Number(rawIndex) : header.cellIndex;
        return Array.from(table.querySelectorAll(
            `tbody td:nth-child(${colIndex + 1})`));
    }

    /**
     * The table holding the body cells: the table named by `for`, or
     * the closest `<table>` ancestor.
     * @return {?Element} Body table or null
     */
    _bodyTable() {
        const forId = this.getAttribute('for');
        const byId = forId ?
            this.ownerDocument.getElementById(forId) : null;
        if (byId && byId.tagName === 'TABLE') {
            return byId;
        }
        return this.closest('table');
    }
}

// Register once: loading this module twice (or on a page that already
// defined the element) must not throw.
if (typeof customElements !== 'undefined' &&
    !customElements.get('tf-active-column')) {
    customElements.define('tf-active-column', TfActiveColumnElement);
}
