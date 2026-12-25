import ApgDataGrid from './apgGrid.js';
import AdapterEzEditTable from './adapterEzEditTable.js';

/**
 * Advanced Grid extension: native APG Data Grid mode with an optional
 * legacy ezEditTable adapter.
 *
 * The native mode is the default. It applies `role="grid"` with roving
 * tabindex, keyboard navigation (arrows, Home/End, Ctrl+Home/End,
 * PageUp/PageDown, type-ahead), row/cell/both selection with callbacks,
 * and inline cell editors from `cell_editors`.
 *
 * Pass `mode: 'legacy'` or any ezEditTable dependency option (`filename`,
 * `vendor_path`, `load_stylesheet`, `stylesheet`, `stylesheet_name`,
 * `startRow`) to load the external ezEditTable library through its adapter.
 * Removing those dependency options selects the native mode.
 *
 * Both modes expose the legacy option surface: `selection`,
 * `default_selection` (`row`/`cell`/`both`), `editable`,
 * `on_before_selected_row`, `on_after_selected_row`,
 * `on_before_selected_cell`, `on_after_selected_cell`, `on_validate_row`,
 * `editor_model`, `cell_editors`, `actions`.
 */
export default class AdvancedGrid {

    /**
     * Creates an instance of AdvancedGrid.
     *
     * @param {TableFilter} tf TableFilter instance
     * @param {Object} ext Extension configuration
     */
    constructor(tf, ext) {
        this.tf = tf;
        this.cfg = ext || {};

        // Detect legacy mode: explicit `mode: 'legacy'` or ezEditTable
        // dependency configuration present
        const legacyMode = Boolean(this.cfg.mode === 'legacy' ||
            this.cfg.filename || this.cfg.vendor_path ||
            this.cfg.load_stylesheet || this.cfg.stylesheet ||
            this.cfg.stylesheet_name || this.cfg.startRow);

        this._legacyMode = legacyMode;

        if (legacyMode) {
            this._impl = new AdapterEzEditTable(tf, this.cfg);
        } else {
            this._impl = new ApgDataGrid(tf, this.cfg);
        }
    }

    /**
     * Calls a method on the legacy ezEditTable selection controller.
     * @param {String} name Method name
     * @param {Array} args Arguments
     * @param {*} fallback Value returned when unavailable
     * @returns {*} Method result or fallback
     * @private
     */
    _legacySelectionCall(name, args, fallback) {
        const ezEditTable = this._ezEditTable;
        const selection = ezEditTable && ezEditTable.Selection;
        const fn = selection && selection[name];
        return typeof fn === 'function' ?
            fn.apply(selection, args) : fallback;
    }

    /**
     * Initialises the selected implementation.
     */
    init() {
        this._impl.init();
    }

    /**
     * Resets the grid state.
     */
    reset() {
        this._impl.reset();
    }

    /**
     * Toggles selection and inline editing.
     */
    toggle() {
        this._impl.toggle();
    }

    /**
     * Destroys the grid and restores the table.
     */
    destroy() {
        this._impl.destroy();
    }

    /**
     * Returns the active cell (native mode) or delegates to ezEditTable
     * (legacy mode).
     *
     * @returns {?HTMLTableCellElement|*} Active cell
     */
    getActiveCell() {
        return this._legacyMode ?
            this._legacySelectionCall('GetActiveCell', [], null) :
            this._impl.getActiveCell();
    }

    /**
     * Returns the row containing the active cell.
     *
     * @returns {?HTMLTableRowElement|*} Active row
     */
    getActiveRow() {
        return this._legacyMode ?
            this._legacySelectionCall('GetActiveRow', [], null) :
            this._impl.getActiveRow();
    }

    /**
     * Returns the values of the active row.
     *
     * @returns {Array<String>} Cell texts
     */
    getActiveRowValues() {
        return this._legacyMode ?
            this._legacySelectionCall('GetActiveRowValues', [], []) :
            this._impl.getActiveRowValues();
    }

    /**
     * Returns the currently selected rows.
     *
     * @returns {Array<HTMLTableRowElement>} Selected rows
     */
    getSelectedRows() {
        return this._legacyMode ?
            this._legacySelectionCall('GetSelectedRows', [], []) :
            this._impl.getSelectedRows();
    }

    /**
     * Returns the values of the selected rows.
     *
     * @returns {Array<Array<String>>} Row values
     */
    getSelectedValues() {
        return this._legacyMode ?
            this._legacySelectionCall('GetSelectedValues', [], []) :
            this._impl.getSelectedValues();
    }

    /**
     * Selects a row by index or element.
     *
     * @param {Number|HTMLTableRowElement} row Row index or element
     */
    selectRow(row) {
        if (this._legacyMode) {
            if (typeof row === 'number') {
                this._legacySelectionCall(
                    'SelectRowByIndex', [row], null);
            } else if (row && row.rowIndex !== undefined) {
                this._legacySelectionCall(
                    'SelectRowByIndex', [row.rowIndex], null);
            }
            return;
        }
        this._impl.selectRow(row);
    }

    /**
     * Selects a cell by index or element.
     *
     * @param {Number|HTMLTableCellElement} cell Cell index or element
     */
    selectCell(cell) {
        if (this._legacyMode) {
            let target = cell;
            if (typeof cell === 'number') {
                const row = this.getActiveRow();
                target = row && row.cells ? row.cells[cell] : null;
            }
            if (target) {
                this._legacySelectionCall('SelectCell', [target], null);
            }
            return;
        }
        this._impl.selectCell(cell);
    }

    /**
     * Clears the current selection.
     */
    clearSelections() {
        if (this._legacyMode) {
            this._legacySelectionCall('ClearSelections', [], null);
            return;
        }
        this._impl.clearSelections();
    }

    /**
     * Starts inline editing on the given cell.
     *
     * @param {HTMLTableCellElement} cell Cell to edit
     */
    editCell(cell) {
        if (!this._legacyMode) {
            this._impl.editCell(cell);
        }
    }

    /**
     * Commits the active inline editor.
     */
    commitEdit() {
        if (!this._legacyMode) {
            this._impl.commitEdit();
        }
    }

    /**
     * Cancels the active inline editor.
     */
    cancelEdit() {
        if (!this._legacyMode) {
            this._impl.cancelEdit();
        }
    }

    /**
     * Whether the selected implementation is initialised.
     *
     * @type {Boolean}
     * @readonly
     */
    get initialized() {
        return Boolean(this._impl && this._impl.initialized);
    }

    /**
     * Enables or disables grid interaction.
     *
     * @type {Boolean}
     */
    get enabled() {
        return Boolean(this._impl && this._impl.enabled !== false);
    }

    set enabled(value) {
        if (this._impl) {
            this._impl.enabled = Boolean(value);
        }
    }

    /**
     * Whether selection is enabled.
     *
     * @type {Boolean}
     */
    get selection() {
        return this._legacyMode ?
            Boolean(this.cfg.selection) :
            Boolean(this._impl && this._impl.selection);
    }

    set selection(value) {
        const enabled = Boolean(value);
        if (this._legacyMode) {
            this.cfg.selection = enabled;
        } else if (this._impl) {
            this._impl.selection = enabled;
        }
    }

    /**
     * Whether inline editing is enabled.
     *
     * @type {Boolean}
     */
    get editable() {
        return this._legacyMode ?
            Boolean(this.cfg.editable) :
            Boolean(this._impl && this._impl.editable);
    }

    set editable(value) {
        const enabled = Boolean(value);
        if (this._legacyMode) {
            this.cfg.editable = enabled;
        } else if (this._impl) {
            this._impl.editable = enabled;
        }
    }

    /**
     * Selected default selection mode (`row`, `cell` or `both`).
     *
     * @type {String}
     */
    get defaultSelection() {
        if (this._legacyMode) {
            return this.cfg.default_selection || 'row';
        }
        return this._impl ? this._impl.defaultSelection : 'row';
    }

    /**
     * Exposes the legacy ezEditTable instance when in legacy mode.
     * Returns null in native mode.
     *
     * @type {EditTable|null}
     * @readonly
     */
    get _ezEditTable() {
        return this._legacyMode ? this._impl._ezEditTable : null;
    }
}

AdvancedGrid.meta = {altName: 'advancedGrid'};
