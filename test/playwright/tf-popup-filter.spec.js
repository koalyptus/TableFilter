// Component gate: <tf-popup-filter> registers an open shadow root, exposes a
// trigger and a non-modal dialog popup through `part` hooks, projects the
// filter content and the trigger control, and manages focus and Escape.
// Fails CI on regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-popup-filter.js';

const PARTS = [
    'trigger-slot', 'trigger', 'trigger-text',
    'popup', 'arrow-outer', 'arrow-inner', 'content-slot'
];

test('registers an open shadow root exposing the popup parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-popup-filter'));
            const el = document.createElement('tf-popup-filter');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const trigger = sr && sr.querySelector('[part="trigger"]');
            const popup = sr && sr.querySelector('[part="popup"]');
            const state = {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                triggerTag: trigger && trigger.tagName,
                triggerType: trigger && trigger.getAttribute('type'),
                expanded: trigger && trigger.getAttribute('aria-expanded'),
                hasPopup: trigger && trigger.getAttribute('aria-haspopup'),
                controls: trigger && trigger.getAttribute('aria-controls'),
                popupTag: popup && popup.tagName,
                popupRole: popup && popup.getAttribute('role'),
                labelledby: popup && popup.getAttribute('aria-labelledby'),
                popupHidden: popup && popup.hidden,
                controlsTarget: popup && trigger &&
                    trigger.getAttribute('aria-controls') === popup.id,
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE')
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(PARTS);
        expect(result.triggerTag).toBe('BUTTON');
        expect(result.triggerType).toBe('button');
        expect(result.expanded).toBe('false');
        expect(result.hasPopup).toBe('dialog');
        expect(result.controls).toBe('popup');
        expect(result.popupTag).toBe('DIV');
        expect(result.popupRole).toBe('dialog');
        expect(result.labelledby).toBe('trigger');
        expect(result.popupHidden).toBe(true);
        expect(result.controlsTarget).toBe(true);
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
    });

test('the element button toggles the popup and moves focus into it',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const trigger = sr.querySelector('[part="trigger"]');
            const popup = sr.querySelector('[part="popup"]');

            trigger.click();
            const opened = {
                attr: el.hasAttribute('open'),
                hidden: popup.hidden,
                expanded: trigger.getAttribute('aria-expanded'),
                focused: sr.activeElement === popup
            };

            trigger.click();
            const closed = {
                attr: el.hasAttribute('open'),
                hidden: popup.hidden,
                expanded: trigger.getAttribute('aria-expanded')
            };
            el.remove();
            return { opened, closed };
        }, COMPONENT);

        expect(result.opened).toEqual({
            attr: true,
            hidden: false,
            expanded: 'true',
            focused: true
        });
        expect(result.closed).toEqual({
            attr: false,
            hidden: true,
            expanded: 'false'
        });
    });

test('projects a trigger control and hides the element button',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<button type="button" slot="trigger">' +
                'Filter</button>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = el.shadowRoot;
            const slot = sr.querySelector('slot[name="trigger"]');
            const button = sr.querySelector('[part="trigger"]');
            const assigned = slot.assignedElements();
            const before = {
                count: assigned.length,
                tag: assigned[0] && assigned[0].tagName,
                hidden: button.hidden,
                slotWrapped: Boolean(slot.closest('button'))
            };
            assigned[0].click();
            const after = {
                open: el.hasAttribute('open'),
                hidden: sr.querySelector('[part="popup"]').hidden
            };
            el.remove();
            return { before, after };
        }, COMPONENT);

        expect(result.before).toEqual({
            count: 1,
            tag: 'BUTTON',
            hidden: true,
            slotWrapped: false
        });
        expect(result.after).toEqual({ open: true, hidden: false });
    });

test('names the popup and mirrors state onto a slotted trigger',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<button type="button" slot="trigger">' +
                'Filter</button>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = el.shadowRoot;
            const popup = sr.querySelector('[part="popup"]');
            const trigger = sr.querySelector('[part="trigger"]');
            const slotted = el.querySelector('button');
            const closed = {
                label: popup.getAttribute('aria-label'),
                labelledby: popup.getAttribute('aria-labelledby'),
                hasPopup: slotted.getAttribute('aria-haspopup'),
                expanded: slotted.getAttribute('aria-expanded'),
                controls: slotted.getAttribute('aria-controls')
            };

            slotted.click();
            const opened = {
                slotted: slotted.getAttribute('aria-expanded'),
                fallback: trigger.getAttribute('aria-expanded')
            };

            el.setPopupLabel('Column filter');
            const configured = {
                label: popup.getAttribute('aria-label'),
                labelledby: popup.getAttribute('aria-labelledby')
            };

            el.removeAttribute('accessible-popup-label');
            const cleared = popup.getAttribute('aria-label');

            el.setLabel(null);
            const nullLabel = trigger.getAttribute('aria-label');
            el.setPopupLabel(null);
            const nullPopupLabel = popup.getAttribute('aria-label');

            el.innerHTML = '';
            await new Promise((resolve) => setTimeout(resolve, 0));
            const removed = {
                hasPopup: slotted.getAttribute('aria-haspopup'),
                expanded: slotted.getAttribute('aria-expanded')
            };

            const labelled = document.createElement('tf-popup-filter');
            labelled.innerHTML = '<button type="button" slot="trigger" ' +
                'aria-label="Column filter">Icon</button>';
            document.body.appendChild(labelled);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const labelledName = labelled.shadowRoot
                .querySelector('[part="popup"]').getAttribute('aria-label');
            labelled.remove();
            el.remove();
            return {
                closed, opened, configured, cleared, removed, labelledName,
                nullLabel, nullPopupLabel
            };
        }, COMPONENT);

        expect(result.closed).toEqual({
            label: 'Filter',
            labelledby: null,
            hasPopup: 'dialog',
            expanded: 'false',
            controls: null
        });
        expect(result.opened).toEqual({
            slotted: 'true',
            fallback: 'true'
        });
        expect(result.configured).toEqual({
            label: 'Column filter',
            labelledby: null
        });
        expect(result.cleared).toBe('Filter');
        expect(result.removed).toEqual({
            hasPopup: null,
            expanded: null
        });
        expect(result.labelledName).toBe('Column filter');
        expect(result.nullLabel).toBeNull();
        expect(result.nullPopupLabel).toBe('Filter');
    });

test('derives the popup name from a slotted icon or falls back',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);

            const mount = async (html) => {
                const el = document.createElement('tf-popup-filter');
                el.innerHTML = html;
                document.body.appendChild(el);
                await new Promise((resolve) => setTimeout(resolve, 0));
                const popup = el.shadowRoot
                    .querySelector('[part="popup"]');
                const state = {
                    label: popup.getAttribute('aria-label'),
                    labelledby: popup.getAttribute('aria-labelledby')
                };
                el.remove();
                return state;
            };

            return {
                icon: await mount('<button type="button" slot="trigger">' +
                    '<img alt="Filter column"></button>'),
                selfIcon: await mount(
                    '<img slot="trigger" alt="Filter column">'),
                iconNoAlt: await mount(
                    '<button type="button" slot="trigger">' +
                    '<img alt=""></button>'),
                empty: await mount('<span slot="trigger"></span>')
            };
        }, COMPONENT);

        expect(result.icon).toEqual({
            label: 'Filter column',
            labelledby: null
        });
        expect(result.selfIcon).toEqual({
            label: 'Filter column',
            labelledby: null
        });
        expect(result.iconNoAlt).toEqual({
            label: null,
            labelledby: 'trigger'
        });
        expect(result.empty).toEqual({
            label: null,
            labelledby: 'trigger'
        });
    });

test('restores slotted trigger attributes when the slot empties',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<button type="button" slot="trigger" ' +
                'aria-haspopup="menu" aria-expanded="true">' +
                'Filter</button>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const slotted = el.querySelector('button');

            const managed = {
                hasPopup: slotted.getAttribute('aria-haspopup'),
                expanded: slotted.getAttribute('aria-expanded')
            };

            el.innerHTML = '';
            await new Promise((resolve) => setTimeout(resolve, 0));
            const restored = {
                hasPopup: slotted.getAttribute('aria-haspopup'),
                expanded: slotted.getAttribute('aria-expanded')
            };
            el.remove();
            return { managed, restored };
        }, COMPONENT);

        expect(result.managed).toEqual({
            hasPopup: 'dialog',
            expanded: 'false'
        });
        expect(result.restored).toEqual({
            hasPopup: 'menu',
            expanded: 'true'
        });
    });

test('ignores Escape and outside presses while closed', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        document.body.appendChild(el);
        const sr = el.shadowRoot;

        el.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Escape', bubbles: true, composed: true
        }));
        document.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true
        }));

        let error = null;
        sr.querySelector('[part="trigger"]').remove();
        try {
            el.setAttribute('trigger-text', 'Filter');
        } catch (err) {
            error = err && err.message;
        }
        const state = {
            error,
            open: el.hasAttribute('open'),
            hidden: sr.querySelector('[part="popup"]').hidden
        };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        error: null,
        open: false,
        hidden: true
    });
});

test('projects the filter container and focuses its first control',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<div data-filter>' +
                '<input aria-label="Filter value"><select></select></div>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const slot = el.shadowRoot
                .querySelector('slot[part="content-slot"]');
            const assigned = slot.assignedElements();
            const linked = Boolean(el.querySelector('input'));
            el.setOpen(true);
            const state = {
                count: assigned.length,
                linked,
                focused: document.activeElement.tagName,
                focusLabel: document.activeElement.getAttribute('aria-label')
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({
            count: 1,
            linked: true,
            focused: 'INPUT',
            focusLabel: 'Filter value'
        });
    });

test('opening inside a shadow root focuses the projected control',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const outer = document.createElement('div');
            document.body.appendChild(outer);
            const root = outer.attachShadow({ mode: 'open' });
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<button type="button" slot="trigger">' +
                'Filter</button>' +
                '<div><input aria-label="Filter value"></div>';
            root.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = el.shadowRoot;
            const trigger = el.querySelector('button');
            const input = el.querySelector('input');
            const popup = sr.querySelector('[part="popup"]');

            trigger.click();
            const opened = {
                focused: root.activeElement === input,
                hidden: popup.hidden
            };

            sr.querySelector('[part="popup"]').dispatchEvent(
                new KeyboardEvent('keydown',
                    { key: 'Escape', bubbles: true, composed: true }));
            const closed = {
                focused: root.activeElement === trigger,
                hidden: popup.hidden
            };

            el.remove();
            outer.remove();
            return { opened, closed };
        }, COMPONENT);

        expect(result.opened).toEqual({ focused: true, hidden: false });
        expect(result.closed).toEqual({ focused: true, hidden: true });
    });

test('focuses the popup when projected content cannot take focus',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<div class="popUpFilter">' +
                '<input aria-label="Filter value" disabled></div>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            el.setOpen(true);
            const state = {
                focused: el.shadowRoot.activeElement ===
                    el.shadowRoot.querySelector('[part="popup"]')
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({ focused: true });
    });

test('Escape closes the popup and returns focus to the element trigger',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const trigger = sr.querySelector('[part="trigger"]');
            const popup = sr.querySelector('[part="popup"]');

            trigger.click();
            const focused = sr.activeElement === popup;
            popup.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape', bubbles: true, composed: true
            }));
            const state = {
                focused,
                open: el.hasAttribute('open'),
                hidden: popup.hidden,
                triggerFocused: sr.activeElement === trigger
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({
            focused: true,
            open: false,
            hidden: true,
            triggerFocused: true
        });
    });

test('Escape returns focus to a slotted trigger control',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<button type="button" slot="trigger">' +
                'Filter</button><input aria-label="Filter value">';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const trigger = el.querySelector('button');
            const input = el.querySelector('input');
            trigger.click();
            const focused = document.activeElement === input;
            input.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape', bubbles: true, composed: true
            }));
            const state = {
                focused,
                open: el.hasAttribute('open'),
                triggerFocused: document.activeElement === trigger
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({
            focused: true,
            open: false,
            triggerFocused: true
        });
    });

test('returns focus to the host when the slotted trigger cannot focus',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.innerHTML = '<span slot="trigger">Filter</span>' +
                '<input aria-label="Filter value">';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const input = el.querySelector('input');
            el.setOpen(true);
            const focused = document.activeElement === input;
            input.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape', bubbles: true, composed: true
            }));
            const state = {
                focused,
                open: el.hasAttribute('open'),
                hostFocused: document.activeElement === el,
                tabIndex: el.tabIndex
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({
            focused: true,
            open: false,
            hostFocused: true,
            tabIndex: -1
        });
    });

test('a pointer press outside the host closes the popup',
    async ({ page }) => {
        await page.goto(FIXTURE);

        await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            el.id = 'outside-popup';
            el.innerHTML = '<input aria-label="Filter value">';
            document.body.appendChild(el);
            el.setOpen(true);
        }, COMPONENT);

        const inside = await page.evaluate(() => {
            const el = document.getElementById('outside-popup');
            el.querySelector('input').dispatchEvent(
                new PointerEvent('pointerdown', {
                    bubbles: true, composed: true
                }));
            return el.hasAttribute('open');
        });
        expect(inside).toBe(true);

        await page.mouse.click(1, 1);
        const outside = await page.evaluate(() => {
            const el = document.getElementById('outside-popup');
            const state = {
                open: el.hasAttribute('open'),
                hidden: el.shadowRoot
                    .querySelector('[part="popup"]').hidden
            };
            el.remove();
            return state;
        });
        expect(outside).toEqual({ open: false, hidden: true });
    });

test('the open attribute drives the popup state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        el.setAttribute('open', '');
        document.body.appendChild(el);
        const sr = el.shadowRoot;
        const popup = sr.querySelector('[part="popup"]');
        const trigger = sr.querySelector('[part="trigger"]');
        const declared = {
            hidden: popup.hidden,
            expanded: trigger.getAttribute('aria-expanded')
        };

        const events = [];
        document.addEventListener('open-change', (event) => {
            events.push(event.detail.open);
        });

        el.removeAttribute('open');
        const cleared = {
            hidden: popup.hidden,
            expanded: trigger.getAttribute('aria-expanded')
        };

        el.setOpen(true);
        const reopened = {
            hidden: popup.hidden,
            focused: sr.activeElement === popup
        };

        el.setOpen(false);
        const closed = {
            hidden: popup.hidden,
            focused: sr.activeElement === trigger
        };
        el.remove();
        return { declared, cleared, reopened, closed, events };
    }, COMPONENT);

    expect(result).toEqual({
        declared: { hidden: false, expanded: 'true' },
        cleared: { hidden: true, expanded: 'false' },
        reopened: { hidden: false, focused: true },
        closed: { hidden: true, focused: true },
        events: [false, true, false]
    });
});

test('dispatches open-change across the shadow boundary',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            document.body.appendChild(el);
            const seen = [];
            document.addEventListener('open-change', (event) => {
                seen.push({
                    open: event.detail.open,
                    bubbles: event.bubbles,
                    composed: event.composed
                });
            });
            const trigger = el.shadowRoot
                .querySelector('[part="trigger"]');
            trigger.click();
            el.shadowRoot.querySelector('[part="popup"]')
                .dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Escape', bubbles: true, composed: true
                }));
            el.remove();
            return seen;
        }, COMPONENT);

        expect(result).toEqual([
            { open: true, bubbles: true, composed: true },
            { open: false, bubbles: true, composed: true }
        ]);
    });

test('names the trigger and popup from the accessible attributes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-popup-filter');
            document.body.appendChild(el);
            const trigger = () => el.shadowRoot
                .querySelector('[part="trigger"]');
            const popup = () => el.shadowRoot
                .querySelector('[part="popup"]');
            const state = () => ({
                label: trigger().getAttribute('aria-label'),
                popupLabel: popup().getAttribute('aria-label'),
                labelledby: popup().getAttribute('aria-labelledby')
            });

            const initial = state();
            el.setLabel('Column filter');
            el.setPopupLabel('Filter results');
            const configured = state();
            el.setAttribute('accessible-label', '');
            el.setAttribute('accessible-popup-label', '');
            const cleared = state();
            el.remove();
            return { initial, configured, cleared };
        }, COMPONENT);

        expect(result.initial).toEqual({
            label: null,
            popupLabel: null,
            labelledby: 'trigger'
        });
        expect(result.configured).toEqual({
            label: 'Column filter',
            popupLabel: 'Filter results',
            labelledby: null
        });
        expect(result.cleared).toEqual(result.initial);
    });

test('renders the trigger text as text content', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        document.body.appendChild(el);
        const node = () => el.shadowRoot
            .querySelector('[part="trigger-text"]');

        const initial = node().textContent;
        el.setText('<b>Filter</b>');
        const configured = node().textContent;
        const markup = Boolean(node().querySelector('b'));
        el.setText(null);
        const cleared = node().textContent;
        el.remove();
        return { initial, configured, markup, cleared };
    }, COMPONENT);

    expect(result).toEqual({
        initial: '',
        configured: '<b>Filter</b>',
        markup: false,
        cleared: ''
    });
});

test('disabled blocks both trigger controls', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        el.innerHTML = '<button type="button" slot="trigger">' +
            'Filter</button>';
        document.body.appendChild(el);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const trigger = el.shadowRoot.querySelector('[part="trigger"]');
        const slotted = el.querySelector('button');

        el.setAttribute('disabled', '');
        const disabled = trigger.hasAttribute('disabled');
        slotted.click();
        const blocked = el.hasAttribute('open');
        el.setOpen(true);
        const blockedSetOpen = el.hasAttribute('open');

        el.removeAttribute('disabled');
        slotted.click();
        const opened = el.hasAttribute('open');
        el.remove();
        return { disabled, blocked, blockedSetOpen, opened };
    }, COMPONENT);

    expect(result).toEqual({
        disabled: true,
        blocked: false,
        blockedSetOpen: false,
        opened: true
    });
});

test('exposes ::part() styling hooks for the popup', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-popup-filter::part(trigger) { color: rgb(1, 2, 3); }
            tf-popup-filter::part(trigger-text) { color: rgb(4, 5, 6); }
            tf-popup-filter::part(popup) { color: rgb(9, 8, 7); }
        `;
        document.head.appendChild(style);

        const sr = el.shadowRoot;
        const colorOf = (part) => getComputedStyle(
            sr.querySelector(`[part="${part}"]`)).color;
        const state = {
            trigger: colorOf('trigger'),
            text: colorOf('trigger-text'),
            popup: colorOf('popup')
        };
        style.remove();
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        trigger: 'rgb(1, 2, 3)',
        text: 'rgb(4, 5, 6)',
        popup: 'rgb(9, 8, 7)'
    });
});

test('keeps popup state independent between instances',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = document.createElement('tf-popup-filter');
            const second = document.createElement('tf-popup-filter');
            first.setText('First');
            second.setText('Second');
            document.body.appendChild(first);
            document.body.appendChild(second);

            first.setOpen(true);
            const before = {
                first: first.hasAttribute('open'),
                second: second.hasAttribute('open'),
                firstText: first.shadowRoot
                    .querySelector('[part="trigger-text"]').textContent,
                secondText: second.shadowRoot
                    .querySelector('[part="trigger-text"]').textContent,
                separateRoots: first.shadowRoot !== second.shadowRoot
            };
            second.innerHTML = '<input aria-label="Second filter">';
            await new Promise((resolve) => setTimeout(resolve, 0));
            second.setOpen(true);
            const after = {
                first: first.hasAttribute('open'),
                second: second.hasAttribute('open'),
                firstHidden: first.shadowRoot
                    .querySelector('[part="popup"]').hidden,
                secondHidden: second.shadowRoot
                    .querySelector('[part="popup"]').hidden
            };
            first.remove();
            second.remove();
            return { before, after };
        }, COMPONENT);

        expect(result.before).toEqual({
            first: true,
            second: false,
            firstText: 'First',
            secondText: 'Second',
            separateRoots: true
        });
        expect(result.after).toEqual({
            first: true,
            second: true,
            firstHidden: false,
            secondHidden: false
        });
    });

test('removing and re-appending an open element keeps its state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const host = document.createElement('div');
            document.body.appendChild(host);
            const el = document.createElement('tf-popup-filter');
            host.appendChild(el);
            el.setOpen(true);
            el.remove();
            let error = null;
            try {
                el.setAttribute('trigger-text', 'Detached');
                el.setAttribute('open', '');
            } catch (err) {
                error = err && err.message;
            }
            host.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const state = {
                error,
                open: el.hasAttribute('open'),
                hidden: el.shadowRoot
                    .querySelector('[part="popup"]').hidden,
                text: el.shadowRoot
                    .querySelector('[part="trigger-text"]').textContent
            };
            el.remove();
            host.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({
            error: null,
            open: true,
            hidden: false,
            text: 'Detached'
        });
    });

test('a plain pointerdown event closes the popup', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        el.innerHTML = '<input aria-label="Filter value">';
        document.body.appendChild(el);
        el.setOpen(true);

        let error = null;
        try {
            document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        } catch (err) {
            error = err && err.message;
        }
        const state = {
            error,
            open: el.hasAttribute('open'),
            hidden: el.shadowRoot.querySelector('[part="popup"]').hidden
        };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        error: null,
        open: false,
        hidden: true
    });
});

test('a click inside the popup does not close it', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-popup-filter');
        el.innerHTML =
            '<button type="button" slot="trigger">Filter</button>' +
            '<div class="filter-body"><button type="button" ' +
            'class="option">Alpha</button></div>';
        document.body.appendChild(el);
        await new Promise((resolve) => setTimeout(resolve, 0));

        const sr = el.shadowRoot;
        const trigger = sr.querySelector('[part="trigger"]');
        const popup = sr.querySelector('[part="popup"]');
        const option = el.querySelector('.option');

        trigger.click();
        const opened = el.hasAttribute('open');

        option.click();

        const afterClick = {
            open: el.hasAttribute('open'),
            hidden: popup.hidden,
            expanded: trigger.getAttribute('aria-expanded')
        };
        el.remove();
        return { opened, afterClick };
    }, COMPONENT);

    expect(result.opened).toBe(true);
    expect(result.afterClick).toEqual({
        open: true,
        hidden: false,
        expanded: 'true'
    });
});

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML = `
                <tf-popup-filter trigger-text="Filter" open>
                    <input aria-label="Filter value">
                </tf-popup-filter>`;
            const before = document.querySelector('tf-popup-filter');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-popup-filter');
            const popup = el.shadowRoot.querySelector('[part="popup"]');
            return {
                upgradedBefore,
                upgradedAfter: Boolean(el.shadowRoot),
                hidden: popup.hidden,
                text: el.shadowRoot
                    .querySelector('[part="trigger-text"]').textContent
            };
        }, COMPONENT);

        expect(result).toEqual({
            upgradedBefore: false,
            upgradedAfter: true,
            hidden: false,
            text: 'Filter'
        });
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-popup-filter');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-popup-filter') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing tf-popup-filter definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            class Stub extends HTMLElement {}
            customElements.define('tf-popup-filter', Stub);
            await import(component);
            return { kept: customElements.get('tf-popup-filter') === Stub };
        }, COMPONENT);

        expect(result.kept).toBe(true);
    });

test('does not define the element when customElements is unavailable',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            Object.defineProperty(window, 'customElements',
                { value: undefined, configurable: true });
            let error = null;
            try {
                await import(component);
            } catch (err) {
                error = err && err.message;
            }
            const state = {
                error,
                undefinedAfterImport: window.customElements === undefined
            };
            delete window.customElements;
            return state;
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.undefinedAfterImport).toBe(true);
    });

// The shipped stylesheet styles the popup and trigger parts (#1120):
// the popup part reproduces div.popUpFilter, the projected container
// renders inside it without a second box, and the slotted and fallback
// triggers carry no button chrome.
test('shipped stylesheet styles the popup and trigger parts',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addStyleTag({
            url: '/dist/tablefilter/style/tablefilter.css'
        });

        const result = await page.evaluate(async (component) => {
            await import(component);

            const style = (node, props, pseudo) => {
                const computed = getComputedStyle(node, pseudo);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };
            const rect = (node) => {
                const box = node.getBoundingClientRect();
                return {
                    width: Math.round(box.width),
                    height: Math.round(box.height)
                };
            };

            const POPUP_PROPS = ['position', 'width', 'backgroundColor',
                'borderTopWidth', 'borderTopStyle', 'borderTopColor',
                'boxShadow', 'paddingTop', 'paddingRight', 'paddingBottom',
                'paddingLeft', 'fontFamily', 'fontSize', 'color',
                'lineHeight'];
            const ARROW_PROPS = ['position', 'bottom', 'left',
                'width', 'height', 'borderBottomWidth',
                'borderBottomColor', 'borderLeftWidth', 'marginLeft',
                'borderTopColor', 'pointerEvents'];
            const TRIGGER_PROPS = ['backgroundColor', 'borderTopWidth',
                'paddingTop', 'paddingLeft', 'marginTop', 'marginLeft',
                'appearance', 'cursor', 'fontFamily', 'fontSize', 'color'];
            const CONTAINER_PROPS = ['position', 'backgroundColor',
                'borderTopWidth', 'boxShadow', 'marginTop', 'paddingTop'];
            const SELECT = '<select class="flt" aria-label="City filter">' +
                '<option>Sydney</option></select>';
            const ICON = '<img src="/dist/tablefilter/style/themes/' +
                'icn_filter.gif" alt="Column filter">';

            const wrapper = document.createElement('div');
            wrapper.style.cssText = 'position:relative;width:600px;' +
                'font-family:Arial;font-size:13px;';
            document.body.appendChild(wrapper);

            const legacyCell = document.createElement('div');
            legacyCell.style.cssText = 'background:#eaeaea;' +
                'padding:5px 9px;width:200px;';
            const legacyPlaceholder = document.createElement('div');
            legacyPlaceholder.className = 'popUpPlaceholder';
            const legacyBox = document.createElement('div');
            legacyBox.className = 'popUpFilter';
            legacyBox.style.display = 'block';
            legacyBox.innerHTML = SELECT;
            legacyPlaceholder.appendChild(legacyBox);
            const legacySpan = document.createElement('span');
            legacySpan.className = 'ci';
            legacySpan.innerHTML = ICON;
            legacyCell.append('City', legacyPlaceholder, legacySpan);
            wrapper.appendChild(legacyCell);

            const bridgedCell = document.createElement('div');
            bridgedCell.style.cssText = 'background:#eaeaea;' +
                'padding:5px 9px;width:200px;margin-top:120px;';
            const bridged = document.createElement('tf-popup-filter');
            bridged.className = 'popUpPlaceholder';
            bridged.innerHTML = '<button type="button" slot="trigger">' +
                ICON + '</button>' +
                '<div class="popUpFilter" style="display:block">' +
                SELECT + '</div>';
            bridgedCell.append('City', bridged);
            wrapper.appendChild(bridgedCell);
            bridged.setOpen(true);

            const fallback = document.createElement('tf-popup-filter');
            fallback.setText('Filter');
            fallback.innerHTML = '<input aria-label="Filter value">';
            wrapper.appendChild(fallback);

            const customHost = document.createElement('tf-popup-filter');
            customHost.className = 'customPlaceholder';
            wrapper.appendChild(customHost);

            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = bridged.shadowRoot;
            const popup = sr.querySelector('[part="popup"]');
            const container = bridged.querySelector('.popUpFilter');
            const fallbackTrigger = fallback.shadowRoot
                .querySelector('[part="trigger"]');
            const arrowOuter = sr.querySelector('[part="arrow-outer"]');
            const arrowInner = sr.querySelector('[part="arrow-inner"]');
            const snapshot = {
                popup: style(popup, POPUP_PROPS),
                legacyBox: style(legacyBox, POPUP_PROPS),
                arrowInner: style(arrowInner, ARROW_PROPS),
                legacyAfter: style(legacyBox, ARROW_PROPS, '::after'),
                arrowOuter: style(arrowOuter, ARROW_PROPS),
                legacyBefore: style(legacyBox, ARROW_PROPS, '::before'),
                arrowStructure: {
                    outerInPopup: arrowOuter.parentNode === popup,
                    innerInPopup: arrowInner.parentNode === popup,
                    outerHidden: arrowOuter.hasAttribute('aria-hidden'),
                    innerHidden: arrowInner.hasAttribute('aria-hidden')
                },
                popupRect: rect(popup),
                legacyRect: rect(legacyBox),
                container: style(container, CONTAINER_PROPS),
                containerAfterDisplay:
                    getComputedStyle(container, '::after').display,
                containerBeforeDisplay:
                    getComputedStyle(container, '::before').display,
                containerRect: rect(container),
                slottedTrigger: style(
                    bridged.querySelector('button[slot="trigger"]'),
                    TRIGGER_PROPS),
                fallbackTrigger: style(fallbackTrigger, TRIGGER_PROPS),
                fallbackText: style(
                    fallback.shadowRoot.querySelector(
                        '[part="trigger-text"]'),
                    ['fontFamily', 'fontSize', 'color', 'fontWeight']),
                slottedFallbackDisplay:
                    getComputedStyle(sr.querySelector(
                        '[part="trigger"]')).display,
                openPopupDisplay: getComputedStyle(popup).display,
                hostPosition: getComputedStyle(bridged).position,
                customHostPosition: getComputedStyle(customHost).position,
                contentSlotDisplay: getComputedStyle(
                    sr.querySelector('[part="content-slot"]')).display
            };
            bridged.setOpen(false);
            snapshot.reclosedPopupDisplay = getComputedStyle(popup).display;
            wrapper.remove();
            return snapshot;
        }, COMPONENT);

        expect(result.popup).toEqual(result.legacyBox);
        expect(result.arrowInner).toEqual(result.legacyAfter);
        expect(result.arrowOuter).toEqual(result.legacyBefore);
        expect(result.arrowStructure).toEqual({
            outerInPopup: true,
            innerInPopup: true,
            outerHidden: true,
            innerHidden: true
        });
        expect(result.popupRect).toEqual(result.legacyRect);
        expect(result.container).toEqual({
            position: 'static',
            backgroundColor: 'rgba(0, 0, 0, 0)',
            borderTopWidth: '0px',
            boxShadow: 'none',
            marginTop: '0px',
            paddingTop: '0px'
        });
        expect(result.containerAfterDisplay).toBe('none');
        expect(result.containerBeforeDisplay).toBe('none');
        expect(result.containerRect.width).toBe(result.popupRect.width - 2);
        const triggerLook = {
            backgroundColor: 'rgba(0, 0, 0, 0)',
            borderTopWidth: '0px',
            paddingTop: '0px',
            paddingLeft: '0px',
            marginTop: '0px',
            marginLeft: '0px',
            appearance: 'none',
            cursor: 'pointer',
            fontFamily: 'Arial',
            fontSize: '13px',
            color: 'rgb(0, 0, 0)'
        };
        expect(result.slottedTrigger).toEqual(triggerLook);
        expect(result.fallbackTrigger).toEqual(triggerLook);
        expect(result.fallbackText).toEqual({
            fontFamily: 'Arial',
            fontSize: '13px',
            color: 'rgb(0, 0, 0)',
            fontWeight: '400'
        });
        expect(result.slottedFallbackDisplay).toBe('none');
        expect(result.openPopupDisplay).toBe('block');
        expect(result.reclosedPopupDisplay).toBe('none');
        expect(result.hostPosition).toBe('relative');
        expect(result.customHostPosition).toBe('relative');
        expect(result.contentSlotDisplay).toBe('block');
    });

// The shipped themes keep the popup on the legacy .popUpFilter look
// (#1120): each theme stylesheet loads over the main stylesheet, and
// the popup part, its arrow parts and the neutralised projected
// container keep the legacy computed styles.
test('shipped themes keep the popup on the legacy look',
    async ({ page }) => {
        const themes = ['default', 'mytheme', 'skyblue', 'transparent'];

        for (const theme of themes) {
            await page.goto(FIXTURE);
            await page.addStyleTag({
                url: '/dist/tablefilter/style/tablefilter.css'
            });
            await page.addStyleTag({
                url: `/dist/tablefilter/style/themes/${theme}/${theme}.css`
            });

            const result = await page.evaluate(async (component) => {
                await import(component);

                const style = (node, props, pseudo) => {
                    const computed = getComputedStyle(node, pseudo);
                    return props.reduce((out, prop) => {
                        out[prop] = computed[prop];
                        return out;
                    }, {});
                };

                const POPUP_PROPS = ['width', 'backgroundColor',
                    'borderTopWidth', 'borderTopColor', 'boxShadow',
                    'paddingTop', 'fontFamily', 'fontSize', 'color'];
                const ARROW_PROPS = ['borderBottomWidth',
                    'borderBottomColor', 'borderLeftWidth', 'marginLeft'];
                const SELECT = '<select class="flt" ' +
                    'aria-label="City filter"><option>Sydney</option>' +
                    '</select>';

                const wrapper = document.createElement('div');
                wrapper.style.cssText = 'position:relative;width:600px;' +
                    'font-family:Arial;font-size:13px;';
                document.body.appendChild(wrapper);

                const legacyPlaceholder = document.createElement('div');
                legacyPlaceholder.className = 'popUpPlaceholder';
                const legacyBox = document.createElement('div');
                legacyBox.className = 'popUpFilter';
                legacyBox.style.display = 'block';
                legacyBox.innerHTML = SELECT;
                legacyPlaceholder.appendChild(legacyBox);
                wrapper.appendChild(legacyPlaceholder);

                const bridged = document.createElement('tf-popup-filter');
                bridged.className = 'popUpPlaceholder';
                bridged.innerHTML = '<button type="button" ' +
                    'slot="trigger">Filter</button>' +
                    '<div class="popUpFilter" style="display:block">' +
                    SELECT + '</div>';
                wrapper.appendChild(bridged);
                bridged.setOpen(true);
                await new Promise((resolve) => setTimeout(resolve, 0));

                const popup = bridged.shadowRoot
                    .querySelector('[part="popup"]');
                const container = bridged.querySelector('.popUpFilter');
                const sr = bridged.shadowRoot;
                const snapshot = {
                    popup: style(popup, POPUP_PROPS),
                    legacyBox: style(legacyBox, POPUP_PROPS),
                    arrowInner: style(
                        sr.querySelector('[part="arrow-inner"]'),
                        ARROW_PROPS),
                    legacyAfter: style(legacyBox, ARROW_PROPS, '::after'),
                    arrowOuter: style(
                        sr.querySelector('[part="arrow-outer"]'),
                        ARROW_PROPS),
                    legacyBefore: style(legacyBox, ARROW_PROPS, '::before'),
                    containerPosition:
                        getComputedStyle(container).position,
                    containerBackground:
                        getComputedStyle(container).backgroundColor,
                    containerBorder:
                        getComputedStyle(container).borderTopWidth,
                    containerShadow: getComputedStyle(container).boxShadow,
                    hostPosition: getComputedStyle(bridged).position
                };
                wrapper.remove();
                return snapshot;
            }, COMPONENT);

            expect(result.popup, theme).toEqual(result.legacyBox);
            expect(result.arrowInner, theme).toEqual(result.legacyAfter);
            expect(result.arrowOuter, theme)
                .toEqual(result.legacyBefore);
            expect(result.containerPosition, theme).toBe('static');
            expect(result.containerBackground, theme)
                .toBe('rgba(0, 0, 0, 0)');
            expect(result.containerBorder, theme).toBe('0px');
            expect(result.containerShadow, theme).toBe('none');
            expect(result.hostPosition, theme).toBe('relative');
        }
    });

// Scans a closed named trigger and two open popups: one named by the
// attribute and one named by a slotted trigger control.
test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-popup-filter-scope';
        document.body.appendChild(scope);

        // The fixture sizes the targets the shipped stylesheet supplies.
        const style = document.createElement('style');
        style.textContent = `
            #tf-popup-filter-scope button,
            #tf-popup-filter-scope input { min-height: 24px; }
            #tf-popup-filter-scope tf-popup-filter::part(trigger) {
                min-height: 24px;
            }
        `;
        scope.appendChild(style);

        const closed = document.createElement('tf-popup-filter');
        closed.id = 'popup-closed';
        closed.setAttribute('trigger-text', 'Filter');
        closed.setLabel('Filter');
        scope.appendChild(closed);

        const named = document.createElement('tf-popup-filter');
        named.setAttribute('trigger-text', 'Filter');
        named.setLabel('Filter');
        named.setPopupLabel('Column filter');
        named.innerHTML = '<input aria-label="Filter value">';
        scope.appendChild(named);
        named.setOpen(true);

        const slotted = document.createElement('tf-popup-filter');
        slotted.innerHTML = '<button slot="trigger" type="button">' +
            'Filter</button><input aria-label="Filter value">';
        scope.appendChild(slotted);
        slotted.setOpen(true);
        await new Promise((resolve) => setTimeout(resolve, 0));
    }, COMPONENT);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-popup-filter',
        { include: '#tf-popup-filter-scope' }
    );

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});
