/**
 * `<tf-dropdown>` custom element: drop-down filter.
 *
 * An open shadow root exposing a native `<select>` (`part="select"`),
 * which carries the platform combobox semantics and keyboard behaviour.
 * The shipped stylesheet reproduces the legacy `.flt` and
 * `select.flt_multi` looks on the `select` part
 * (static/style/filters.styl, #1204).
 *
 * Attributes:
 * - `accessible-label` — `aria-label` on the select.
 * - `multiple` — renders the select as a multi-select listbox.
 * - `disabled` — disables the select.
 * - `tooltip` — `title` on the select.
 * - `col` — reserved for #929 column mapping.
 *
 * Options are supplied through `setOptions()`. Each entry is either a
 * primitive value or an object with `value`, `text`, `disabled`,
 * `selected` and `hidden`; `text` defaults to the value and option
 * text renders as `textContent` (markup shown literally, XSS-safe).
 * Each rendered option carries `part="option"`.
 * `setOptions()`
 * clears the previous selection. `setSelectedValues()` selects the
 * options matching the given values and `getSelectedValues()` returns
 * the selected values in option order. The `value` property reads and
 * writes the select's value, and `focus()` focuses the select.
 *
 * Events:
 * - `selection-change` — dispatched when the user changes the selection,
 *   with `detail: {values, value}`. Bubbles and crosses the shadow
 *   boundary. `setOptions()` and `setSelectedValues()` do not dispatch
 *   it. The native `change` event is not composed, so the element
 *   relays it as this event.
 *
 * `setLabel()` reflects the matching attribute. Styling is left to the
 * theme via `--tf-*` custom properties and `::part()`. No CSS class or
 * presentational style is shipped in the element.
 *
 * Importing this module registers the element. It is not part of the
 * legacy webpack bundle; consumers load it as a module.
 */

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
    <select part="select"></select>
`;

/**
 * Normalize an option entry into
 * `{value, text, disabled, selected, hidden}`.
 * @param {*} entry Primitive value or
 *   `{value, text, disabled, selected, hidden}`
 * @returns {Object} Normalized option
 */
function normalizeOption(entry) {
    const isObject = entry !== null && typeof entry === 'object';
    const raw = isObject ? entry.value : entry;
    const value = raw == null ? '' : String(raw);
    const text = isObject && entry.text != null ?
        String(entry.text) : value;
    return {
        value,
        text,
        disabled: Boolean(isObject && entry.disabled),
        selected: Boolean(isObject && entry.selected),
        hidden: Boolean(isObject && entry.hidden)
    };
}

/**
 * Drop-down filter with a native select in an open shadow root.
 */
export class TfDropdownElement extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this.shadowRoot.appendChild(TEMPLATE.content.cloneNode(true));
        this._select = this.shadowRoot.querySelector('[part="select"]');
        this._select.addEventListener('change', () => {
            this.dispatchEvent(new CustomEvent('selection-change', {
                detail: {
                    values: this.getSelectedValues(),
                    value: this._select.value
                },
                bubbles: true,
                composed: true
            }));
        });
    }

    /**
     * Host attributes rendered into the select.
     * @return {Array<String>}
     */
    static get observedAttributes() {
        return ['accessible-label', 'multiple', 'disabled',
            'tooltip', 'col']; // 'col' reserved for #929 column mapping
    }

    /**
     * Render the host attributes into the select.
     */
    connectedCallback() {
        this._update();
    }

    /**
     * Render the changed host attributes into the select.
     */
    attributeChangedCallback() {
        this._update();
    }

    /**
     * The select's value.
     * @type {String}
     */
    get value() {
        return this._select.value;
    }

    /**
     * Set the select's value.
     * @param {String} value Value to select
     */
    set value(value) {
        this._select.value = value;
    }

    /**
     * Whether the select allows multiple selections.
     * @type {Boolean}
     */
    get multiple() {
        return this._select.multiple;
    }

    /**
     * Set whether the select allows multiple selections.
     * @param {Boolean} multiple Multiple selections flag
     */
    set multiple(multiple) {
        if (multiple) {
            this.setAttribute('multiple', '');
        } else {
            this.removeAttribute('multiple');
        }
    }

    /**
     * Whether the select is disabled.
     * @type {Boolean}
     */
    get disabled() {
        return this.hasAttribute('disabled');
    }

    /**
     * Set whether the select is disabled.
     * @param {Boolean} disabled Disabled flag
     */
    set disabled(disabled) {
        if (disabled) {
            this.setAttribute('disabled', '');
        } else {
            this.removeAttribute('disabled');
        }
    }

    /**
     * The select's options.
     * @type {HTMLCollection}
     */
    get options() {
        return this._select.options;
    }

    /**
     * The select's selected options.
     * @type {HTMLCollection}
     */
    get selectedOptions() {
        return this._select.selectedOptions;
    }

    /**
     * Focus the select.
     * @param {Object} [options] Focus options
     */
    focus(options) {
        this._select.focus(options);
    }

    /**
     * Set the select's accessible name, rendered as `aria-label`.
     * @param {*} label Accessible name
     */
    setLabel(label) {
        this.setAttribute('accessible-label',
            label == null ? '' : String(label));
    }

    /**
     * Replace the option list. Entries are primitives or objects with
     * `value`, `text`, `disabled`, `selected` and `hidden`. The previous
     * selection is cleared.
     * @param {Array<*>} options Option entries
     */
    setOptions(options) {
        const entries = (Array.isArray(options) ? options : [])
            .map(normalizeOption);
        this._select.textContent = '';
        entries.forEach((entry) => {
            const option = document.createElement('option');
            option.value = entry.value;
            option.textContent = entry.text;
            option.disabled = entry.disabled;
            option.selected = entry.selected;
            option.hidden = entry.hidden;
            option.setAttribute('part', 'option');
            this._select.appendChild(option);
        });
    }

    /**
     * Select the options whose value matches an entry in `values`, and
     * clear the selection of the rest.
     * @param {Array<*>} values Selected values
     */
    setSelectedValues(values) {
        const selected = new Set(
            (Array.isArray(values) ? values : []).map((v) => String(v)));
        const options = this._select.options;
        for (let i = 0; i < options.length; i++) {
            options[i].selected = selected.has(options[i].value);
        }
    }

    /**
     * Get the values of the selected options, in option order.
     * @returns {Array<String>} Selected values
     */
    getSelectedValues() {
        const values = [];
        const options = this._select.selectedOptions;
        for (let i = 0; i < options.length; i++) {
            values.push(options[i].value);
        }
        return values;
    }

    /**
     * Render the select attributes.
     */
    _update() {
        if (!this._select) {
            return;
        }

        const label = this.getAttribute('accessible-label');
        if (label) {
            this._select.setAttribute('aria-label', label);
        } else {
            this._select.removeAttribute('aria-label');
        }

        this._select.multiple = this.hasAttribute('multiple');
        this._select.disabled = this.hasAttribute('disabled');
        this._select.title = this.getAttribute('tooltip') || '';
    }
}

// Register once: loading this module twice (or on a page that already
// defined the element) must not throw.
if (typeof customElements !== 'undefined' &&
    !customElements.get('tf-dropdown')) {
    customElements.define('tf-dropdown', TfDropdownElement);
}
