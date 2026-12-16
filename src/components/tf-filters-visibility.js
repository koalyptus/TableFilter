/**
 * `<tf-filters-visibility>`: accessible filters row toggle with an open
 * shadow root. The element renders a semantic button carrying an icon,
 * visible text, or consumer markup projected through the default slot.
 *
 * Attributes: `expanded`, `accessible-label`, `text`, `expand-icon`,
 * `collapse-icon`, `expand-label`, `collapse-label`, `enable-icon`,
 * `controls`, `tooltip`, `disabled`. Methods: `setText()`,
 * `setLabel()`, `setExpanded()`. The button's `aria-expanded` mirrors
 * the `expanded` attribute; `accessible-label` renders `aria-label`
 * on the button; the `controls` attribute renders `aria-controls` on
 * the button. Clicking the button toggles `expanded`; a click on
 * interactive slotted content activates that content without toggling.
 * `setExpanded()` applies the state while the element is disabled;
 * button activation does not. State changes emit composed
 * `expanded-change` with `detail: {expanded}`, preceded by
 * `before-expanded-change` with the same detail while the button
 * still reports the previous state.
 * The icon renders the `collapse-icon` source and `collapse-label` alt
 * while expanded and the `expand-icon` source and `expand-label` alt
 * while collapsed; the icon hides without `enable-icon` or while the
 * default slot carries content. The host carries `has-content` while
 * the slot carries an element or a non-whitespace text node. Styling
 * uses `::part()` hooks: `button`, `icon`, `text`, `content-slot`.
 * Text renders as `textContent` (markup shown literally, XSS-safe).
 * Importing this module registers the element. It is not part of the
 * legacy webpack bundle; consumers load it as a module.
 */

import {FOCUSABLE} from './focusable.js';

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
    <button type="button" part="button" aria-expanded="false">
        <img part="icon" alt="">
        <span part="text"></span>
        <slot part="content-slot"></slot>
    </button>
`;

/**
 * Filters visibility toggle button with state-dependent icon and
 * accessible expanded state.
 */
export class TfFiltersVisibilityElement extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this.shadowRoot.appendChild(TEMPLATE.content.cloneNode(true));
        this._button = this.shadowRoot.querySelector('[part="button"]');
        this._icon = this.shadowRoot.querySelector('[part="icon"]');
        this._text = this.shadowRoot.querySelector('[part="text"]');
        this._slot = this.shadowRoot.querySelector('[part="content-slot"]');
        this._reportedExpanded = false;
        this._hasContent = false;

        this._button.addEventListener('click', (event) =>
            this._onButtonClick(event));
        this._slot.addEventListener('slotchange', () => this._syncLayout());
    }

    /**
     * Host attributes rendered into the button.
     * @return {Array<String>}
     */
    static get observedAttributes() {
        return ['accessible-label', 'expanded', 'text', 'expand-icon',
            'collapse-icon', 'expand-label', 'collapse-label',
            'enable-icon', 'controls', 'tooltip', 'disabled'];
    }

    /**
     * Render the host attributes, reset the reported expanded state,
     * and sync the layout.
     */
    connectedCallback() {
        this._update();
        this._reportedExpanded = this.hasAttribute('expanded');
        this._applyExpanded(false);
        this._syncLayout();
    }

    /**
     * Render the changed host attributes and apply the expanded state
     * when `expanded` changes.
     */
    attributeChangedCallback(name) {
        this._update();
        if (name === 'expanded') {
            this._applyExpanded(true);
        }
    }

    /**
     * Set the button's visible text.
     * @param {*} text Button text
     */
    setText(text) {
        this.setAttribute('text', text == null ? '' : String(text));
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
     * Set the expanded state.
     * @param {Boolean} expanded Whether the filters row is shown
     */
    setExpanded(expanded) {
        if (expanded) {
            this.setAttribute('expanded', '');
        } else {
            this.removeAttribute('expanded');
        }
    }

    /**
     * Toggle the expanded state on button activation. A click whose
     * composed path carries interactive slotted content ahead of the
     * slot activates that content without toggling.
     * @param {MouseEvent} event Button click event
     */
    _onButtonClick(event) {
        const path = event.composedPath();
        const slotIndex = path.indexOf(this._slot);
        const slottedPath = slotIndex < 0 ? [] : path.slice(0, slotIndex);
        if (slottedPath.some((node) => node.matches(FOCUSABLE))) {
            return;
        }
        this._toggle();
    }

    /**
     * Toggle the expanded state from the button.
     */
    _toggle() {
        if (this.hasAttribute('disabled')) {
            return;
        }
        this.setExpanded(!this.hasAttribute('expanded'));
    }

    /**
     * Apply the expanded attribute to the button and the icon, and
     * report the state. `before-expanded-change` fires before the
     * button state changes and `expanded-change` after it.
     * @param {Boolean} report Whether a state change fires events
     */
    _applyExpanded(report) {
        if (!this.isConnected) {
            return;
        }
        const expanded = this.hasAttribute('expanded');
        const changed = expanded !== this._reportedExpanded;
        if (report && changed) {
            this._dispatchExpandedEvent('before-expanded-change', expanded);
        }
        this._button.setAttribute('aria-expanded', String(expanded));
        this._renderIcon();
        if (report && changed) {
            this._reportedExpanded = expanded;
            this._dispatchExpandedEvent('expanded-change', expanded);
        } else if (!report) {
            this._reportedExpanded = expanded;
        }
    }

    /**
     * Render the icon source and alt for the current state, hidden
     * without `enable-icon`, without a source, or behind slotted
     * content.
     */
    _renderIcon() {
        const expanded = this.hasAttribute('expanded');
        const src = expanded ?
            this.getAttribute('collapse-icon') :
            this.getAttribute('expand-icon');
        const label = expanded ?
            this.getAttribute('collapse-label') :
            this.getAttribute('expand-label');
        if (src) {
            this._icon.setAttribute('src', src);
        } else {
            this._icon.removeAttribute('src');
        }
        this._icon.setAttribute('alt', label ||
            (expanded ? 'Collapse filters' : 'Expand filters'));
        this._icon.hidden = !this.hasAttribute('enable-icon') ||
            !src || this._hasContent;
    }

    /**
     * Render attributes into the shadow parts.
     */
    _update() {
        const label = this.getAttribute('accessible-label') || '';
        if (label) {
            this._button.setAttribute('aria-label', label);
        } else {
            this._button.removeAttribute('aria-label');
        }
        this._text.textContent = this.getAttribute('text') || '';
        const controls = this.getAttribute('controls') || '';
        if (controls) {
            this._button.setAttribute('aria-controls', controls);
        } else {
            this._button.removeAttribute('aria-controls');
        }
        const tooltip = this.getAttribute('tooltip') || '';
        if (tooltip) {
            this._button.setAttribute('title', tooltip);
        } else {
            this._button.removeAttribute('title');
        }
        this._button.disabled = this.hasAttribute('disabled');
        this._renderIcon();
    }

    /**
     * Hide the icon and text parts while the default slot carries an
     * element or a non-whitespace text node, and mirror that state on
     * the `has-content` attribute on the host.
     */
    _syncLayout() {
        this._hasContent = this._slot
            .assignedNodes({ flatten: true })
            .some((node) => node.nodeType === 1 ||
                (node.nodeType === 3 && node.textContent.trim() !== ''));
        this._text.hidden = this._hasContent;
        if (this._hasContent) {
            this.setAttribute('has-content', '');
        } else {
            this.removeAttribute('has-content');
        }
        this._renderIcon();
    }

    /**
     * Dispatch an expanded state event.
     * @param {String} name Event name
     * @param {Boolean} expanded Current expanded state
     */
    _dispatchExpandedEvent(name, expanded) {
        this.dispatchEvent(new CustomEvent(name, {
            detail: { expanded },
            bubbles: true,
            composed: true
        }));
    }
}

// Register once: loading this module twice, or on a page that already
// defined the element, keeps the existing definition.
if (typeof customElements !== 'undefined' &&
    !customElements.get('tf-filters-visibility')) {
    customElements.define(
        'tf-filters-visibility', TfFiltersVisibilityElement);
}
