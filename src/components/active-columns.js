/**
 * Shared active-column defaults and body cell selector used by the
 * `<tf-active-column>` marker and its MarkActiveColumns bridge (#1162).
 */

/**
 * Default class applied to an active column header.
 * @type {String}
 */
export const ACTIVE_HEADER_CLASS = 'activeHeader';

/**
 * Default class applied to an active column cell.
 * @type {String}
 */
export const ACTIVE_CELL_CLASS = 'activeCell';

/**
 * Selector of the body cells of a column.
 * @param {Number} colIndex Logical column index
 * @return {String} CSS selector
 */
export function activeColumnCellSelector(colIndex) {
    return `tbody td:nth-child(${colIndex + 1})`;
}
