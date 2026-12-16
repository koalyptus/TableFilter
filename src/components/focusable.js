// Shared focusable-control selector for the slotted-trigger
// components (`<tf-help>`, `<tf-popup-filter>`,
// `<tf-cols-visibility>`) and their bridges, kept in one place so
// the copies cannot drift.

/**
 * Selector matching focusable controls in slotted trigger markup.
 * @type {String}
 */
export const FOCUSABLE = 'button:not([disabled]), a[href], ' +
    'input:not([disabled]), select:not([disabled]), ' +
    'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
