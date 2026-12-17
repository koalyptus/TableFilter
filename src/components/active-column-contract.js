/**
 * Shared contract of the active-column marker and its MarkActiveColumns
 * bridge (#1162): default class tokens and the body cell selector.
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
