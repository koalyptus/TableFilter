import {
    addClass, createElm, getText, removeClass, removeElm
} from '../../dom';
import {addEvt, cancelEvt, removeEvt, targetEvt} from '../../event';
import {defaultsFn, defaultsStr} from '../../settings';
import {EMPTY_FN, isArray, isObj} from '../../types';
import {NONE} from '../../const';
import {root} from '../../root';

const GRID = 'grid';
const ROW = 'row';
const GRIDCELL = 'gridcell';
const COLUMNHEADER = 'columnheader';
const ROWHEADER = 'rowheader';

const SELECTION_MODES = ['row', 'cell', 'both'];
const TYPEAHEAD_DELAY = 600;

const KEY_CODE = {
    PAGE_UP: 33,
    PAGE_DOWN: 34,
    END: 35,
    HOME: 36,
    LEFT: 37,
    UP: 38,
    RIGHT: 39,
    DOWN: 40,
    ENTER: 13,
    SPACE: 32,
    ESCAPE: 27,
    TAB: 9,
    F2: 113
};

/**
 * Accessible APG data grid controller for an existing table.
 */
export default class ApgDataGrid {

    /**
     * Creates an instance of ApgDataGrid.
     * @param {TableFilter} tf TableFilter instance
     * @param {Object} cfg Advanced grid configuration
     */
    constructor(tf, cfg) {
        this.tf = tf;
        this.cfg = isObj(cfg) ? cfg : {};

        this._selection = Boolean(this.cfg.selection);
        this._editable = Boolean(this.cfg.editable);

        const mode = defaultsStr(this.cfg.default_selection, 'row')
            .toLowerCase();
        this.defaultSelection = SELECTION_MODES.indexOf(mode) !== -1 ?
            mode : 'row';
        const selectionModel = defaultsStr(
            this.cfg.selection_model, 'single').toLowerCase();
        this._selectionModel = selectionModel === 'multiple' ?
            'multiple' : 'single';
        this.cellEditors = isArray(this.cfg.cell_editors) ?
            this.cfg.cell_editors : [];

        this.activeRowCss = defaultsStr(this.cfg.active_row_css,
            'ezActiveRow');
        this.selectedRowCss = defaultsStr(this.cfg.selected_row_css,
            'ezSelectedRow');
        this.activeCellCss = defaultsStr(this.cfg.active_cell_css,
            'ezActiveCell');
        this.selectedCellCss = defaultsStr(this.cfg.selected_cell_css,
            'ezETSelectedCell');

        this.onBeforeSelectedRow = defaultsFn(
            this.cfg.on_before_selected_row, EMPTY_FN);
        this.onAfterSelectedRow = defaultsFn(
            this.cfg.on_after_selected_row, EMPTY_FN);
        this.onBeforeSelectedCell = defaultsFn(
            this.cfg.on_before_selected_cell, EMPTY_FN);
        this.onAfterSelectedCell = defaultsFn(
            this.cfg.on_after_selected_cell, EMPTY_FN);
        this.onValidateRow = defaultsFn(this.cfg.on_validate_row, EMPTY_FN);

        this.table = null;
        this.activeCell = null;
        this.activeRow = null;
        this.selectedRows = [];
        this.selectedCells = [];
        this.selectedRow = null;
        this.selectedCell = null;
        this._selectionAnchorRow = null;
        this._selectionAnchorCell = null;
        this.editing = null;
        this.enabled = true;
        this.initialized = false;

        this._savedAttrs = new Map();
        this._savedClasses = new Map();
        this._toolbarWrapper = null;
        this._toolbarCaption = null;
        this._toolbarContainer = null;
        this._eventHandlers = null;
        this._typeahead = '';
        this._typeaheadTimer = null;
        this._pendingFocusCell = null;

        this._onKeyDown = (evt) => this._handleKeyDown(evt);
        this._onClick = (evt) => this._handleClick(evt);
        this._onDblClick = (evt) => this._handleDblClick(evt);
        this._onFocusIn = (evt) => this._handleFocusIn(evt);
        this._onRefresh = () => this._refresh();
        this._onPageChange = () => this._refresh();

        /**
         * Legacy ezEditTable Selection-compatible facade exposed to
         * selection and validation callbacks.
         * @type {Object}
         */
        this.Selection = {
            GetActiveCell: () => this.getActiveCell(),
            GetActiveRow: () => this.getActiveRow(),
            GetActiveRowValues: () => this.getActiveRowValues(),
            GetSelectedRows: () => this.getSelectedRows(),
            GetSelectedValues: () => this.getSelectedValues(),
            GetRowValues: (row) => this.getRowValues(row),
            SelectRowByIndex: (index) => this.selectRow(index),
            // Selects each row in order; single selection keeps the last.
            SelectRowsByIndexes: (indexes) => {
                if (isArray(indexes)) {
                    indexes.forEach((index) => this.selectRow(index));
                }
            },
            SelectRow: (row, evt) => this.selectRow(row, evt),
            SelectCell: (cell, evt) => this.selectCell(cell, evt),
            DeselectRow: (row) => this.deselectRow(row),
            DeselectCell: (cell) => this.deselectCell(cell),
            IsRowSelected: (row) => this.isRowSelected(row),
            IsCellSelected: (cell) => this.isCellSelected(cell),
            ClearSelections: () => this.clearSelections(),
            Set: () => {
                this.selection = true;
                this._decorate();
            },
            Remove: () => {
                this.selection = false;
                this.clearSelections();
                this._removeSelectionAttributes();
            }
        };
        Object.defineProperties(this.Selection, {
            activeRow: {
                get: () => this.activeRow,
                enumerable: true
            },
            activeCell: {
                get: () => this.activeCell,
                enumerable: true
            },
            selectedRows: {
                get: () => this.getSelectedRows(),
                enumerable: true
            }
        });
    }

    /**
     * Initialises grid semantics, roving tabindex and keyboard handling.
     */
    init() {
        if (this.initialized) {
            return;
        }
        this.table = this.tf.dom();
        this._adoptToolbar();
        this._decorate();
        this._labelFilterControls();
        this._bindEvents();
        this._subscribeEvents();
        this._refresh();
        this.initialized = true;
    }

    /**
     * Restores the grid state after a reset.
     */
    reset() {
        if (!this.initialized) {
            return;
        }
        this.enabled = true;
        this._selection = Boolean(this.cfg.selection);
        this._editable = Boolean(this.cfg.editable);
        const selectionModel = defaultsStr(
            this.cfg.selection_model, 'single').toLowerCase();
        this._selectionModel = selectionModel === 'multiple' ?
            'multiple' : 'single';
        this.cancelEdit();
        this.clearSelections();
        if (this.selection) {
            this._decorate();
        } else {
            this._removeSelectionAttributes();
        }
        this._refresh();
    }

    /**
     * Whether selection is enabled.
     * @type {Boolean}
     */
    get selection() {
        return this._selection;
    }

    set selection(value) {
        const enabled = Boolean(value);
        if (enabled === this._selection) {
            return;
        }
        this._selection = enabled;
        if (!this.table) {
            return;
        }
        if (enabled) {
            this._decorate();
        } else {
            this.clearSelections();
            this._removeSelectionAttributes();
        }
        this._syncActiveClasses();
    }

    /**
     * Whether inline editing is enabled.
     * @type {Boolean}
     */
    get editable() {
        return this._editable;
    }

    set editable(value) {
        const enabled = Boolean(value);
        if (enabled === this._editable) {
            return;
        }
        if (!enabled) {
            this.cancelEdit();
        }
        this._editable = enabled;
    }

    /**
     * Toggles selection and inline editing.
     */
    toggle() {
        const selection = !this.selection;
        const editable = !this.editable;
        this.editable = editable;
        this.selection = selection;
    }

    /**
     * Returns the active grid cell.
     * @returns {?HTMLTableCellElement} Active cell
     */
    getActiveCell() {
        return this.activeCell;
    }

    /**
     * Gets the selection model (`single` or `multiple`).
     * @type {String}
     */
    get selectionModel() {
        return this._selectionModel;
    }

    /**
     * Sets the selection model (`single` or `multiple`).
     * @param {String} value Value to set
     */
    set selectionModel(value) {
        const model = defaultsStr(value, 'single').toLowerCase();
        const next = model === 'multiple' ? 'multiple' : 'single';
        if (next === this._selectionModel) {
            return;
        }
        this._selectionModel = next;
        if (next === 'single') {
            this._trimSelectionToSingle();
        }
        if (this.table) {
            this._syncMultiselectable();
        }
    }

    /**
     * Returns the row containing the active cell.
     * @returns {?HTMLTableRowElement} Active row
     */
    getActiveRow() {
        return this.activeCell ? this.activeCell.parentNode : null;
    }

    /**
     * Returns the cell texts for a row.
     * @param {?HTMLTableRowElement} row Table row
     * @returns {Array<String>} Cell texts
     */
    getRowValues(row) {
        if (!row) {
            return [];
        }
        return Array.prototype.map.call(row.cells,
            (cell) => getText(cell));
    }

    /**
     * Returns the values of the active row.
     * @returns {Array<String>} Cell texts
     */
    getActiveRowValues() {
        return this.getRowValues(this.getActiveRow());
    }

    /**
     * Returns the currently selected rows.
     * @returns {Array<HTMLTableRowElement>} Selected rows
     */
    getSelectedRows() {
        if (this.selectedRows.length) {
            return this.selectedRows.slice();
        }
        if (this.selectedCells.length) {
            const rows = [];
            this.selectedCells.forEach((cell) => {
                const row = cell.parentNode;
                if (row && rows.indexOf(row) === -1) {
                    rows.push(row);
                }
            });
            return rows;
        }
        return [];
    }

    /**
     * Returns the values of the selected rows.
     * @returns {Array<Array<String>>} Row values
     */
    getSelectedValues() {
        return this.getSelectedRows().map((row) =>
            this.getRowValues(row));
    }

    /**
     * Selects a row by index or element.
     * @param {Number|HTMLTableRowElement} row Row index or element
     * @param {?Event} [evt] Originating event
     */
    selectRow(row, evt) {
        if (typeof row === 'number') {
            row = this.tf.dom().rows[row];
        }
        if (!row || !this.selection || !this._isDataRow(row)) {
            return;
        }
        const cell = this._firstVisibleCell(row);
        if (!cell) {
            return;
        }
        this._setActiveCell(cell);
        this._applySelection(cell, evt || null);
    }

    /**
     * Selects a cell by index or element.
     * @param {Number|HTMLTableCellElement} cell Cell index or element
     * @param {?Event} [evt] Originating event
     */
    selectCell(cell, evt) {
        if (typeof cell === 'number') {
            cell = this.activeRow ? this.activeRow.cells[cell] : null;
        }
        if (!cell || !this.selection || !this._isCellVisible(cell)) {
            return;
        }
        this._setActiveCell(cell);
        this._applySelection(cell, evt || null);
    }

    /**
     * Clears selection from a row and its paired cell.
     * @param {HTMLTableRowElement} row Row to deselect
     */
    deselectRow(row) {
        if (!row) {
            return;
        }
        if (this.selectedRows.indexOf(row) !== -1) {
            this.selectedRows = this.selectedRows.filter(
                (selected) => selected !== row);
            this._clearRowSelection(row);
        }
        this.selectedCells = this.selectedCells.filter((cell) => {
            if (cell.parentNode === row) {
                this._clearCellSelection(cell);
                return false;
            }
            return true;
        });
        this.selectedRow = this.selectedRows.length ?
            this.selectedRows[this.selectedRows.length - 1] : null;
        this.selectedCell = this.selectedCells.length ?
            this.selectedCells[this.selectedCells.length - 1] : null;
    }

    /**
     * Clears selection from a cell and its paired row in both mode.
     * @param {HTMLTableCellElement} cell Cell to deselect
     */
    deselectCell(cell) {
        if (!cell || this.selectedCells.indexOf(cell) === -1) {
            return;
        }
        this.selectedCells = this.selectedCells.filter(
            (selected) => selected !== cell);
        this._clearCellSelection(cell);
        const row = cell.parentNode;
        if (row && this.selectedRows.indexOf(row) !== -1) {
            this.selectedRows = this.selectedRows.filter(
                (selected) => selected !== row);
            this._clearRowSelection(row);
        }
        this.selectedRow = this.selectedRows.length ?
            this.selectedRows[this.selectedRows.length - 1] : null;
        this.selectedCell = this.selectedCells.length ?
            this.selectedCells[this.selectedCells.length - 1] : null;
    }

    /**
     * Reports whether a row is selected.
     * @param {HTMLTableRowElement} row Row to test
     * @returns {Boolean} Whether the row is selected
     */
    isRowSelected(row) {
        return Boolean(row &&
            this.getSelectedRows().indexOf(row) !== -1);
    }

    /**
     * Reports whether a cell is selected.
     * @param {HTMLTableCellElement} cell Cell to test
     * @returns {Boolean} Whether the cell is selected
     */
    isCellSelected(cell) {
        return Boolean(cell && this.selectedCells.indexOf(cell) !== -1);
    }

    /**
     * Clears the current selection.
     */
    clearSelections() {
        this._selectionAnchorRow = null;
        this._selectionAnchorCell = null;
        this._setSelection(null, null);
    }

    /**
     * Starts inline editing on the given cell.
     * @param {HTMLTableCellElement} cell Cell to edit
     */
    editCell(cell) {
        const target = cell || this.activeCell;
        if (!target || !this._isCellVisible(target)) {
            return;
        }
        this._setActiveCell(target);
        this._startEdit(target);
    }

    /**
     * Commits the active inline editor.
     */
    commitEdit() {
        this._finishEdit(true, true);
    }

    /**
     * Cancels the active inline editor.
     */
    cancelEdit() {
        if (this.editing) {
            this._finishEdit(false, true);
        }
    }

    /**
     * Removes grid semantics, listeners and inline editor.
     */
    destroy() {
        if (!this.initialized) {
            return;
        }
        if (this.editing) {
            this._finishEdit(false, false);
        }
        if (this._typeaheadTimer !== null) {
            root.clearTimeout(this._typeaheadTimer);
            this._typeaheadTimer = null;
        }
        this._typeahead = '';

        if (this.table) {
            removeEvt(this.table, 'keydown', this._onKeyDown);
            removeEvt(this.table, 'click', this._onClick);
            removeEvt(this.table, 'dblclick', this._onDblClick);
            removeEvt(this.table, 'focusin', this._onFocusIn);
        }

        if (this._eventHandlers) {
            Object.keys(this._eventHandlers).forEach((name) => {
                this.tf.emitter.off([name], this._eventHandlers[name]);
            });
            this._eventHandlers = null;
        }

        this._restoreToolbar();

        this._savedAttrs.forEach((attrs, el) => {
            Object.keys(attrs).forEach((name) => {
                const value = attrs[name];
                if (value === null || value === undefined) {
                    el.removeAttribute(name);
                } else {
                    el.setAttribute(name, value);
                }
            });
        });
        this._savedAttrs.clear();

        this._savedClasses.forEach((tokens, el) => {
            Object.keys(tokens).forEach((token) => {
                if (tokens[token]) {
                    addClass(el, token);
                } else {
                    removeClass(el, token);
                }
            });
        });
        this._savedClasses.clear();

        this.activeCell = null;
        this.activeRow = null;
        this.selectedRows = [];
        this.selectedCells = [];
        this.selectedRow = null;
        this.selectedCell = null;
        this._selectionAnchorRow = null;
        this._selectionAnchorCell = null;
        this.table = null;
        this.initialized = false;
    }

    /**
     * Records the original attribute value before changing it.
     * @param {Element} el Target element
     * @param {String} name Attribute name
     * @param {?String} value Attribute value or null to remove it
     * @private
     */
    _setAttr(el, name, value) {
        if (!el) {
            return;
        }
        let attrs = this._savedAttrs.get(el);
        if (!attrs) {
            attrs = {};
            this._savedAttrs.set(el, attrs);
        }
        if (!(name in attrs)) {
            attrs[name] = el.getAttribute(name);
        }
        if (value === null || value === undefined) {
            el.removeAttribute(name);
        } else {
            el.setAttribute(name, String(value));
        }
    }

    /**
     * Adds a class token and records whether it existed before.
     * @param {Element} el Target element
     * @param {String} token Class token
     * @private
     */
    _addClass(el, token) {
        if (!el || !token) {
            return;
        }
        let tokens = this._savedClasses.get(el);
        if (!tokens) {
            tokens = {};
            this._savedClasses.set(el, tokens);
        }
        if (!(token in tokens)) {
            tokens[token] = el.classList.contains(token);
        }
        if (!tokens[token]) {
            addClass(el, token);
        }
    }

    /**
     * Removes a class token previously added by the grid.
     * @param {Element} el Target element
     * @param {String} token Class token
     * @private
     */
    _removeOwnedClass(el, token) {
        if (!el || !token) {
            return;
        }
        const tokens = this._savedClasses.get(el);
        if (tokens && token in tokens && !tokens[token]) {
            removeClass(el, token);
        }
    }

    /**
     * Applies or removes a grid state class token on an element.
     * @param {Element} el Target element
     * @param {String} token Class token
     * @param {Boolean} active Whether the token applies
     * @private
     */
    _setStateClass(el, token, active) {
        if (active) {
            this._addClass(el, token);
        } else {
            this._removeOwnedClass(el, token);
        }
    }

    /**
     * Moves the TableFilter toolbar container out of the table caption so the
     * grid element has no non-grid descendants.
     * @private
     */
    _adoptToolbar() {
        if (this._toolbarWrapper || !this.table) {
            return;
        }
        const caption = this.table.caption;
        if (!caption) {
            return;
        }
        const toolbarCfg = this.tf.config().toolbar;
        const containerClass = isObj(toolbarCfg) &&
            toolbarCfg.container_css_class ?
            toolbarCfg.container_css_class : 'inf';
        const container = caption.firstElementChild;
        if (!container || !container.classList ||
            !container.classList.contains(containerClass)) {
            return;
        }
        const table = this.table;
        if (!table.parentNode) {
            return;
        }
        const wrapper = createElm('div');
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(container);
        if (caption.children.length === 0 &&
            !caption.textContent.trim()) {
            removeElm(caption);
        }
        this._toolbarWrapper = wrapper;
        this._toolbarCaption = caption;
        this._toolbarContainer = container;
    }

    /**
     * Restores the toolbar caption to the table.
     * @private
     */
    _restoreToolbar() {
        if (!this._toolbarWrapper) {
            return;
        }
        const {_toolbarWrapper: wrapper, _toolbarCaption: caption,
            _toolbarContainer: container, table} = this;
        if (caption && container) {
            caption.appendChild(container);
        }
        if (table && caption && caption.parentNode !== table) {
            table.insertBefore(caption, table.firstChild);
        }
        if (wrapper && wrapper.parentNode) {
            removeElm(wrapper);
        }
        this._toolbarWrapper = null;
        this._toolbarCaption = null;
        this._toolbarContainer = null;
    }

    /**
     * Applies grid roles and initial selection state to the table rows.
     * @private
     */
    _decorate() {
        const table = this.table;
        if (!table) {
            return;
        }
        this._setAttr(table, 'role', GRID);
        if (!table.hasAttribute('aria-label') &&
            !table.hasAttribute('aria-labelledby')) {
            const caption = table.caption;
            if (caption) {
                let captionId = caption.getAttribute('id');
                if (!captionId) {
                    captionId = `${this.tf.id}_grid_caption`;
                    this._setAttr(caption, 'id', captionId);
                }
                this._setAttr(table, 'aria-labelledby', captionId);
            } else {
                this._setAttr(table, 'aria-label',
                    defaultsStr(this.cfg.label, 'Data grid'));
            }
        }

        const filterRow = this._filterRow();
        Array.prototype.forEach.call(table.rows, (row) => {
            const isFilter = row === filterRow;
            Array.prototype.forEach.call(row.cells, (cell) => {
                this._setAttr(row, 'role', ROW);
                let role;
                if (isFilter) {
                    role = GRIDCELL;
                } else if (row.parentNode === table.tHead) {
                    role = COLUMNHEADER;
                } else {
                    role = cell.nodeName === 'TH' ? ROWHEADER : GRIDCELL;
                }
                this._setAttr(cell, 'role', role);
                this._decorateSelectionAttribute(row, cell, role, isFilter);
            });
        });

        const grid = this.tf.gridLayout &&
            this.tf.feature('gridLayout');
        const headTbl = grid && grid.headTbl;
        if (headTbl && headTbl !== table) {
            this._setAttr(headTbl, 'role', GRID);
            if (!headTbl.hasAttribute('aria-label') &&
                !headTbl.hasAttribute('aria-labelledby')) {
                this._setAttr(headTbl, 'aria-label',
                    defaultsStr(this.cfg.label, 'Data grid'));
            }
            Array.prototype.forEach.call(headTbl.rows, (row) => {
                const isFilter = row === filterRow;
                this._setAttr(row, 'role', ROW);
                Array.prototype.forEach.call(row.cells, (cell) => {
                    this._setAttr(cell, 'role',
                        isFilter ? GRIDCELL : COLUMNHEADER);
                });
            });
        }
        this._syncMultiselectable();
    }

    /**
     * Adds initial selection ARIA state to a cell when selection is enabled.
     * @param {HTMLTableRowElement} row Row of the cell
     * @param {HTMLTableCellElement} cell Cell to decorate
     * @param {String} role Cell role
     * @param {Boolean} isFilter Whether the cell belongs to the filters row
     * @private
     */
    _decorateSelectionAttribute(row, cell, role, isFilter) {
        if (!this.selection || isFilter || !this._isDataRow(row)) {
            return;
        }
        if ((this.defaultSelection === 'row' ||
            this.defaultSelection === 'both') &&
            row.getAttribute('aria-selected') === null) {
            this._setAttr(row, 'aria-selected', 'false');
        }
        if ((this.defaultSelection === 'cell' ||
            this.defaultSelection === 'both') && role === GRIDCELL &&
            cell.getAttribute('aria-selected') === null) {
            this._setAttr(cell, 'aria-selected', 'false');
        }
    }

    /**
     * Synchronises aria-multiselectable with the selection model.
     * @private
     */
    _syncMultiselectable() {
        if (!this.table) {
            return;
        }
        const value = this.selection &&
            this._selectionModel === 'multiple' ? 'true' : null;
        this._setAttr(this.table, 'aria-multiselectable', value);
        const grid = this.tf.gridLayout &&
            this.tf.feature('gridLayout');
        const headTbl = grid && grid.headTbl;
        if (headTbl && headTbl !== this.table) {
            this._setAttr(headTbl, 'aria-multiselectable', value);
        }
    }

    /**
     * Returns the filters row element.
     * @returns {?HTMLTableRowElement} Filters row
     * @private
     */
    _filterRow() {
        const flt = this.tf.getFilterElement(0);
        if (!flt) {
            return null;
        }
        let node = flt;
        while (node && node.nodeName !== 'TR') {
            node = node.parentNode;
        }
        return node;
    }

    /**
     * Provides accessible names for generated filter controls lacking one.
     * @private
     */
    _labelFilterControls() {
        const headers = this.tf.getHeadersText();
        this.tf.eachCol((idx) => {
            const filter = this.tf.getFilterElement(idx);
            if (!filter) {
                return;
            }
            const header = String(headers[idx] || '').trim();
            const label = header ? `Filter by ${header}` : 'Filter';
            const name = filter.nodeName;
            if (name === 'INPUT' || name === 'SELECT' ||
                name === 'TEXTAREA') {
                if (filter.hasAttribute('aria-label') ||
                    filter.hasAttribute('aria-labelledby') ||
                    filter.hasAttribute('title')) {
                    return;
                }
                const id = filter.getAttribute('id');
                if (id && this.table.ownerDocument.querySelector(
                    `label[for="${id}"]`)) {
                    return;
                }
                this._setAttr(filter, 'aria-label', label);
                return;
            }
            if (!filter.hasAttribute('aria-label') &&
                !filter.hasAttribute('aria-labelledby')) {
                if (typeof filter.setLabel === 'function' &&
                    !filter.hasAttribute('accessible-label')) {
                    this._setAttr(filter, 'accessible-label', label);
                } else if (typeof filter.setListboxLabel === 'function' &&
                    !filter.hasAttribute('accessible-listbox-label')) {
                    this._setAttr(filter, 'accessible-listbox-label', label);
                }
            }
        });
    }

    /**
     * Attaches table-level delegated event listeners.
     * @private
     */
    _bindEvents() {
        addEvt(this.table, 'keydown', this._onKeyDown);
        addEvt(this.table, 'click', this._onClick);
        addEvt(this.table, 'dblclick', this._onDblClick);
        addEvt(this.table, 'focusin', this._onFocusIn);
    }

    /**
     * Subscribes to TableFilter lifecycle and data events.
     * @private
     */
    _subscribeEvents() {
        this._eventHandlers = {
            'after-filtering': this._onRefresh,
            'after-clearing-filters': this._onRefresh,
            'column-sorted': this._onRefresh,
            'rows-changed': this._onRefresh,
            'after-page-change': this._onPageChange,
            'after-page-length-change': this._onPageChange,
            'after-reset-page': this._onPageChange
        };
        Object.keys(this._eventHandlers).forEach((name) => {
            this.tf.emitter.on([name], this._eventHandlers[name]);
        });
    }

    /**
     * Checks whether a row is one of the table's filterable data rows.
     * @param {Element} row Candidate row
     * @returns {Boolean} True for a data row
     * @private
     */
    _isDataRow(row) {
        if (!row || row.nodeName !== 'TR' || !row.parentNode ||
            row.parentNode.nodeName !== 'TBODY') {
            return false;
        }
        const idx = row.rowIndex;
        return idx >= this.tf.getStartRowIndex() &&
            idx < this.tf.getRowsNb(true);
    }

    /**
     * Returns all filterable data rows.
     * @returns {Array<HTMLTableRowElement>} Data rows
     * @private
     */
    _dataRows() {
        const rows = [];
        const eachRow = this.tf.eachRow();
        eachRow((row) => rows.push(row));
        return rows;
    }

    /**
     * Returns the valid data rows including rows on other pages.
     * @returns {Array<HTMLTableRowElement>} Valid data rows
     * @private
     */
    _allValidRows() {
        const tf = this.tf;
        const paging = tf.paging ? tf.feature('paging') : null;
        if (paging && tf.validRowsIndex && tf.validRowsIndex.length) {
            const rows = tf.validRowsIndex.map((idx) =>
                tf.dom().rows[idx]).filter((row) =>
                row && this._isDataRow(row));
            if (rows.length) {
                return rows;
            }
        }
        return this._dataRows().filter((row) =>
            row.style.display !== NONE);
    }

    /**
     * Returns the currently displayed valid data rows.
     * @returns {Array<HTMLTableRowElement>} Visible data rows
     * @private
     */
    _visibleRows() {
        return this._allValidRows().filter((row) =>
            row.style.display !== NONE && row.parentNode);
    }

    /**
     * Checks whether a cell is a visible data cell.
     * @param {Element} cell Candidate cell
     * @returns {Boolean} True for a visible data cell
     * @private
     */
    _isCellVisible(cell) {
        const row = cell && cell.parentNode;
        return Boolean(row && this._isDataRow(row) &&
            (cell.nodeName === 'TD' || cell.nodeName === 'TH') &&
            !row.hidden && row.style.display !== NONE &&
            cell.style.display !== NONE && !cell.hidden);
    }

    /**
     * Returns a row's cells that are not hidden individually.
     * @param {HTMLTableRowElement} row Row
     * @returns {Array<HTMLTableCellElement>} Cells
     * @private
     */
    _rowCells(row) {
        if (!row) {
            return [];
        }
        return Array.prototype.filter.call(row.cells, (cell) =>
            (cell.nodeName === 'TD' || cell.nodeName === 'TH') &&
            cell.style.display !== NONE && !cell.hidden);
    }

    /**
     * Returns the visible data cells of a row.
     * @param {HTMLTableRowElement} row Row
     * @returns {Array<HTMLTableCellElement>} Visible cells
     * @private
     */
    _visibleCells(row) {
        if (!row || row.hidden || row.style.display === NONE) {
            return [];
        }
        return this._rowCells(row);
    }

    /**
     * Returns the visible cell of a row matching or nearest a column.
     * @param {HTMLTableRowElement} row Row
     * @param {Number} colIndex Column index
     * @returns {?HTMLTableCellElement} Matching cell
     * @private
     */
    _cellForColumn(row, colIndex) {
        const cells = this._rowCells(row);
        if (cells.length === 0) {
            return null;
        }
        const exact = row.cells[colIndex];
        if (exact && cells.indexOf(exact) !== -1) {
            return exact;
        }
        let target = cells[0];
        let distance = Math.abs(target.cellIndex - colIndex);
        cells.forEach((cell) => {
            const currentDistance = Math.abs(cell.cellIndex - colIndex);
            if (currentDistance < distance) {
                distance = currentDistance;
                target = cell;
            }
        });
        return target;
    }

    /**
     * Returns the first visible cell of a row.
     * @param {HTMLTableRowElement} row Row
     * @returns {?HTMLTableCellElement} First visible cell
     * @private
     */
    _firstVisibleCell(row) {
        const cells = this._visibleCells(row);
        return cells.length ? cells[0] : null;
    }

    /**
     * Synchronises roving tabindex so only the active data cell has 0.
     * @param {?HTMLTableCellElement} active Active cell
     * @private
     */
    _syncTabindexes(active) {
        this._dataRows().forEach((row) => {
            Array.prototype.forEach.call(row.cells, (cell) => {
                if (cell.nodeName !== 'TD' && cell.nodeName !== 'TH') {
                    return;
                }
                this._setAttr(cell, 'tabindex',
                    cell === active ? '0' : '-1');
            });
        });
    }

    /**
     * Sets the active cell, roving tabindex and active classes.
     * @param {?HTMLTableCellElement} cell Cell to activate
     * @private
     */
    _setActiveCell(cell) {
        if (cell && !this._isCellVisible(cell)) {
            cell = null;
        }
        const previous = this.activeCell;
        if (previous && previous !== cell) {
            this._setStateClass(previous.parentNode, this.activeRowCss,
                false);
            this._setStateClass(previous, this.activeCellCss, false);
        }
        this.activeCell = cell || null;
        this.activeRow = cell ? cell.parentNode : null;
        this._syncTabindexes(this.activeCell);
        this._syncActiveClasses();
    }

    /**
     * Applies the active row and cell classes while selection is enabled.
     * @private
     */
    _syncActiveClasses() {
        if (!this.activeCell) {
            return;
        }
        const active = this.selection;
        this._setStateClass(this.activeCell.parentNode, this.activeRowCss,
            active);
        this._setStateClass(this.activeCell, this.activeCellCss, active);
    }

    /**
     * Moves DOM focus and scrolls a cell into view.
     * @param {HTMLTableCellElement} cell Cell to focus
     * @private
     */
    _focusCell(cell) {
        if (!cell) {
            return;
        }
        cell.focus();
        if (cell.scrollIntoView) {
            cell.scrollIntoView(false);
        }
    }

    /**
     * Reconciles the active cell, tabindex and selection after data changes.
     * @private
     */
    _refresh() {
        if (!this.table) {
            return;
        }
        this._decorate();
        this._pruneSelection();

        const previous = this.activeCell;
        const previousColumn = previous ? previous.cellIndex : 0;
        const activeWasFocused = Boolean(previous && previous.ownerDocument &&
            previous.ownerDocument.activeElement === previous);

        const pending = this._pendingFocusCell &&
            this._isCellVisible(this._pendingFocusCell) ?
            this._pendingFocusCell : null;
        if (!pending && previous &&
            this._isCellHiddenByPaging(previous)) {
            // Leaves the active cell on its page and moves only the roving
            // tab stop to the current page.
            const rows = this._visibleRows();
            const tabStop = rows.length ?
                this._cellForColumn(rows[0], previousColumn) : null;
            this._syncTabindexes(tabStop);
            return;
        }

        let target = null;
        if (pending) {
            target = pending;
        } else if (previous && this._isCellVisible(previous)) {
            target = previous;
        } else {
            const rows = this._visibleRows();
            if (rows.length) {
                target = this._cellForColumn(rows[0], previousColumn);
            }
        }

        this._setActiveCell(target);
        if (target && activeWasFocused) {
            this._focusCell(target);
        }
    }

    /**
     * Checks whether a row is hidden by paging while still part of the
     * filtered result set.
     * @param {HTMLTableRowElement} row Row
     * @returns {Boolean} True for a row on another page
     * @private
     */
    _isRowHiddenByPaging(row) {
        if (!this.tf.paging || !this._isDataRow(row) || row.hidden ||
            row.style.display !== NONE) {
            return false;
        }
        const validRows = this.tf.validRowsIndex || [];
        return validRows.indexOf(row.rowIndex) !== -1;
    }

    /**
     * Checks whether a selected cell is hidden only because its row is on
     * another page.
     * @param {HTMLTableCellElement} cell Cell
     * @returns {Boolean} True for a cell on another page
     * @private
     */
    _isCellHiddenByPaging(cell) {
        const row = cell && cell.parentNode;
        return Boolean(cell && this._isRowHiddenByPaging(row) &&
            (cell.nodeName === 'TD' || cell.nodeName === 'TH') &&
            cell.style.display !== NONE && !cell.hidden);
    }

    /**
     * Clears a selection whose row or cell is no longer visible.
     * @private
     */
    _pruneSelection() {
        this.selectedRows = this.selectedRows.filter((row) => {
            if (!this._isDataRow(row) ||
                (row.style.display === NONE &&
                    !this._isRowHiddenByPaging(row))) {
                this._clearRowSelection(row);
                return false;
            }
            return true;
        });
        this.selectedCells = this.selectedCells.filter((cell) => {
            if (!this._isCellVisible(cell) &&
                !this._isCellHiddenByPaging(cell)) {
                this._clearCellSelection(cell);
                return false;
            }
            return true;
        });
        this.selectedRow = this.selectedRows.length ?
            this.selectedRows[this.selectedRows.length - 1] : null;
        this.selectedCell = this.selectedCells.length ?
            this.selectedCells[this.selectedCells.length - 1] : null;
    }

    /**
     * Clears row selection attributes and class.
     * @param {HTMLTableRowElement} row Selected row
     * @private
     */
    _clearRowSelection(row) {
        if (!row) {
            return;
        }
        if (this.selection) {
            this._setAttr(row, 'aria-selected', 'false');
        }
        this._setStateClass(row, this.selectedRowCss, false);
    }

    /**
     * Clears cell selection attributes and class.
     * @param {HTMLTableCellElement} cell Selected cell
     * @private
     */
    _clearCellSelection(cell) {
        if (!cell) {
            return;
        }
        if (this.selection) {
            this._setAttr(cell, 'aria-selected', 'false');
        }
        this._setStateClass(cell, this.selectedCellCss, false);
    }

    /**
     * Applies selection classes and ARIA state.
     * @param {?HTMLTableRowElement} row Row to select
     * @param {?HTMLTableCellElement} cell Cell to select
     * @private
     */
    _setSelection(row, cell) {
        if (!this.selection) {
            row = null;
            cell = null;
        } else if (this.defaultSelection === 'row') {
            cell = null;
        } else if (this.defaultSelection === 'cell') {
            row = null;
        }

        this._clearStoredSelections();

        if (row) {
            this.selectedRows.push(row);
            this._setAttr(row, 'aria-selected', 'true');
            this._setStateClass(row, this.selectedRowCss, true);
        }
        if (cell) {
            this.selectedCells.push(cell);
            this._setAttr(cell, 'aria-selected', 'true');
            this._setStateClass(cell, this.selectedCellCss, true);
        }
        this.selectedRow = row || null;
        this.selectedCell = cell || null;
    }

    /**
     * Clears the stored row and cell selection state.
     * @private
     */
    _clearStoredSelections() {
        this.selectedRows.forEach((selectedRow) => {
            this._clearRowSelection(selectedRow);
        });
        this.selectedCells.forEach((selectedCell) => {
            this._clearCellSelection(selectedCell);
        });
        this.selectedRows = [];
        this.selectedCells = [];
        this.selectedRow = null;
        this.selectedCell = null;
    }

    /**
     * Trims the selection down to a single row/cell when switching from
     * multiple to single selection model.
     * @private
     */
    _trimSelectionToSingle() {
        const visibleRows = this.selectedRows.filter((row) =>
            this._isDataRow(row) && !row.hidden &&
            row.style.display !== NONE);
        const visibleCells = this.selectedCells.filter((cell) =>
            this._isCellVisible(cell));
        const lastRow = visibleRows.length ?
            visibleRows[visibleRows.length - 1] : null;
        let lastCell = visibleCells.length ?
            visibleCells[visibleCells.length - 1] : null;
        let row = lastRow;
        if (this.defaultSelection === 'both' && lastCell) {
            const cellRow = lastCell.parentNode;
            if (visibleRows.includes(cellRow)) {
                row = cellRow;
            }
        } else if (this.defaultSelection === 'both' && row &&
            !lastCell) {
            lastCell = this._firstVisibleCell(row);
        }
        this._clearStoredSelections();
        if (row) {
            this._setAttr(row, 'aria-selected', 'true');
            this._setStateClass(row, this.selectedRowCss, true);
            this.selectedRow = row;
            this.selectedRows.push(row);
        }
        if (lastCell) {
            this._setAttr(lastCell, 'aria-selected', 'true');
            this._setStateClass(lastCell, this.selectedCellCss, true);
            this.selectedCell = lastCell;
            this.selectedCells.push(lastCell);
        }
        if (lastCell || row) {
            this._setActiveCell(lastCell || this._firstVisibleCell(row));
        }
    }

    /**
     * Adds a row to the selection.
     * @param {HTMLTableRowElement} row Row to add
     * @private
     */
    _addRowSelection(row) {
        if (!row || this.selectedRows.includes(row)) {
            return;
        }
        this.selectedRows.push(row);
        this.selectedRow = row;
        this._setAttr(row, 'aria-selected', 'true');
        this._setStateClass(row, this.selectedRowCss, true);
    }

    /**
     * Adds a cell to the selection.
     * @param {HTMLTableCellElement} cell Cell to add
     * @private
     */
    _addCellSelection(cell) {
        if (!cell || this.selectedCells.includes(cell)) {
            return;
        }
        this.selectedCells.push(cell);
        this.selectedCell = cell;
        this._setAttr(cell, 'aria-selected', 'true');
        this._setStateClass(cell, this.selectedCellCss, true);
    }

    /**
     * Replaces cell selection with a single cell.
     * @param {?HTMLTableCellElement} cell Cell to select
     * @private
     */
    _replaceCellSelection(cell) {
        this._clearCellSelections();
        this._addCellSelection(cell);
    }

    /**
     * Toggles selection of a row (Ctrl+click or Ctrl+row click).
     * @param {HTMLTableRowElement} row Row to toggle
     */
    _toggleRowSelection(row) {
        if (this.selectedRows.includes(row)) {
            this.selectedRows = this.selectedRows.filter((r) => r !== row);
            this._clearRowSelection(row);
            this.selectedRow = this.selectedRows.length ?
                this.selectedRows[this.selectedRows.length - 1] : null;
        } else {
            this._addRowSelection(row);
        }
    }

    /**
     * Toggles selection of a cell (Ctrl+click or Ctrl+cell click).
     * @param {HTMLTableCellElement} cell Cell to toggle
     */
    _toggleCellSelection(cell) {
        if (this.selectedCells.includes(cell)) {
            this.selectedCells = this.selectedCells.filter((c) => c !== cell);
            this._clearCellSelection(cell);
            this.selectedCell = this.selectedCells.length ?
                this.selectedCells[this.selectedCells.length - 1] : null;
        } else {
            this._addCellSelection(cell);
        }
    }

    /**
     * Selects a range of rows (Shift+click).
     * @param {HTMLTableRowElement} startRow First row in range
     * @param {HTMLTableRowElement} endRow Last row in range
     */
    _selectRangeRows(startRow, endRow) {
        const startIdx = this._findRowIndex(startRow);
        const endIdx = this._findRowIndex(endRow);
        if (startIdx === -1 || endIdx === -1) {
            return;
        }
        const rows = this.tf.dom().tBodies[0].rows;
        const minIdx = Math.min(startIdx, endIdx);
        const maxIdx = Math.max(startIdx, endIdx);
        const newRows = [];
        for (let i = minIdx; i <= maxIdx; i++) {
            const row = rows[i];
            if (row && this._isDataRow(row) && !row.hidden &&
                row.style.display !== NONE) {
                newRows.push(row);
            }
        }
        this._clearRowSelections();
        this.selectedRows = newRows;
        newRows.forEach((row) => {
            this._setAttr(row, 'aria-selected', 'true');
            this._setStateClass(row, this.selectedRowCss, true);
        });
        this.selectedRow = newRows.length ?
            newRows[newRows.length - 1] : null;
    }

    /**
     * Selects a range of cells (Shift+click).
     * @param {HTMLTableCellElement} startCell First cell in range
     * @param {HTMLTableCellElement} endCell Last cell in range
     */
    _selectRangeCells(startCell, endCell) {
        const startRow = startCell.parentNode;
        const endRow = endCell.parentNode;
        const startIdx = this._findRowIndex(startRow);
        const endIdx = this._findRowIndex(endRow);
        if (startIdx === -1 || endIdx === -1) {
            return;
        }
        const allRows = this.tf.dom().tBodies[0].rows;
        const minIdx = Math.min(startIdx, endIdx);
        const maxIdx = Math.max(startIdx, endIdx);
        const minCol = Math.min(startCell.cellIndex, endCell.cellIndex);
        const maxCol = Math.max(startCell.cellIndex, endCell.cellIndex);
        const newCells = [];
        for (let i = minIdx; i <= maxIdx; i++) {
            const row = allRows[i];
            if (!row) {
                continue;
            }
            for (let j = minCol; j <= maxCol; j++) {
                const cell = row.cells[j];
                if (cell && this._isCellVisible(cell)) {
                    newCells.push(cell);
                }
            }
        }
        this._clearCellSelections();
        this.selectedCells = newCells;
        newCells.forEach((cell) => {
            this._setAttr(cell, 'aria-selected', 'true');
            this._setStateClass(cell, this.selectedCellCss, true);
        });
        this.selectedCell = newCells.length ?
            newCells[newCells.length - 1] : null;
    }

    /**
     * Clears all row selections and ARIA state.
     * @private
     */
    _clearRowSelections() {
        this.selectedRows.forEach((selectedRow) => {
            this._clearRowSelection(selectedRow);
        });
        this.selectedRows = [];
        this.selectedRow = null;
    }

    /**
     * Clears all cell selections and ARIA state.
     * @private
     */
    _clearCellSelections() {
        this.selectedCells.forEach((selectedCell) => {
            this._clearCellSelection(selectedCell);
        });
        this.selectedCells = [];
        this.selectedCell = null;
    }

    /**
     * Finds the row index of a row (for range selection).
     * @param {HTMLTableRowElement} row Row to find
     * @returns {Number} Row index or -1 if not found
     */
    _findRowIndex(row) {
        const rows = this.tf.dom().tBodies[0].rows;
        for (let i = 0; i < rows.length; i++) {
            if (rows[i] === row) {
                return i;
            }
        }
        return -1;
    }

    /**
     * Runs the selection callbacks and applies selection for a cell.
     * @param {HTMLTableCellElement} cell Target cell
     * @param {?Event} evt Originating event
     * @param {Boolean} [force=false] Fire callbacks even if unchanged
     * @private
     */
    _applySelection(cell, evt, force = false) {
        if (!this.selection || !cell) {
            return;
        }
        const row = cell.parentNode;
        const mode = this.defaultSelection;
        if (this._selectionModel === 'multiple') {
            this._applyMultipleSelection(cell, evt);
            return;
        }
        let selectedElement;
        let changed;
        if (mode === 'row') {
            selectedElement = row;
            changed = !this.selectedRows.includes(row);
        } else if (mode === 'cell') {
            selectedElement = cell;
            changed = !this.selectedCells.includes(cell);
        } else {
            const rowSelected = this.selectedRows.includes(row);
            const cellSelected = this.selectedCells.includes(cell);
            selectedElement = cell;
            changed = !rowSelected || !cellSelected;
        }
        if (!changed && !force) {
            return;
        }
        const before = mode === 'row' ?
            this.onBeforeSelectedRow : this.onBeforeSelectedCell;
        const after = mode === 'row' ?
            this.onAfterSelectedRow : this.onAfterSelectedCell;
        before.call(null, this, selectedElement, evt);
        this._setSelection(row, cell);
        after.call(null, this, selectedElement, evt);
    }

    /**
     * Applies selection in multiple selection mode.
     * @param {HTMLTableCellElement} cell Target cell
     * @param {?Event} evt Originating event
     * @private
     */
    _applyMultipleSelection(cell, evt) {
        const row = cell.parentNode;
        const mode = this.defaultSelection;
        const ctrl = Boolean(evt && (evt.ctrlKey || evt.metaKey));
        const shift = Boolean(evt && evt.shiftKey);
        const selectedElement = mode === 'row' ? row : cell;
        const before = mode === 'row' ?
            this.onBeforeSelectedRow : this.onBeforeSelectedCell;
        const after = mode === 'row' ?
            this.onAfterSelectedRow : this.onAfterSelectedCell;

        if (ctrl) {
            const removing = mode === 'cell' ?
                this.selectedCells.includes(cell) :
                this.selectedRows.includes(row);
            before.call(null, this, selectedElement, evt);
            if (mode === 'cell') {
                this._toggleCellSelection(cell);
                this._selectionAnchorCell = cell;
            } else if (mode === 'row') {
                this._toggleRowSelection(row);
                this._selectionAnchorRow = row;
            } else {
                if (removing) {
                    this.deselectRow(row);
                } else {
                    this._addRowSelection(row);
                    this._replaceCellSelection(cell);
                }
                this._selectionAnchorRow = row;
                this._selectionAnchorCell = cell;
            }
            if (!removing) {
                after.call(null, this, selectedElement, evt);
            }
            return;
        }
        if (shift) {
            if (mode === 'cell') {
                if (this._selectionAnchorCell) {
                    this._selectRangeCells(this._selectionAnchorCell, cell);
                }
            } else if (this._selectionAnchorRow) {
                this._selectRangeRows(this._selectionAnchorRow, row);
                if (mode === 'both') {
                    if (this.selectedRows.includes(row)) {
                        this._replaceCellSelection(cell);
                    } else {
                        this._clearCellSelections();
                    }
                    this._selectionAnchorCell = cell;
                }
            }
            return;
        }

        this._applyMultiplePlainSelection(row, cell, evt, mode,
            selectedElement, before, after);
    }

    /**
     * Applies selection without modifiers in multiple selection mode.
     * @param {HTMLTableRowElement} row Target row
     * @param {HTMLTableCellElement} cell Target cell
     * @param {?Event} evt Originating event
     * @param {String} mode Selection mode
     * @param {Element} selectedElement Element passed to callbacks
     * @param {Function} before Before-selection callback
     * @param {Function} after After-selection callback
     * @private
     */
    _applyMultiplePlainSelection(row, cell, evt, mode, selectedElement,
        before, after) {
        const isSelected = mode === 'row' ?
            this.selectedRows.includes(row) :
            mode === 'cell' ?
                this.selectedCells.includes(cell) :
                this.selectedRows.includes(row) &&
                    this.selectedCells.includes(cell);
        const isKeydown = Boolean(evt && evt.type === 'keydown');
        const isPointer = Boolean(evt && !isKeydown);
        const key = evt && evt.key || '';
        const code = evt && (evt.keyCode || evt.which) || 0;
        const activation = !isKeydown || key === 'Enter' || key === ' ' ||
            key === 'Spacebar' || code === KEY_CODE.ENTER ||
            code === KEY_CODE.SPACE;
        if (isKeydown && !activation) {
            return;
        }
        if (!isPointer && isSelected) {
            return;
        }

        before.call(null, this, selectedElement, evt);
        if (isPointer) {
            this.clearSelections();
            if (mode === 'row') {
                this._setSelection(row, null);
                this._selectionAnchorRow = row;
            } else if (mode === 'cell') {
                this._setSelection(null, cell);
                this._selectionAnchorCell = cell;
            } else {
                this._setSelection(row, cell);
                this._selectionAnchorRow = row;
                this._selectionAnchorCell = cell;
            }
        } else if (mode === 'row') {
            this._addRowSelection(row);
            this._selectionAnchorRow = row;
        } else if (mode === 'cell') {
            this._addCellSelection(cell);
            this._selectionAnchorCell = cell;
        } else {
            this._addRowSelection(row);
            this._replaceCellSelection(cell);
            this._selectionAnchorRow = row;
            this._selectionAnchorCell = cell;
        }
        after.call(null, this, selectedElement, evt);
    }

    /**
     * Removes all selection ARIA attributes after disabling selection.
     * @private
     */
    _removeSelectionAttributes() {
        if (this.table) {
            this._setAttr(this.table, 'aria-multiselectable', null);
            const grid = this.tf.gridLayout &&
                this.tf.feature('gridLayout');
            const headTbl = grid && grid.headTbl;
            if (headTbl && headTbl !== this.table) {
                this._setAttr(headTbl, 'aria-multiselectable', null);
            }
        }
        this._dataRows().forEach((row) => {
            if (row.getAttribute('aria-selected') !== null) {
                this._setAttr(row, 'aria-selected', null);
            }
            Array.prototype.forEach.call(row.cells, (cell) => {
                if (cell.getAttribute('aria-selected') !== null) {
                    this._setAttr(cell, 'aria-selected', null);
                }
            });
        });
    }

    /**
     * Moves focus to a cell and updates selection.
     * @param {HTMLTableCellElement} cell Target cell
     * @param {?Event} evt Originating event
     * @private
     */
    _moveToCell(cell, evt) {
        if (!cell || !this._isCellVisible(cell)) {
            return;
        }
        this._setActiveCell(cell);
        this._focusCell(cell);
        this._applySelection(cell, evt);
    }

    /**
     * Moves focus horizontally, wrapping to the adjacent row at row edges.
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Number} direction -1 or 1
     * @param {Event} evt Keyboard event
     * @param {Boolean} [wrap=true] Whether a grid-edge move wraps within
     * the current row
     * @returns {Boolean} Whether focus moved to another cell
     * @private
     */
    _moveHorizontal(cell, direction, evt, wrap = true) {
        const row = cell.parentNode;
        const cells = this._visibleCells(row);
        const index = cells.indexOf(cell);
        if (index === -1) {
            return false;
        }
        const adjacent = cells[index + direction];
        if (adjacent) {
            this._moveToCell(adjacent, evt);
            return true;
        }
        const visible = this._visibleRows();
        const visibleIndex = visible.indexOf(row);
        let nextRow = visibleIndex === -1 ? null :
            visible[visibleIndex + direction];
        if (!nextRow) {
            const all = this._allValidRows();
            const allIndex = all.indexOf(row);
            nextRow = allIndex === -1 ? null : all[allIndex + direction];
        }
        if (!nextRow) {
            if (!wrap) {
                return false;
            }
            nextRow = row;
        }
        const targetCells = this._rowCells(nextRow);
        if (targetCells.length === 0) {
            return false;
        }
        const target = targetCells[direction > 0 ?
            0 : targetCells.length - 1];
        if (target === cell) {
            return false;
        }
        this._navigateToCell(target, evt);
        return true;
    }

    /**
     * Moves focus to the nearest focusable element before or after the grid.
     * @param {Number} direction -1 for previous, 1 for next
     * @returns {Boolean} Whether focus moved
     * @private
     */
    _focusOutsideGrid(direction) {
        const table = this.table;
        const root = table && table.ownerDocument;
        if (!root) {
            return false;
        }
        const grid = this.tf.gridLayout && this.tf.feature('gridLayout');
        const headTbl = grid && grid.headTbl;
        const selector = 'a[href], button, input, select, textarea, ' +
            'summary, [tabindex], [contenteditable="true"]';
        const candidates = Array.prototype.filter.call(
            root.querySelectorAll(selector),
            (element) => {
                if (element.disabled || element.hidden ||
                    element.tabIndex < 0 || table.contains(element) ||
                    (headTbl && headTbl.contains(element))) {
                    return false;
                }
                if (element.getAttribute('aria-hidden') === 'true') {
                    return false;
                }
                const view = root.defaultView;
                const style = view && view.getComputedStyle(element);
                return !style || (style.display !== 'none' &&
                    style.visibility !== 'hidden');
            });
        let target = null;
        candidates.forEach((element) => {
            const position = table.compareDocumentPosition(element);
            if (direction > 0) {
                if (!target &&
                    (position & Node.DOCUMENT_POSITION_FOLLOWING)) {
                    target = element;
                }
            } else if (position & Node.DOCUMENT_POSITION_PRECEDING) {
                target = element;
            }
        });
        if (!target || typeof target.focus !== 'function') {
            return false;
        }
        target.focus();
        return true;
    }

    /**
     * Moves focus vertically, crossing page boundaries when needed.
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Number} direction -1 or 1
     * @param {Event} evt Keyboard event
     * @private
     */
    _moveVertical(cell, direction, evt) {
        const row = cell.parentNode;
        const visible = this._visibleRows();
        const visibleIndex = visible.indexOf(row);
        if (visibleIndex === -1) {
            return;
        }
        const nextVisible = visible[visibleIndex + direction];
        if (nextVisible) {
            const target = this._cellForColumn(nextVisible, cell.cellIndex);
            if (target) {
                this._moveToCell(target, evt);
            }
            return;
        }
        const all = this._allValidRows();
        const allIndex = all.indexOf(row);
        if (allIndex === -1) {
            return;
        }
        const nextRow = all[allIndex + direction];
        if (!nextRow) {
            return;
        }
        const target = this._cellForColumn(nextRow, cell.cellIndex);
        if (target) {
            this._navigateToCell(target, evt);
        }
    }

    /**
     * Moves focus to a cell, changing pages when the cell is off-page.
     * @param {HTMLTableCellElement} cell Target cell
     * @param {?Event} evt Originating event
     * @private
     */
    _navigateToCell(cell, evt) {
        const row = cell.parentNode;
        if (row.style.display === NONE) {
            const paging = this.tf.paging ? this.tf.feature('paging') : null;
            const all = this._allValidRows();
            const rowIndex = all.indexOf(row);
            if (paging && paging.pageLength && rowIndex >= 0 &&
                typeof paging.changePage === 'function') {
                const page = Math.floor(rowIndex / paging.pageLength);
                this._pendingFocusCell = cell;
                paging.changePage(page);
                this._pendingFocusCell = null;
            }
        }
        if (this._isCellVisible(cell)) {
            this._moveToCell(cell, evt);
        }
    }

    /**
     * Moves focus by one page of rows.
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Number} direction -1 or 1
     * @param {Event} evt Keyboard event
     * @private
     */
    _movePage(cell, direction, evt) {
        const all = this._allValidRows();
        const rowIndex = all.indexOf(cell.parentNode);
        if (rowIndex === -1) {
            return;
        }
        if ((direction === 1 && rowIndex === all.length - 1) ||
            (direction === -1 && rowIndex === 0)) {
            return;
        }
        const paging = this.tf.paging ? this.tf.feature('paging') : null;
        const visible = this._visibleRows();
        const step = paging && paging.pageLength ?
            paging.pageLength : Math.max(1, visible.length);
        let targetIndex = rowIndex + direction * step;
        if (targetIndex < 0) {
            targetIndex = 0;
        }
        if (targetIndex >= all.length) {
            targetIndex = all.length - 1;
        }
        const targetRow = all[targetIndex];
        const target = this._cellForColumn(targetRow, cell.cellIndex);
        if (target) {
            this._navigateToCell(target, evt);
        }
    }

    /**
     * Moves focus to the first or last cell in the current row.
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Boolean} toEnd Whether to move to the last cell
     * @param {Event} evt Keyboard event
     * @private
     */
    _moveRowEdge(cell, toEnd, evt) {
        const cells = this._visibleCells(cell.parentNode);
        if (cells.length === 0) {
            return;
        }
        this._moveToCell(toEnd ? cells[cells.length - 1] : cells[0], evt);
    }

    /**
     * Moves focus to the first or last cell in the grid.
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Boolean} toEnd Whether to move to the last cell
     * @param {Event} evt Keyboard event
     * @private
     */
    _moveGridEdge(cell, toEnd, evt) {
        const rows = this._allValidRows();
        if (rows.length === 0) {
            return;
        }
        const row = toEnd ? rows[rows.length - 1] : rows[0];
        const cells = this._rowCells(row);
        if (cells.length === 0) {
            return;
        }
        const target = toEnd ? cells[cells.length - 1] : cells[0];
        this._navigateToCell(target, evt);
    }

    /**
     * Handles printable-character type-ahead in the current column.
     * @param {String} char Typed character
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Event} evt Keyboard event
     * @returns {Boolean} True when a matching cell was focused
     * @private
     */
    _handleTypeahead(char, cell, evt) {
        if (this._typeaheadTimer !== null) {
            root.clearTimeout(this._typeaheadTimer);
            this._typeaheadTimer = null;
        }
        this._typeahead += char.toLowerCase();
        const buffer = this._typeahead;
        this._typeaheadTimer = root.setTimeout(() => {
            this._typeahead = '';
            this._typeaheadTimer = null;
        }, TYPEAHEAD_DELAY);

        const rows = this._visibleRows();
        const start = rows.indexOf(cell.parentNode);
        if (start === -1 || rows.length < 2) {
            return false;
        }
        let query = buffer;
        if (buffer.length > 1) {
            const repeated = buffer.split('').every((value) =>
                value === buffer[0]);
            if (repeated) {
                query = buffer[0];
            }
        }
        for (let offset = 1; offset < rows.length; offset++) {
            const row = rows[(start + offset) % rows.length];
            const target = this._cellForColumn(row, cell.cellIndex);
            if (!target) {
                continue;
            }
            const text = getText(target).toLowerCase();
            if (text.indexOf(query) === 0) {
                this._moveToCell(target, evt);
                return true;
            }
        }
        return false;
    }

    /**
     * Handles Enter activation and optional inline editing.
     * @param {HTMLTableCellElement} cell Current cell
     * @param {Event} evt Keyboard event
     * @private
     */
    _handleEnter(cell, evt) {
        this._setActiveCell(cell);
        this._applySelection(cell, evt);
        this.onValidateRow.call(null, this, cell.parentNode, evt);
        if (this.editable) {
            this._startEdit(cell);
        }
    }

    /**
     * Handles keydown events delegated from the grid table.
     * @param {Event} evt Keyboard event
     * @private
     */
    _handleKeyDown(evt) {
        if (!this.initialized || !this.enabled) {
            return;
        }
        const target = targetEvt(evt);
        if (!target || (this.editing && this.editing.editor &&
            (target === this.editing.editor ||
                this.editing.editor.contains(target)))) {
            return;
        }
        const cell = target.nodeName === 'TD' || target.nodeName === 'TH' ?
            target : null;
        if (!cell || !this._isCellVisible(cell)) {
            return;
        }

        const key = evt.key || '';
        const code = evt.keyCode || evt.which || 0;
        const ctrl = evt.ctrlKey || evt.metaKey;
        const alt = evt.altKey;
        const shift = evt.shiftKey;
        if (alt) {
            return;
        }

        this._handleArrowKeys(evt, key, code, ctrl, alt, shift, cell);
        if (!this.initialized) {
            return;
        }
        this._handleHomeEnd(evt, key, code, ctrl, alt, shift, cell);
        if (!this.initialized) {
            return;
        }
        this._handleHomeEndCtrl(evt, key, code, ctrl, alt, shift, cell);
        if (!this.initialized) {
            return;
        }
        this._handlePageKeys(evt, key, code, ctrl, alt, shift, cell);
        if (!this.initialized) {
            return;
        }
        this._handleEnterSpaceF2(evt, key, code, ctrl, alt, shift, cell);
        if (!this.initialized || this.editing) {
            return;
        }
        this._handleTypeaheadChar(evt, key, code, ctrl, alt, shift, cell);
    }

    /**
     * Handles arrow and Tab key navigation within the grid.
     * @param {Event} evt Keyboard event
     * @param {String} key Key string
     * @param {Number} code Key code
     * @param {Boolean} ctrl Control key pressed
     * @param {Boolean} alt Alt key pressed
     * @param {Boolean} shift Shift key pressed
     * @param {HTMLTableCellElement} cell Current cell
     * @private
     */
    _handleArrowKeys(evt, key, code, ctrl, alt, shift, cell) {
        if (key === 'Tab' || code === KEY_CODE.TAB) {
            if (ctrl) {
                return;
            }
            const direction = shift ? -1 : 1;
            if (this._moveHorizontal(cell, direction, evt, false) ||
                this._focusOutsideGrid(direction)) {
                cancelEvt(evt);
            }
            return;
        }
        if (shift) {
            return;
        }
        if (key === 'ArrowLeft' || key === 'Left' ||
            code === KEY_CODE.LEFT) {
            cancelEvt(evt);
            this._moveHorizontal(cell, -1, evt);
            return;
        }
        if (key === 'ArrowRight' || key === 'Right' ||
            code === KEY_CODE.RIGHT) {
            cancelEvt(evt);
            this._moveHorizontal(cell, 1, evt);
            return;
        }
        if (key === 'ArrowUp' || key === 'Up' ||
            code === KEY_CODE.UP) {
            cancelEvt(evt);
            this._moveVertical(cell, -1, evt);
            return;
        }
        if (key === 'ArrowDown' || key === 'Down' ||
            code === KEY_CODE.DOWN) {
            cancelEvt(evt);
            this._moveVertical(cell, 1, evt);
            return;
        }
    }

    /**
     * Handles Home and End key navigation within the grid.
     * @param {Event} evt Keyboard event
     * @param {String} key Key string
     * @param {Number} code Key code
     * @param {Boolean} ctrl Control key pressed
     * @param {Boolean} alt Alt key pressed
     * @param {Boolean} shift Shift key pressed
     * @param {HTMLTableCellElement} cell Current cell
     * @private
     */
    _handleHomeEnd(evt, key, code, ctrl, alt, shift, cell) {
        if (shift || alt || ctrl) {
            return;
        }
        if (key === 'Home' || code === KEY_CODE.HOME) {
            cancelEvt(evt);
            this._moveRowEdge(cell, false, evt);
            return;
        }
        if (key === 'End' || code === KEY_CODE.END) {
            cancelEvt(evt);
            this._moveRowEdge(cell, true, evt);
            return;
        }
    }

    /**
     * Handles PageUp and PageDown key navigation within the grid.
     * @param {Event} evt Keyboard event
     * @param {String} key Key string
     * @param {Number} code Key code
     * @param {Boolean} ctrl Control key pressed
     * @param {Boolean} alt Alt key pressed
     * @param {Boolean} shift Shift key pressed
     * @param {HTMLTableCellElement} cell Current cell
     * @private
     */
    _handlePageKeys(evt, key, code, ctrl, alt, shift, cell) {
        if (shift || ctrl || alt) {
            return;
        }
        if (key === 'PageDown' || code === KEY_CODE.PAGE_DOWN) {
            cancelEvt(evt);
            this._movePage(cell, 1, evt);
            return;
        }
        if (key === 'PageUp' || code === KEY_CODE.PAGE_UP) {
            cancelEvt(evt);
            this._movePage(cell, -1, evt);
            return;
        }
    }

    /**
     * Handles Enter, Space and F2 key actions within the grid.
     * @param {Event} evt Keyboard event
     * @param {String} key Key string
     * @param {Number} code Key code
     * @param {Boolean} ctrl Control key pressed
     * @param {Boolean} alt Alt key pressed
     * @param {Boolean} shift Shift key pressed
     * @param {HTMLTableCellElement} cell Current cell
     * @private
     */
    _handleEnterSpaceF2(evt, key, code, ctrl, alt, shift, cell) {
        if (shift || ctrl || alt) {
            return;
        }
        if (key === 'Enter' || code === KEY_CODE.ENTER) {
            if (evt.repeat) {
                return;
            }
            cancelEvt(evt);
            this._handleEnter(cell, evt);
            return;
        }
        if (key === ' ' || key === 'Spacebar' || code === KEY_CODE.SPACE) {
            if (evt.repeat) {
                return;
            }
            cancelEvt(evt);
            this._applySelection(cell, evt);
            if (this.editable) {
                this._startEdit(cell);
            }
            return;
        }
        if (key === 'F2' || code === KEY_CODE.F2) {
            cancelEvt(evt);
            if (this.editable) {
                this._startEdit(cell);
            }
            return;
        }
    }

    /**
     * Handles printable-character type-ahead in the current column.
     * @param {Event} evt Keyboard event
     * @param {String} key Key string
     * @param {Number} code Key code
     * @param {Boolean} ctrl Control key pressed
     * @param {Boolean} alt Alt key pressed
     * @param {Boolean} shift Shift key pressed
     * @param {HTMLTableCellElement} cell Current cell
     * @private
     */
    _handleTypeaheadChar(evt, key, code, ctrl, alt, shift, cell) {
        if (shift || ctrl || alt || key.length !== 1 ||
            key === ' ') {
            return;
        }
        cancelEvt(evt);
        this._handleTypeahead(key, cell, evt);
    }

    /**
     * Handles Ctrl+Home and Ctrl+End to move to grid edges.
     * @param {Event} evt Keyboard event
     * @param {String} key Key string
     * @param {Number} code Key code
     * @param {Boolean} ctrl Control key pressed
     * @param {Boolean} alt Alt key pressed
     * @param {Boolean} shift Shift key pressed
     * @param {HTMLTableCellElement} cell Current cell
     * @private
     */
    _handleHomeEndCtrl(evt, key, code, ctrl, alt, shift, cell) {
        if (!ctrl || shift || alt) {
            return;
        }
        if (key === 'Home' || code === KEY_CODE.HOME) {
            cancelEvt(evt);
            this._moveGridEdge(cell, false, evt);
            return;
        }
        if (key === 'End' || code === KEY_CODE.END) {
            cancelEvt(evt);
            this._moveGridEdge(cell, true, evt);
            return;
        }
    }

    /**
     * Returns the data cell associated with a pointer event.
     * @param {Event} evt DOM event
     * @returns {?HTMLTableCellElement} Data cell
     * @private
     */
    _cellFromEvent(evt) {
        const target = targetEvt(evt);
        if (!target || !this.table) {
            return null;
        }
        if (this.editing && this.editing.editor &&
            (target === this.editing.editor ||
                this.editing.editor.contains(target))) {
            return null;
        }
        let cell = null;
        let node = target;
        while (node && node !== this.table) {
            if (node.nodeName === 'TD' || node.nodeName === 'TH') {
                cell = node;
                break;
            }
            node = node.parentNode;
        }
        if (!cell || !this._isCellVisible(cell)) {
            return null;
        }
        let check = target;
        while (check && check !== cell) {
            const name = check.nodeName;
            if (name === 'A' || name === 'BUTTON' || name === 'INPUT' ||
                name === 'SELECT' || name === 'TEXTAREA' ||
                name === 'LABEL' || name === 'OPTION') {
                return null;
            }
            if (check.getAttribute) {
                const tabindex = check.getAttribute('tabindex');
                if (tabindex !== null && tabindex !== '-1') {
                    return null;
                }
            }
            check = check.parentNode;
        }
        return cell;
    }

    /**
     * Handles pointer selection on a data cell.
     * @param {Event} evt Click event
     * @private
     */
    _handleClick(evt) {
        if (!this.initialized || !this.enabled) {
            return;
        }
        const cell = this._cellFromEvent(evt);
        if (!cell) {
            return;
        }
        this._setActiveCell(cell);
        this._focusCell(cell);
        this._applySelection(cell, evt);
    }

    /**
     * Handles double-click validation and inline editing.
     * @param {Event} evt Double-click event
     * @private
     */
    _handleDblClick(evt) {
        if (!this.initialized || !this.enabled) {
            return;
        }
        const cell = this._cellFromEvent(evt);
        if (!cell) {
            return;
        }
        this._setActiveCell(cell);
        this._focusCell(cell);
        this._applySelection(cell, evt);
        this.onValidateRow.call(null, this, cell.parentNode, evt);
        if (this.editable) {
            cancelEvt(evt);
            this._startEdit(cell);
        }
    }

    /**
     * Keeps roving tabindex synchronised when a cell receives focus.
     * @param {Event} evt Focusin event
     * @private
     */
    _handleFocusIn(evt) {
        if (!this.initialized || !this.enabled) {
            return;
        }
        const target = targetEvt(evt);
        if (!target || (target.nodeName !== 'TD' &&
            target.nodeName !== 'TH') || !this._isCellVisible(target)) {
            return;
        }
        if (this.activeCell !== target) {
            this._setActiveCell(target);
        }
    }

    /**
     * Returns the editor configuration for a column.
     * @param {Number} colIndex Column index
     * @returns {Object} Editor configuration
     * @private
     */
    _editorConfig(colIndex) {
        const entry = this.cellEditors[colIndex];
        return isObj(entry) ? entry : {};
    }

    /**
     * Builds the accessible name for an inline editor.
     * @param {Number} colIndex Column index
     * @returns {String} Accessible name
     * @private
     */
    _editorLabel(colIndex) {
        const headers = this.tf.getHeadersText();
        const header = String(headers[colIndex] || '').trim();
        return header ? `Edit ${header}` : 'Edit cell';
    }

    /**
     * Applies configured attributes to an editor element.
     * @param {Element} editor Editor control
     * @param {Object} config Editor configuration
     * @private
     */
    _applyEditorAttributes(editor, config) {
        const attributes = config && config.attributes;
        if (isArray(attributes)) {
            attributes.forEach((entry) => {
                if (isArray(entry) && entry.length >= 2) {
                    editor.setAttribute(entry[0], entry[1]);
                }
            });
        } else if (isObj(attributes)) {
            Object.keys(attributes).forEach((name) => {
                editor.setAttribute(name, attributes[name]);
            });
        }
    }

    /**
     * Builds the options of a select editor from the column filter.
     * @param {Number} colIndex Column index
     * @param {String} value Current cell text
     * @returns {HTMLSelectElement} Select editor
     * @private
     */
    _buildSelectEditor(colIndex, value) {
        const select = createElm('select');
        const filter = this.tf.getFilterElement(colIndex);
        let source = null;
        if (filter && filter.nodeName === 'SELECT') {
            source = filter;
        } else if (filter && filter.shadowRoot) {
            source = filter.shadowRoot.querySelector('select');
        }
        const values = [];
        const texts = [];
        const addOption = (text, optionValue) => {
            if (values.indexOf(optionValue) !== -1) {
                return;
            }
            values.push(optionValue);
            texts.push(text);
        };
        if (source && source.options) {
            Array.prototype.forEach.call(source.options, (option) => {
                if (option.value !== '') {
                    addOption(option.textContent, option.value);
                }
            });
        }
        if (value !== '' && values.indexOf(value) === -1) {
            addOption(value, value);
        }
        texts.forEach((text, index) => {
            const option = createElm('option', ['value', values[index]]);
            option.textContent = text;
            select.appendChild(option);
        });
        select.value = value;
        return select;
    }

    /**
     * Starts inline editing on a cell.
     * @param {?HTMLTableCellElement} cell Cell to edit
     * @private
     */
    _startEdit(cell) {
        if (!this.editable || !cell || !this._isCellVisible(cell)) {
            return;
        }
        if (this.editing) {
            this._finishEdit(true, false);
        }
        const row = cell.parentNode;
        const colIndex = cell.cellIndex;
        const config = this._editorConfig(colIndex);
        const type = defaultsStr(config.type, 'input').toLowerCase();
        const text = getText(cell);
        let editor;
        let editorClass = 'ezInputEditor';
        if (type === 'textarea') {
            editor = createElm('textarea');
            editorClass = 'ezTextareaEditor';
        } else if (type === 'select') {
            editor = this._buildSelectEditor(colIndex, text);
            editorClass = 'ezSelectEditor';
        } else {
            editor = createElm('input', ['type', 'text']);
            if (type !== 'input') {
                editor.setAttribute('type', type);
            }
        }
        this._applyEditorAttributes(editor, config);
        editor.className = editorClass;
        if (!editor.getAttribute('aria-label')) {
            editor.setAttribute('aria-label', this._editorLabel(colIndex));
        }
        if (editor.nodeName !== 'SELECT') {
            editor.value = text;
        }

        const nodes = [];
        while (cell.firstChild) {
            nodes.push(cell.firstChild);
            cell.removeChild(cell.firstChild);
        }
        cell.appendChild(editor);

        const state = {
            cell,
            row,
            colIndex,
            editor,
            nodes,
            originalValue: text,
            onKeydown: null,
            onBlur: null
        };
        state.onKeydown = (evt) => this._handleEditorKeyDown(evt);
        state.onBlur = () => {
            if (this.editing === state) {
                this._finishEdit(true, false);
            }
        };
        addEvt(editor, 'keydown', state.onKeydown);
        addEvt(editor, 'blur', state.onBlur);
        this.editing = state;
        this._setStateClass(row, this.activeRowCss, true);
        this._setStateClass(cell, this.activeCellCss, true);
        editor.focus();
        if (editor.select) {
            editor.select();
        }
    }

    /**
     * Handles keys inside the inline editor.
     * @param {Event} evt Keyboard event
     * @private
     */
    _handleEditorKeyDown(evt) {
        const state = this.editing;
        if (!state) {
            return;
        }
        const key = evt.key || '';
        const code = evt.keyCode || evt.which || 0;
        if (key === 'Escape' || code === KEY_CODE.ESCAPE) {
            cancelEvt(evt);
            evt.stopPropagation();
            this._finishEdit(false, true);
            return;
        }
        if (key === 'Enter' || code === KEY_CODE.ENTER) {
            if (state.editor.nodeName === 'TEXTAREA' &&
                !(evt.ctrlKey || evt.metaKey)) {
                return;
            }
            cancelEvt(evt);
            evt.stopPropagation();
            this._finishEdit(true, true);
            return;
        }
        if (key === 'Tab' || code === KEY_CODE.TAB) {
            evt.stopPropagation();
            const direction = evt.shiftKey ? -1 : 1;
            const cell = state.cell;
            this._finishEdit(true, false);
            if (this._moveHorizontal(cell, direction, evt, false) ||
                this._focusOutsideGrid(direction)) {
                cancelEvt(evt);
            }
        }
    }

    /**
     * Finishes inline editing by committing or cancelling the value.
     * @param {Boolean} commit Whether to keep the editor value
     * @param {Boolean} focusCell Whether to focus the edited cell
     * @private
     */
    _finishEdit(commit, focusCell) {
        const state = this.editing;
        if (!state) {
            return;
        }
        this.editing = null;
        const {cell, editor, nodes, originalValue} = state;
        removeEvt(editor, 'keydown', state.onKeydown);
        removeEvt(editor, 'blur', state.onBlur);
        const value = commit ? editor.value : originalValue;
        if (editor.parentNode) {
            removeElm(editor);
        }
        if (!commit || value === originalValue) {
            while (cell.firstChild) {
                cell.removeChild(cell.firstChild);
            }
            nodes.forEach((node) => cell.appendChild(node));
        } else {
            cell.textContent = value;
            this._addClass(cell, 'ezModifiedCell');
            this.tf.emitter.emit('cell-edited', this.tf, cell,
                originalValue, value, this);
        }
        this._setStateClass(cell.parentNode, this.activeRowCss, false);
        this._setStateClass(cell, this.activeCellCss, false);
        if (focusCell) {
            this._setActiveCell(cell);
            this._focusCell(cell);
        } else if (this.activeCell === cell) {
            this._setStateClass(cell.parentNode, this.activeRowCss, true);
            this._setStateClass(cell, this.activeCellCss, true);
        }
    }
}
