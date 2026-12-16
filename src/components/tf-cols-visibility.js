/**
 * `<tf-cols-visibility>`: accessible columns visibility popover with an
 * open shadow root. The `trigger` slot holds consumer markup; the element
 * renders its own button when the slot is empty. The popover is a
 * non-modal `role="dialog"` carrying a checkbox list of columns and a
 * close control.
 *
 * Attributes: `trigger-text`, `accessible-label`, `tooltip`,
 * `accessible-popover-label`, `text` (intro text above the list),
 * `close-text`, `enable-tick-all`, `tick-all-text`, `open`, `disabled`.
 * Methods: `setText()`, `setLabel()`, `setPopoverLabel()`,
 * `setIntroText()`, `setCloseText()`, `setTickAllText()`, `setOpen()`,
 * `setOptions()`, `setCheckedValues()`, `setColumnChecked()`,
 * `getCheckedValues()`. State changes emit composed `open-change` with
 * `detail: {open}`, preceded by `before-open-change` with the same detail
 * while the popover is still in its previous visibility state. Toggling a
 * checkbox emits composed
 * `selection-change` with `detail: {values, value, checked, tickAll}`;
 * the native `change` event is not composed.
 *
 * Options are supplied through `setOptions()`. Each entry is a primitive
 * value or an object with `value`, `text`, `checked` and `disabled`.
 * Opening focuses the first checkbox. `Escape` and outside pointer
 * presses close the popover; focus returns to the trigger. Popover state
 * is mirrored onto a slotted trigger. Styling uses `::part()` hooks:
 * `trigger-slot`, `trigger`, `trigger-text`, `popover`, `arrow-outer`,
 * `arrow-inner`, `intro`, `list`, `item`, `item-checked`, `item-label`,
 * `checkbox`, `item-text`, `close-wrap`, `close`, `close-text`. Option
 * text renders as `textContent` (markup shown literally, XSS-safe).
 * Importing this module registers the element. It is not part of the
 * legacy webpack bundle; consumers load it as a module.
 */

import {FOCUSABLE} from './focusable.js';
import {normalizeOption} from './options.js';

const TRIGGER_ID = 'trigger';
const POPUP_ID = 'popover';

// Cloned into every instance's shadow root. Structure and `part` hooks
// only: no class or presentational style is baked in.
const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
    <slot name="trigger" part="trigger-slot"></slot>
    <button type="button" part="trigger" id="${TRIGGER_ID}"
        aria-haspopup="dialog" aria-expanded="false"
        aria-controls="${POPUP_ID}">
        <span part="trigger-text"></span>
    </button>
    <div part="popover" id="${POPUP_ID}" role="dialog"
        aria-labelledby="${TRIGGER_ID}" tabindex="-1" hidden>
        <span part="arrow-outer" aria-hidden="true"></span>
        <span part="arrow-inner" aria-hidden="true"></span>
        <p part="intro" hidden></p>
        <ul part="list">
            <li part="item" data-tick-all="true" hidden>
                <label part="item-label">
                    <input part="checkbox" type="checkbox"
                        data-tick-all="true">
                    <span part="item-text"></span>
                </label>
            </li>
        </ul>
        <p part="close-wrap">
            <button type="button" part="close">
                <span part="close-text"></span>
            </button>
        </p>
    </div>
`;

/**
 * Columns visibility popover with a trigger and a checkbox list.
 */
export class TfColsVisibilityElement extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this.shadowRoot.appendChild(TEMPLATE.content.cloneNode(true));
        this._triggerSlot =
            this.shadowRoot.querySelector('slot[name="trigger"]');
        this._trigger = this.shadowRoot.querySelector('[part="trigger"]');
        this._triggerText =
            this.shadowRoot.querySelector('[part="trigger-text"]');
        this._popup = this.shadowRoot.querySelector('[part="popover"]');
        this._intro = this.shadowRoot.querySelector('[part="intro"]');
        this._list = this.shadowRoot.querySelector('[part="list"]');
        this._tickAllItem = this._list.querySelector('[data-tick-all="true"]');
        this._tickAllBox = this._tickAllItem.querySelector('input');
        this._tickAllText =
            this._tickAllItem.querySelector('[part="item-text"]');
        this._close = this.shadowRoot.querySelector('[part="close"]');
        this._closeText =
            this.shadowRoot.querySelector('[part="close-text"]');
        // Option entries supplied through setOptions(), in render order.
        this._options = [];
        // Rendered item elements, aligned with _options by index.
        this._optionEls = [];
        this._reportedOpen = false;
        // Assigned trigger attributes before this element applied popover
        // state, keyed by element.
        this._triggerState = new Map();
        this._onOutsidePointerDown = (event) => {
            this._handleOutsidePointerDown(event);
        };

        this._trigger.addEventListener('click', () => this._toggle());
        this._triggerSlot.addEventListener('click', () => this._toggle());
        this._triggerSlot.addEventListener(
            'slotchange', () => this._syncLayout());
        this._close.addEventListener('click', () => this._closePopover());
        this._list.addEventListener('change', (event) =>
            this._onCheckChange(event));
        this.addEventListener('keydown', (event) => this._onKeydown(event));
    }

    /**
     * Host attributes rendered into the trigger and popover.
     * @return {Array<String>}
     */
    static get observedAttributes() {
        return ['trigger-text', 'accessible-label',
            'accessible-popover-label', 'tooltip', 'text', 'close-text',
            'enable-tick-all', 'tick-all-text', 'open', 'disabled'];
    }

    /**
     * Render the host attributes, reset the reported open state, and
     * listen for outside pointer presses.
     */
    connectedCallback() {
        this._update();
        this._reportedOpen = this.hasAttribute('open');
        this._applyOpen(false);
        this.ownerDocument.addEventListener(
            'pointerdown', this._onOutsidePointerDown, true);
    }

    /**
     * Stop listening for outside pointer presses.
     */
    disconnectedCallback() {
        this.ownerDocument.removeEventListener(
            'pointerdown', this._onOutsidePointerDown, true);
        this._restoreSlottedTriggers();
    }

    /**
     * Render the changed host attributes and apply the open state when
     * `open` changes.
     */
    attributeChangedCallback(name) {
        this._update();
        if (name === 'open') {
            this._applyOpen(true);
        }
    }

    /**
     * Set the trigger's visible text.
     * @param {*} text Trigger text
     */
    setText(text) {
        this.setAttribute('trigger-text', text == null ? '' : String(text));
    }

    /**
     * Set the trigger's accessible name, rendered as `aria-label`.
     * @param {*} label Accessible name
     */
    setLabel(label) {
        this.setAttribute('accessible-label',
            label == null ? '' : String(label));
    }

    /**
     * Set the popover's accessible name.
     * @param {*} label Accessible name
     */
    setPopoverLabel(label) {
        this.setAttribute('accessible-popover-label',
            label == null ? '' : String(label));
    }

    /**
     * Set the intro text rendered above the list.
     * @param {*} text Intro text
     */
    setIntroText(text) {
        this.setAttribute('text', text == null ? '' : String(text));
    }

    /**
     * Set the close control's text.
     * @param {*} text Close text
     */
    setCloseText(text) {
        this.setAttribute('close-text', text == null ? '' : String(text));
    }

    /**
     * Set the tick-all option's text.
     * @param {*} text Tick-all text
     */
    setTickAllText(text) {
        this.setAttribute('tick-all-text',
            text == null ? '' : String(text));
    }

    /**
     * Open or close the popover. Opening moves focus into the popover;
     * closing restores focus to the trigger when focus is inside it.
     * A disabled element does not open.
     * @param {Boolean} open Whether the popover is open
     */
    setOpen(open) {
        if (open && this.hasAttribute('disabled')) {
            return;
        }
        if (open) {
            this.setAttribute('open', '');
        } else {
            this.removeAttribute('open');
        }
    }

    /**
     * Replace the column list. Entries are primitives or objects with
     * `value`, `text`, `checked` and `disabled`. The previous checked
     * state is cleared.
     * @param {Array<*>} options Option entries
     */
    setOptions(options) {
        this._options = (Array.isArray(options) ? options : [])
            .map((entry) => this._normalizeOption(entry));
        this._optionEls.forEach((el) => el.remove());
        this._optionEls = this._options.map((option) => {
            const el = this._createItem(option);
            this._list.appendChild(el);
            return el;
        });
        this._syncTickAll();
    }

    /**
     * Check the columns whose value matches an entry in `values`, and
     * clear the checked state of the rest.
     * @param {Array<*>} values Checked values
     */
    setCheckedValues(values) {
        const checked = new Set(
            (Array.isArray(values) ? values : []).map((v) => String(v)));
        this._options.forEach((option, index) => {
            option.checked = checked.has(option.value);
            this._applyItemState(index);
        });
        this._syncTickAll();
    }

    /**
     * Set one column's checked state by value.
     * @param {*} value Column value
     * @param {Boolean} checked Whether the column is checked
     */
    setColumnChecked(value, checked) {
        const index = this._options.findIndex(
            (option) => option.value === String(value));
        if (index === -1) {
            return;
        }
        this._options[index].checked = Boolean(checked);
        this._applyItemState(index);
        this._syncTickAll();
    }

    /**
     * Get the checked column values, in option order.
     * @returns {Array<String>} Checked values
     */
    getCheckedValues() {
        return this._options
            .filter((option) => option.checked)
            .map((option) => option.value);
    }

    /**
     * Normalize an option entry into `{value, text, checked, disabled}`.
     * @param {*} entry Primitive value or option object
     * @returns {Object} Normalized option
     */
    _normalizeOption(entry) {
        const option = normalizeOption(entry);
        return {
            value: option.value,
            text: option.text,
            checked: option.selected,
            disabled: option.disabled
        };
    }

    /**
     * Build an item element for an entry and apply its checked state.
     * @param {Object} option Normalized option
     * @returns {Element} Item element
     */
    _createItem(option) {
        const el = document.createElement('li');
        const label = document.createElement('label');
        label.setAttribute('part', 'item-label');
        const box = document.createElement('input');
        box.setAttribute('part', 'checkbox');
        box.type = 'checkbox';
        box.value = option.value;
        box.checked = option.checked;
        box.disabled = option.disabled || this.hasAttribute('disabled');
        const text = document.createElement('span');
        text.setAttribute('part', 'item-text');
        text.textContent = option.text;
        label.appendChild(box);
        label.appendChild(text);
        el.appendChild(label);
        this._applyItemParts(el, option);
        return el;
    }

    /**
     * Apply the item part tokens for an option's checked state.
     * @param {Element} el Item element
     * @param {Object} option Normalized option
     */
    _applyItemParts(el, option) {
        el.setAttribute('part', option.checked ? 'item item-checked' : 'item');
    }

    /**
     * Sync an option's element with its entry.
     * @param {Number} index Position in the option list
     */
    _applyItemState(index) {
        const option = this._options[index];
        const el = this._optionEls[index];
        if (!option || !el) {
            return;
        }
        el.querySelector('input').checked = option.checked;
        this._applyItemParts(el, option);
    }

    /**
     * Keep the tick-all checkbox in sync with the column checkboxes.
     */
    _syncTickAll() {
        const enabled = this._options.filter((option) => !option.disabled);
        const all = enabled.length > 0 &&
            enabled.every((option) => option.checked);
        this._tickAllBox.checked = all;
        this._applyItemParts(this._tickAllItem, { checked: all });
    }

    /**
     * Handle a checkbox toggle inside the list.
     * @param {Event} event Change event
     */
    _onCheckChange(event) {
        if (this.hasAttribute('disabled')) {
            return;
        }
        const box = event.target;
        if (!(box instanceof HTMLInputElement)) {
            return;
        }
        if (box.hasAttribute('data-tick-all')) {
            const enabled = this._options.filter(
                (option) => !option.disabled);
            const checked = !(enabled.length > 0 &&
                enabled.every((option) => option.checked));
            this._options.forEach((option, index) => {
                if (option.disabled) {
                    return;
                }
                option.checked = checked;
                this._applyItemState(index);
            });
            this._syncTickAll();
            this.dispatchEvent(new CustomEvent('selection-change', {
                detail: {
                    values: this.getCheckedValues(),
                    value: null,
                    checked,
                    tickAll: true
                },
                bubbles: true,
                composed: true
            }));
            return;
        }
        const index = this._optionEls.findIndex(
            (el) => el && el.querySelector('input') === box);
        if (index === -1 || this._options[index].disabled) {
            return;
        }
        this._options[index].checked = box.checked;
        this._applyItemParts(this._optionEls[index], this._options[index]);
        this._syncTickAll();
        this.dispatchEvent(new CustomEvent('selection-change', {
            detail: {
                values: this.getCheckedValues(),
                value: box.value,
                checked: box.checked,
                tickAll: false
            },
            bubbles: true,
            composed: true
        }));
    }

    /**
     * Apply the open attribute to the popover, report the state and move
     * focus into or out of the popover. `before-open-change` fires before
     * the popover visibility changes and `open-change` after it.
     * @param {Boolean} moveFocus Whether opening moves focus in
     */
    _applyOpen(moveFocus) {
        if (!this.isConnected) {
            return;
        }
        const open = this.hasAttribute('open');
        const hadFocus = !open && this._containsFocus();
        const changed = open !== this._reportedOpen;
        if (changed) {
            this._dispatchOpenEvent('before-open-change', open);
        }
        this._popup.hidden = !open;
        this._syncExpanded();
        if (changed) {
            this._reportedOpen = open;
            this._dispatchOpenEvent('open-change', open);
        }
        if (open && moveFocus && this.hasAttribute('open')) {
            this._focusContent();
        } else if (hadFocus) {
            this._focusTrigger();
        }
    }

    /**
     * Render attributes into the shadow parts.
     */
    _update() {
        const label = this.getAttribute('accessible-label') || '';
        if (label) {
            this._trigger.setAttribute('aria-label', label);
        } else {
            this._trigger.removeAttribute('aria-label');
        }
        const tooltip = this.getAttribute('tooltip') || '';
        if (tooltip) {
            this._trigger.setAttribute('title', tooltip);
        } else {
            this._trigger.removeAttribute('title');
        }
        this._triggerText.textContent =
            this.getAttribute('trigger-text') || '';
        const intro = this.getAttribute('text') || '';
        this._intro.textContent = intro;
        this._intro.hidden = !intro;
        this._closeText.textContent = this.getAttribute('close-text') || '';
        this._tickAllText.textContent =
            this.getAttribute('tick-all-text') || '';
        this._tickAllItem.hidden = !this.hasAttribute('enable-tick-all');

        const disabled = this.hasAttribute('disabled');
        this._trigger.disabled = disabled;
        this._close.disabled = disabled;
        this._tickAllBox.disabled = disabled;
        this._options.forEach((option, index) => {
            const box = this._optionEls[index] &&
                this._optionEls[index].querySelector('input');
            if (box) {
                box.disabled = disabled || option.disabled;
            }
        });

        this._syncLayout();
    }

    /**
     * Name the popover from its own attribute, from an assigned trigger
     * control, or from the element button.
     * @param {Array<Element>} assigned Assigned trigger elements
     */
    _setPopoverName(assigned) {
        const label = this.getAttribute('accessible-popover-label') || '';
        const triggerName = label || this._assignedTriggerName(assigned);
        if (triggerName) {
            this._popup.setAttribute('aria-label', triggerName);
            this._popup.removeAttribute('aria-labelledby');
        } else {
            this._popup.removeAttribute('aria-label');
            this._popup.setAttribute('aria-labelledby', TRIGGER_ID);
        }
    }

    /**
     * Read the accessible name of the first assigned trigger control.
     * @param {Array<Element>} assigned Assigned trigger elements
     * @returns {String} Trigger name, or an empty string
     */
    _assignedTriggerName(assigned) {
        for (const el of assigned) {
            const control = this._resolveTriggerControl(el);
            const label = (control.getAttribute('aria-label') || '').trim();
            if (label) {
                return label;
            }
            const text = (control.textContent || '').trim();
            if (text) {
                return text;
            }
            const image = control.matches('img[alt]') ? control :
                control.querySelector('img[alt]');
            const alt = image ? image.getAttribute('alt').trim() : '';
            if (alt) {
                return alt;
            }
        }
        return '';
    }

    /**
     * Resolve the control inside an assigned trigger element.
     * @param {Element} el Assigned trigger element
     * @returns {Element} Focusable control, or the element itself
     */
    _resolveTriggerControl(el) {
        return el.matches(FOCUSABLE) ? el : el.querySelector(FOCUSABLE) || el;
    }

    /**
     * Show the element button only when the trigger slot has no assigned
     * nodes, mirror the mirrored-trigger marker onto the host, and apply
     * popover state to assigned triggers.
     */
    _syncLayout() {
        const assignedNodes = this._triggerSlot
            .assignedNodes({ flatten: true });
        const assigned = assignedNodes
            .filter((node) => node.nodeType === Node.ELEMENT_NODE);
        const slotted = assignedNodes.length > 0;
        this._trigger.hidden = slotted;
        if (slotted) {
            this.setAttribute('has-trigger', '');
        } else {
            this.removeAttribute('has-trigger');
        }
        this._syncSlottedTrigger(assigned);
        this._setPopoverName(assigned);
        this._syncExpanded();
    }

    /**
     * Apply `aria-haspopup` to assigned trigger controls and restore
     * their previous value when the slot no longer carries them.
     * @param {Array<Element>} assigned Assigned trigger elements
     */
    _syncSlottedTrigger(assigned) {
        const current = new Set(assigned.map(
            (el) => this._resolveTriggerControl(el)));
        this._triggerState.forEach((previous, el) => {
            if (current.has(el)) {
                return;
            }
            this._restoreAttribute(el, 'aria-haspopup', previous.hasPopup);
            this._restoreAttribute(el, 'aria-expanded', previous.expanded);
            this._triggerState.delete(el);
        });
        assigned.forEach((el) => {
            const control = this._resolveTriggerControl(el);
            if (!this._triggerState.has(control)) {
                this._triggerState.set(control, {
                    hasPopup: control.getAttribute('aria-haspopup'),
                    expanded: control.getAttribute('aria-expanded')
                });
            }
            control.setAttribute('aria-haspopup', 'dialog');
        });
    }

    /**
     * Restore the saved popover state attributes on every trigger control
     * and forget them.
     */
    _restoreSlottedTriggers() {
        this._triggerState.forEach((previous, el) => {
            this._restoreAttribute(el, 'aria-haspopup', previous.hasPopup);
            this._restoreAttribute(el, 'aria-expanded', previous.expanded);
        });
        this._triggerState.clear();
    }

    /**
     * Restore an attribute to its previous value, or remove it.
     * @param {Element} el Element to update
     * @param {String} name Attribute name
     * @param {String|null} value Previous value
     */
    _restoreAttribute(el, name, value) {
        if (value === null) {
            el.removeAttribute(name);
        } else {
            el.setAttribute(name, value);
        }
    }

    /**
     * Keep `aria-expanded` in sync with the open attribute on the element
     * button and on assigned trigger controls.
     */
    _syncExpanded() {
        const expanded = String(this.hasAttribute('open'));
        this._trigger.setAttribute('aria-expanded', expanded);
        this._triggerState.forEach((previous, el) => {
            el.setAttribute('aria-expanded', expanded);
        });
    }

    /**
     * Toggle the popover from either trigger control.
     */
    _toggle() {
        if (this.hasAttribute('disabled')) {
            return;
        }
        if (this.hasAttribute('open')) {
            this._closePopover();
        } else {
            this.setOpen(true);
        }
    }

    /**
     * Close the popover.
     */
    _closePopover() {
        this.removeAttribute('open');
    }

    /**
     * Close on `Escape` and return focus to the trigger.
     * @param {KeyboardEvent} event Keydown event
     */
    _onKeydown(event) {
        if (event.key !== 'Escape' || !this.hasAttribute('open')) {
            return;
        }
        event.preventDefault();
        this._closePopover();
    }

    /**
     * Close when a pointer press lands outside the host and its slots.
     * @param {PointerEvent} event Pointerdown event
     */
    _handleOutsidePointerDown(event) {
        if (!this.hasAttribute('open')) {
            return;
        }
        if (event.composedPath().indexOf(this) !== -1) {
            return;
        }
        this._closePopover();
    }

    /**
     * Whether focus is inside the element or its shadow content.
     * @returns {Boolean} True when focus is inside the element
     */
    _containsFocus() {
        const root = this.getRootNode();
        const active = (root && root.activeElement) ||
            this.ownerDocument.activeElement;
        if (active && this.contains(active)) {
            return true;
        }
        return this.shadowRoot.activeElement === this._popup;
    }

    /**
     * Focus the first enabled checkbox in the list, or the popover.
     */
    _focusContent() {
        const boxes = this._list.querySelectorAll(
            'input[type="checkbox"]:not([disabled])');
        for (const box of boxes) {
            if (!box.closest('li').hidden) {
                box.focus();
                if (this._containsFocus()) {
                    return;
                }
            }
        }
        this._popup.focus();
    }

    /**
     * Return focus to the slotted trigger control, the element button, or
     * the host when slotted markup hides the button.
     */
    _focusTrigger() {
        const assigned = this._triggerSlot
            .assignedNodes({ flatten: true })
            .filter((node) => node.nodeType === Node.ELEMENT_NODE);
        const slotted = assigned
            .map((el) => el.matches(FOCUSABLE) ? el
                : el.querySelector(FOCUSABLE))
            .find(Boolean);
        if (slotted) {
            slotted.focus();
            return;
        }
        if (!this._trigger.hidden) {
            this._trigger.focus();
            return;
        }
        /**
         * @private
         */
        this.tabIndex = -1;
        this.focus();
    }

    /**
     * Dispatch an open state event.
     * @param {String} name Event name
     * @param {Boolean} open Current popover state
     */
    _dispatchOpenEvent(name, open) {
        this.dispatchEvent(new CustomEvent(name, {
            detail: { open },
            bubbles: true,
            composed: true
        }));
    }
}

// Register once: loading this module twice, or on a page that already
// defined the element, keeps the existing definition.
if (typeof customElements !== 'undefined' &&
    !customElements.get('tf-cols-visibility')) {
    customElements.define('tf-cols-visibility', TfColsVisibilityElement);
}
