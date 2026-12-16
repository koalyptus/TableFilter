// Shared option-entry normalization for the select-based components
// (`<tf-checklist>`, `<tf-dropdown>`) and the columns visibility
// list (`<tf-cols-visibility>`), kept in one place so the
// components share a source instead of copy-pasting the same entry
// contract.

/**
 * Normalize an option entry into
 * `{value, text, disabled, selected, hidden}`. `checked` is
 * accepted as an alias for `selected` and takes precedence when
 * present.
 * @param {*} entry Primitive value or
 *   `{value, text, disabled, selected, hidden, checked}`
 * @returns {Object} Normalized option
 */
export function normalizeOption(entry) {
    const isObject = entry !== null && typeof entry === 'object';
    const raw = isObject ? entry.value : entry;
    const value = raw == null ? '' : String(raw);
    const text = isObject && entry.text != null ?
        String(entry.text) : value;
    return {
        value,
        text,
        disabled: Boolean(isObject && entry.disabled),
        selected: Boolean(isObject &&
            (entry.checked != null ? entry.checked : entry.selected)),
        hidden: Boolean(isObject && entry.hidden)
    };
}
