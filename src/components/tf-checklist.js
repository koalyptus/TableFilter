/**
 * `<tf-checklist>` custom element: multi-select checklist filter.
 *
 * An open shadow root exposing a scrollable multi-select listbox
 * (`part="listbox"`) with option rows, matching the legacy
 * `.div_checklist` box. The list is always visible: the element has no
 * trigger, popover or header.
 *
 * Attributes:
 * - `accessible-listbox-label` — `aria-label` on the listbox.
 * - `activate-text` — text shown inside the empty box before the options
 *   are built (load-on-demand). Hidden once options render.
 * - `disabled` — blocks option interaction.
 * - `col` — reserved for #929 column mapping.
 *
 * Options are supplied through `setOptions()`. Each entry is either a
 * primitive value or an object with `value`, `text`, `disabled` and
 * `selected`; `text` defaults to the value and `setOptions()` clears the
 * previous selection. Every entry renders as a `role="option"` element
 * (`part="option"`) with `aria-selected`, `aria-disabled` for disabled
 * entries, and a decorative checkbox (`part="option-checkbox"`,
 * `aria-hidden`, non-interactive) followed by its text (`part="option-text"`),
 * rendered as `textContent` (markup shown literally, XSS-safe). The checkbox
 * is a styling hook; selection state is exposed through `aria-selected`
 * and the `option` part tokens (`option-selected` / `option-disabled`).
 *
 * `setSelectedValues()` selects the options matching the given values
 * and `getSelectedValues()` returns the selected values in option order.
 * Clicking an enabled option toggles it. Option text is rendered as
 * `textContent` (markup shown literally, matching legacy behavior).
 *
 * Events:
 * - `selection-change` — dispatched when a click or key press toggles an
 *   option, with `detail: {values}`, the selected values in option order.
 *   Bubbles and crosses the shadow boundary. `setOptions()` and
 *   `setSelectedValues()` do not dispatch it.
 *
 * `setListboxLabel()` reflects the matching attribute. Styling is left to
 * the theme via `--tf-*` custom properties and `::part()`. The shipped
 * stylesheet reproduces the legacy `.div_checklist` scroll box and
 * `li.flt_checklist_item` options on the `listbox`, `option`,
 * `option-checkbox` and `option-text` parts
 * (static/style/filter-checklist.styl, #1082). No CSS class or
 * presentational style is shipped in the element.
 *
 * Importing this module registers the element. It is not part of the
 * legacy webpack bundle; consumers load it as a module.
 */

const LISTBOX_ID = 'listbox';

const OPTION_SELECTOR = '[part~="option"]';

// Cloned into every instance's shadow root. Structure and `part` hooks
// only; no class or presentational style is baked in.
const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
    <div part="placeholder" hidden></div>
    <div part="listbox" id="${LISTBOX_ID}" role="listbox"
        aria-multiselectable="true" tabindex="0" hidden></div>
`;

/**
 * Normalize an option entry into `{value, text, disabled, selected}`.
 * @param {*} entry Primitive value or `{value, text, disabled, selected}`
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
        selected: Boolean(isObject && entry.selected)
    };
}

/**
 * Multi-select checklist filter with an always-visible listbox.
 */
export class TfChecklistElement extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this.shadowRoot.appendChild(TEMPLATE.content.cloneNode(true));
        this._listbox = this.shadowRoot.querySelector('[part="listbox"]');
        this._placeholder =
            this.shadowRoot.querySelector('[part="placeholder"]');
        // Option entries supplied through setOptions(), in render order.
        this._options = [];
        // Rendered option elements, aligned with _options by index.
        this._optionEls = [];
        this._searchString = '';
        this._listbox.addEventListener('click', (evt) =>
            this._onOptionClick(evt));
        this._listbox.addEventListener('keydown', (evt) =>
            this._onListboxKeydown(evt));
        this._listbox.addEventListener('focusin', () => {
            this._updateActiveDescendant();
        });
        this._listbox.addEventListener('focusout', () => {
            this._listbox.removeAttribute('aria-activedescendant');
        });
    }

    /**
     * Host attributes rendered into the listbox.
     * @return {Array<String>}
     */
    static get observedAttributes() {
        return ['accessible-listbox-label', 'activate-text',
            'disabled', 'col']; // 'col' reserved for #929 column mapping
    }

    /**
     * Render the host attributes into the listbox.
     */
    connectedCallback() {
        this._update();
    }

    /**
     * Render the changed host attributes into the listbox.
     */
    attributeChangedCallback() {
        this._update();
    }

    /**
     * Set the listbox's accessible name, rendered as `aria-label`.
     * @param {*} label Accessible name
     */
    setListboxLabel(label) {
        this.setAttribute('accessible-listbox-label',
            label == null ? '' : String(label));
    }

    /**
     * Replace the option list. Entries are primitives or objects with
     * `value`, `text`, `disabled` and `selected`. The previous selection
     * is cleared.
     * @param {Array<*>} options Option entries
     */
    setOptions(options) {
        this._options = (Array.isArray(options) ? options : [])
            .map(normalizeOption);
        this._renderOptions();
    }

    /**
     * Select the options whose value matches an entry in `values`, and
     * clear the selection of the rest.
     * @param {Array<*>} values Selected values
     */
    setSelectedValues(values) {
        const selected = new Set(
            (Array.isArray(values) ? values : []).map((v) => String(v)));
        this._options.forEach((option, index) => {
            this._applySelection(option, index, selected.has(option.value));
        });
    }

    /**
     * Get the values of the selected options, in option order.
     * @returns {Array<String>} Selected values
     */
    getSelectedValues() {
        return this._options
            .filter((option) => option.selected)
            .map((option) => option.value);
    }

    /**
     * Toggle an option on click.
     * @param {Event} evt Click event from inside the listbox
     */
    _onOptionClick(evt) {
        if (this.hasAttribute('disabled')) {
            return;
        }
        const target = evt.target instanceof Element ? evt.target : null;
        const el = target ? target.closest(OPTION_SELECTOR) : null;
        if (!el) {
            return;
        }

        const index = Number(el.getAttribute('data-index'));
        const option = this._options[index];
        if (!option || option.disabled) {
            return;
        }

        this._applySelection(option, index, !option.selected);
        this._dispatchSelection();
    }

    /**
     * Render every option entry into the listbox.
     */
    _renderOptions() {
        this._optionEls.forEach((el) => el.remove());
        this._optionEls = this._options.map((option, index) => {
            const el = this._createOption(option, index);
            this._listbox.appendChild(el);
            return el;
        });
        this._updatePlaceholder();
    }

    /**
     * Build an option element for an entry and apply its selection state.
     * Delegates selection-state updates to `_applySelection()` so the two
     * paths cannot drift.
     * @param {Object} option Normalized option
     * @param {Number} index Position in the option list
     * @returns {Element} Option element
     */
    _createOption(option, index) {
        const el = document.createElement('div');
        el.setAttribute('role', 'option');
        el.setAttribute('tabindex', '-1');
        el.setAttribute('data-index', String(index));
        el.id = `option-${index}`;
        const checkbox = document.createElement('span');
        checkbox.setAttribute('part', 'option-checkbox');
        checkbox.setAttribute('aria-hidden', 'true');

        const text = document.createElement('span');
        text.setAttribute('part', 'option-text');
        text.textContent = option.text;

        el.appendChild(checkbox);
        el.appendChild(text);

        // Build part tokens directly so creation and updates share one logic.
        const partNames = ['option'];
        if (option.selected) {
            partNames.push('option-selected');
        }
        if (option.disabled) {
            partNames.push('option-disabled');
        }
        el.setAttribute('part', partNames.join(' '));
        el.setAttribute('aria-selected', option.selected ? 'true' : 'false');
        if (option.disabled) {
            el.setAttribute('aria-disabled', 'true');
        }

        return el;
    }

    /**
     * Set an option's selection state on the entry and its element.
     * @param {Object} option Normalized option
     * @param {Number} index Position in the option list
     * @param {Boolean} selected Whether the option is selected
     */
    _applySelection(option, index, selected) {
        option.selected = selected;
        const el = this._optionEls[index];
        if (!el) {
            return;
        }
        el.setAttribute('aria-selected', selected ? 'true' : 'false');
        const partNames = ['option'];
        if (selected) {
            partNames.push('option-selected');
        }
        if (option.disabled) {
            partNames.push('option-disabled');
        }
        el.setAttribute('part', partNames.join(' '));
    }

    /**
     * Dispatch the selection-change event with the current values.
     */
    _dispatchSelection() {
        this.dispatchEvent(new CustomEvent('selection-change', {
            detail: { values: this.getSelectedValues() },
            bubbles: true,
            composed: true
        }));
    }

    /**
     * Keyboard navigation inside the listbox.
     * @param {KeyboardEvent} evt Keydown event
     */
    _onListboxKeydown(evt) {
        if (this.hasAttribute('disabled')) {
            return;
        }
        const options = this._optionEls.filter(
            el => el.getAttribute('aria-disabled') !== 'true');
        const focused = this.shadowRoot.activeElement;
        const index = options.indexOf(focused);
        const k = evt.key;
        switch (k) {
            case 'ArrowDown': {
                evt.preventDefault();
                const next = index === -1 ?
                    options[0] : (options[index + 1] || options[0]);
                if (next) {
                    next.focus();
                }
                break;
            }
            case 'ArrowUp': {
                evt.preventDefault();
                const prev = index === -1 ?
                    options[options.length - 1] :
                    (options[index - 1] ||
                        options[options.length - 1]);
                if (prev) {
                    prev.focus();
                }
                break;
            }
            case 'Home': {
                evt.preventDefault();
                if (options[0]) {
                    options[0].focus();
                }
                break;
            }
            case 'End': {
                evt.preventDefault();
                if (options[options.length - 1]) {
                    options[options.length - 1].focus();
                }
                break;
            }
            case ' ':
            case 'Enter': {
                evt.preventDefault();
                const target = evt.target instanceof Element ?
                    evt.target.closest(OPTION_SELECTOR) : null;
                if (target) {
                    const idx = Number(
                        target.getAttribute('data-index'));
                    const option = this._options[idx];
                    if (option && !option.disabled) {
                        this._applySelection(
                            option, idx, !option.selected);
                        this._dispatchSelection();
                    }
                }
                break;
            }
            default: {
                if (evt.key.length === 1 && !evt.ctrlKey &&
                    !evt.metaKey && !evt.altKey) {
                    evt.preventDefault();
                    this._searchString += evt.key.toLowerCase();
                    clearTimeout(this._searchTimeout);
                    this._searchTimeout = setTimeout(
                        () => {
                            this._searchString = '';
                        }, 500);
                    const focusedEl = this.shadowRoot.activeElement;
                    const enabledEls = this._optionEls.filter(
                        el => el.getAttribute('aria-disabled') !== 'true');
                    const startIndex = focusedEl &&
                        enabledEls.indexOf(focusedEl) >= 0 ?
                        enabledEls.indexOf(focusedEl) + 1 : 0;
                    const match = enabledEls.slice(
                        startIndex).find(el => {
                        if (!el.hasAttribute('data-index')) {
                            return false;
                        }
                        const opt = this._options[
                            Number(el.getAttribute('data-index'))] || {};
                        const text = opt.text || '';
                        return text.toLowerCase().startsWith(
                            this._searchString);
                    }) || enabledEls.find(el => {
                        if (!el.hasAttribute('data-index')) {
                            return false;
                        }
                        const opt = this._options[
                            Number(el.getAttribute('data-index'))] || {};
                        const text = opt.text || '';
                        return text.toLowerCase().startsWith(
                            this._searchString);
                    });
                    if (match) {
                        match.focus();
                    }
                }
                break;
            }
        }
    }

    /**
     * Keep `aria-activedescendant` on the focused option.
     */
    _updateActiveDescendant() {
        const focused = this.shadowRoot.activeElement;
        if (focused && this._optionEls.includes(focused)) {
            this._listbox.setAttribute('aria-activedescendant', focused.id);
        } else {
            this._listbox.removeAttribute('aria-activedescendant');
        }
    }

    /**
     * Render the listbox attributes and placeholder state.
     */
    _update() {
        if (!this._listbox) {
            return;
        }

        this._setAriaLabel(this._listbox, 'accessible-listbox-label');
        this._updatePlaceholder();

        if (this.hasAttribute('disabled')) {
            this._listbox.setAttribute('aria-disabled', 'true');
        } else {
            this._listbox.removeAttribute('aria-disabled');
        }
    }

    /**
     * Show the activation text while the list is empty and hide the
     * empty listbox.
     */
    _updatePlaceholder() {
        if (!this._listbox || !this._placeholder) {
            return;
        }
        const text = this.getAttribute('activate-text') || '';
        const empty = this._options.length === 0;
        this._placeholder.textContent = text;
        this._placeholder.hidden = !text || !empty;
        this._listbox.hidden = empty;
    }

    /**
     * Render an attribute as `aria-label` on a shadow element, or remove
     * it when the attribute is absent or empty.
     * @param {Element} el Shadow element to name
     * @param {String} attr Attribute holding the accessible name
     */
    _setAriaLabel(el, attr) {
        const label = this.getAttribute(attr);
        if (label) {
            el.setAttribute('aria-label', label);
        } else {
            el.removeAttribute('aria-label');
        }
    }
}

// Register once: loading this module twice (or on a page that already
// defined the element) must not throw.
if (typeof customElements !== 'undefined' &&
    !customElements.get('tf-checklist')) {
    customElements.define('tf-checklist', TfChecklistElement);
}
