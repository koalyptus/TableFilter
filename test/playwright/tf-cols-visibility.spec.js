// Component gate: <tf-cols-visibility> registers an open shadow root, exposes
// a button trigger and a non-modal dialog popover through `part` hooks,
// renders a checkbox per column, and manages focus and Escape. Fails CI on
// regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-cols-visibility.js';

const PARTS = [
    'trigger-slot', 'trigger', 'trigger-text',
    'popover', 'arrow-outer', 'arrow-inner', 'intro', 'list',
    'item', 'item-label', 'checkbox', 'item-text',
    'close-wrap', 'close', 'close-text'
];

test('registers an open shadow root exposing the popover parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-cols-visibility'));
            const el = document.createElement('tf-cols-visibility');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const trigger = sr && sr.querySelector('[part="trigger"]');
            const popup = sr && sr.querySelector('[part="popover"]');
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

        expect(result).toEqual({
            defined: true,
            hasShadow: true,
            mode: 'open',
            parts: PARTS,
            triggerTag: 'BUTTON',
            triggerType: 'button',
            expanded: 'false',
            hasPopup: 'dialog',
            controls: 'popover',
            popupTag: 'DIV',
            popupRole: 'dialog',
            labelledby: 'trigger',
            popupHidden: true,
            controlsTarget: true,
            classless: true,
            styleless: true
        });
    });

test('the element button toggles the popover and focuses the first checkbox',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.setOptions([
                { value: 0, text: 'City' }, { value: 1, text: 'Country' }
            ]);
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const trigger = sr.querySelector('[part="trigger"]');
            const popup = sr.querySelector('[part="popover"]');
            const boxes = sr.querySelectorAll(
                'li:not([data-tick-all]) input');

            trigger.click();
            const opened = {
                attr: el.hasAttribute('open'),
                hidden: popup.hidden,
                expanded: trigger.getAttribute('aria-expanded'),
                focusedBox: sr.activeElement === boxes[0]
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
            attr: true, hidden: false, expanded: 'true', focusedBox: true
        });
        expect(result.closed).toEqual({
            attr: false, hidden: true, expanded: 'false'
        });
    });

test('opening with no options focuses the popover', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        document.body.appendChild(el);
        el.setOpen(true);
        const focused = el.shadowRoot.activeElement ===
            el.shadowRoot.querySelector('[part="popover"]');
        el.remove();
        return focused;
    }, COMPONENT);

    expect(result).toBe(true);
});

test('projects a trigger control and hides the element button',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.innerHTML = '<button type="button" slot="trigger">' +
                'Columns</button>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = el.shadowRoot;
            const slot = sr.querySelector('slot[name="trigger"]');
            const button = sr.querySelector('[part="trigger"]');
            const assigned = slot.assignedElements();
            const before = {
                count: assigned.length,
                buttonHidden: button.hidden,
                hasTrigger: el.hasAttribute('has-trigger'),
                hasPopup: assigned[0].getAttribute('aria-haspopup'),
                expanded: assigned[0].getAttribute('aria-expanded'),
                popupLabel: sr.querySelector('[part="popover"]')
                    .getAttribute('aria-label')
            };

            assigned[0].click();
            const opened = {
                attr: el.hasAttribute('open'),
                expanded: assigned[0].getAttribute('aria-expanded')
            };

            assigned[0].click();
            const closed = {
                attr: el.hasAttribute('open'),
                expanded: assigned[0].getAttribute('aria-expanded')
            };
            el.remove();
            return { before, opened, closed };
        }, COMPONENT);

        expect(result.before).toEqual({
            count: 1,
            buttonHidden: true,
            hasTrigger: true,
            hasPopup: 'dialog',
            expanded: 'false',
            popupLabel: 'Columns'
        });
        expect(result.opened).toEqual({ attr: true, expanded: 'true' });
        expect(result.closed).toEqual({ attr: false, expanded: 'false' });
    });

test('renders options as checkboxes with text content', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        document.body.appendChild(el);
        el.setOptions([
            0,
            { value: 1 },
            { value: 2, text: '<b>City</b>', checked: true },
            { value: 3, text: 'Country', selected: true, disabled: true },
            { value: 4, text: 'Region', checked: false, selected: true,
                hidden: true }
        ]);
        const sr = el.shadowRoot;
        const items = Array.from(sr.querySelectorAll(
            'li:not([data-tick-all])'));
        const state = items.map((item) => {
            const box = item.querySelector('input');
            return {
                text: item.querySelector('[part="item-text"]').textContent,
                value: box.value,
                checked: box.checked,
                disabled: box.disabled,
                part: item.getAttribute('part'),
                markup: Boolean(item.querySelector('b'))
            };
        });
        const values = el.getCheckedValues();
        el.remove();
        return { state, values };
    }, COMPONENT);

    expect(result.values).toEqual(['2', '3']);
    expect(result.state).toEqual([
        { text: '0', value: '0', checked: false, disabled: false,
            part: 'item', markup: false },
        { text: '1', value: '1', checked: false, disabled: false,
            part: 'item', markup: false },
        { text: '<b>City</b>', value: '2', checked: true, disabled: false,
            part: 'item item-checked', markup: false },
        { text: 'Country', value: '3', checked: true, disabled: true,
            part: 'item item-checked', markup: false },
        { text: 'Region', value: '4', checked: false, disabled: false,
            part: 'item', markup: false }
    ]);
});

test('setOptions replaces the previous list and clears its checks',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            document.body.appendChild(el);
            el.setOptions([{ value: 0, text: 'City', checked: true }]);
            el.setOptions([{ value: 1, text: 'Country' }]);
            el.setOptions([]);
            const afterEmpty = el.getCheckedValues();
            el.setOptions(null);
            const afterNull = el.getCheckedValues();
            const count = el.shadowRoot
                .querySelectorAll('li:not([data-tick-all])').length;
            el.setCheckedValues(['missing']);
            el.setColumnChecked('missing', true);
            el._applyItemState(99);
            el.remove();
            return { afterEmpty, afterNull, count };
        }, COMPONENT);

        expect(result).toEqual({ afterEmpty: [], afterNull: [], count: 0 });
    });

test('toggling a checkbox emits selection-change', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOptions([
            { value: 0, text: 'City' },
            { value: 1, text: 'Country', checked: true }
        ]);
        document.body.appendChild(el);
        const seen = [];
        document.addEventListener('selection-change', (event) => seen.push({
            values: event.detail.values,
            value: event.detail.value,
            checked: event.detail.checked,
            tickAll: event.detail.tickAll,
            bubbles: event.bubbles,
            composed: event.composed
        }));
        el.setOpen(true);
        const boxes = el.shadowRoot.querySelectorAll(
            'li:not([data-tick-all]) input');
        boxes[0].click();
        boxes[1].click();
        const values = el.getCheckedValues();
        el.remove();
        return { seen, values };
    }, COMPONENT);

    expect(result.values).toEqual(['0']);
    expect(result.seen).toEqual([
        { values: ['0', '1'], value: '0', checked: true,
            tickAll: false, bubbles: true, composed: true },
        { values: ['0'], value: '1', checked: false,
            tickAll: false, bubbles: true, composed: true }
    ]);
});

test('the tick-all checkbox toggles every enabled column', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setAttribute('enable-tick-all', '');
        el.setAttribute('tick-all-text', 'Select all:');
        el.setOptions([
            { value: 0, text: 'City' },
            { value: 1, text: 'Country', disabled: true },
            { value: 2, text: 'Population' }
        ]);
        document.body.appendChild(el);
        const sr = el.shadowRoot;
        const tickItem = sr.querySelector('[data-tick-all="true"]');
        const tickBox = tickItem.querySelector('input');
        const before = {
            hidden: tickItem.hidden,
            text: tickItem.querySelector('[part="item-text"]').textContent,
            checked: tickBox.checked
        };
        const seen = [];
        document.addEventListener('selection-change', (event) => {
            if (event.detail.tickAll) {
                seen.push({ values: event.detail.values,
                    value: event.detail.value,
                    checked: event.detail.checked,
                    tickAll: event.detail.tickAll });
            }
        });
        tickBox.click();
        const all = {
            values: el.getCheckedValues(),
            tickChecked: tickBox.checked,
            tickPart: tickItem.getAttribute('part')
        };
        tickBox.click();
        const none = {
            values: el.getCheckedValues(),
            tickChecked: tickBox.checked,
            tickPart: tickItem.getAttribute('part')
        };
        el.removeAttribute('enable-tick-all');
        const hidden = tickItem.hidden;
        el.remove();
        return { before, all, none, hidden, seen };
    }, COMPONENT);

    expect(result.before).toEqual({
        hidden: false, text: 'Select all:', checked: false
    });
    expect(result.all).toEqual({
        values: ['0', '2'], tickChecked: true, tickPart: 'item item-checked'
    });
    expect(result.none).toEqual({
        values: [], tickChecked: false, tickPart: 'item'
    });
    expect(result.hidden).toBe(true);
    expect(result.seen).toEqual([
        { values: ['0', '2'], value: null, checked: true, tickAll: true },
        { values: [], value: null, checked: false, tickAll: true }
    ]);
});

test('setCheckedValues and setColumnChecked sync the checkboxes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.setAttribute('enable-tick-all', '');
            document.body.appendChild(el);
            el.setOptions([
                { value: 0, text: 'City' },
                { value: 1, text: 'Country' }
            ]);
            el.setCheckedValues([1]);
            const first = el.getCheckedValues();
            el.setColumnChecked(0, true);
            const tick = el.shadowRoot
                .querySelector('[data-tick-all="true"] input').checked;
            const second = el.getCheckedValues();
            el.setColumnChecked(1, false);
            const third = el.getCheckedValues();
            el.remove();
            return { first, second, third, tick };
        }, COMPONENT);

        expect(result).toEqual({
            first: ['1'], second: ['0', '1'], third: ['0'], tick: true
        });
    });

test('Space toggles the focused checkbox', async ({ page }) => {
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.id = 'space-check';
        el.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(el);
        el.setOpen(true);
    }, COMPONENT);

    await page.keyboard.press('Space');

    const result = await page.evaluate(() => {
        const el = document.getElementById('space-check');
        const values = el.getCheckedValues();
        el.remove();
        return values;
    });
    expect(result).toEqual(['0']);
});

test('Escape closes the popover and returns focus to the trigger',
    async ({ page }) => {
        await page.goto(FIXTURE);

        await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.id = 'escape-check';
            el.setAttribute('trigger-text', 'Columns');
            el.setOptions([{ value: 0, text: 'City' }]);
            document.body.appendChild(el);
            el.shadowRoot.querySelector('[part="trigger"]').focus();
            el.setOpen(true);
        }, COMPONENT);

        await page.keyboard.press('ArrowDown');
        const stillOpen = await page.evaluate(() => document
            .getElementById('escape-check').hasAttribute('open'));

        await page.keyboard.press('Escape');
        await page.waitForFunction(() => {
            const el = document.getElementById('escape-check');
            return el && !el.hasAttribute('open') &&
                el.shadowRoot.activeElement ===
                    el.shadowRoot.querySelector('[part="trigger"]');
        });

        const result = await page.evaluate(() => {
            const el = document.getElementById('escape-check');
            const state = {
                open: el.shadowRoot.querySelector('[part="popover"]').hidden,
                expanded: el.shadowRoot.querySelector('[part="trigger"]')
                    .getAttribute('aria-expanded')
            };
            el.remove();
            return state;
        });
        expect(stillOpen).toBe(true);
        expect(result).toEqual({ open: true, expanded: 'false' });
    });

test('Escape returns focus to a slotted trigger control', async ({ page }) => {
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.id = 'escape-slotted';
        el.innerHTML = '<button type="button" data-control ' +
            'slot="trigger">Columns</button>';
        el.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(el);
        el.querySelector('[data-control]').click();
    }, COMPONENT);

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement ===
        document.querySelector('#escape-slotted [data-control]'));

    await page.evaluate(() => {
        document.getElementById('escape-slotted').remove();
    });
});

test('closing returns focus to the host for non-focusable slotted markup',
    async ({ page }) => {
        await page.goto(FIXTURE);

        await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.id = 'host-focus';
            el.innerHTML = '<span slot="trigger">Columns</span>';
            document.body.appendChild(el);
            el.querySelector('[slot="trigger"]').click();
        }, COMPONENT);

        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement ===
            document.getElementById('host-focus'));

        await page.evaluate(() => {
            document.getElementById('host-focus').remove();
        });
    });

test('a programmatic close keeps focus outside the popover',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const outside = document.createElement('button');
            outside.textContent = 'Outside';
            document.body.appendChild(outside);
            const el = document.createElement('tf-cols-visibility');
            document.body.appendChild(el);
            outside.focus();
            el.setOpen(true);
            outside.focus();
            el.setOpen(false);
            const state = { active: document.activeElement === outside };
            el.remove();
            outside.remove();
            return state;
        }, COMPONENT);

        expect(result.active).toBe(true);
    });

test('a pointer press outside the host closes the popover',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.setOptions([{ value: 0, text: 'City' }]);
            document.body.appendChild(el);
            const outside = document.createElement('button');
            outside.textContent = 'Outside';
            document.body.appendChild(outside);
            const fire = (type) => outside.dispatchEvent(
                new PointerEvent(type, { bubbles: true, composed: true }));

            fire('pointerdown');
            const closedIgnores = !el.hasAttribute('open');

            el.setOpen(true);
            const opened = el.hasAttribute('open');
            el.shadowRoot.querySelector('input[type="checkbox"]').click();
            const insideOpen = el.hasAttribute('open');
            el.shadowRoot.querySelector('[part="trigger"]')
                .dispatchEvent(new PointerEvent('pointerdown', {
                    bubbles: true, composed: true
                }));
            const insidePointerOpen = el.hasAttribute('open');

            fire('pointerdown');
            const closed = !el.hasAttribute('open');
            el.remove();
            outside.remove();
            return { closedIgnores, opened, insideOpen, insidePointerOpen,
                closed };
        }, COMPONENT);

        expect(result).toEqual({
            closedIgnores: true, opened: true, insideOpen: true,
            insidePointerOpen: true, closed: true
        });
    });

test('names the popover from its attribute or a slotted trigger',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            document.body.appendChild(el);
            const popup = () => el.shadowRoot
                .querySelector('[part="popover"]');
            const state = [
                popup().getAttribute('aria-label'),
                popup().getAttribute('aria-labelledby')
            ];

            el.setPopoverLabel('Visible columns');
            const labelled = [
                popup().getAttribute('aria-label'),
                popup().getAttribute('aria-labelledby')
            ];

            el.setPopoverLabel(null);
            const cleared = [
                popup().getAttribute('aria-label'),
                popup().getAttribute('aria-labelledby'),
                el.getAttribute('accessible-popover-label')
            ];

            const named = document.createElement('span');
            named.slot = 'trigger';
            named.setAttribute('aria-label', 'Choose columns');
            named.textContent = 'Columns';
            el.appendChild(named);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const fromLabel = popup().getAttribute('aria-label');

            named.removeAttribute('aria-label');
            el._syncLayout();
            const fromText = popup().getAttribute('aria-label');

            named.textContent = '';
            named.innerHTML = '<img alt="Columns icon">';
            el._syncLayout();
            const fromAlt = popup().getAttribute('aria-label');

            named.innerHTML = '';
            el._syncLayout();
            const fallback = [
                popup().getAttribute('aria-label'),
                popup().getAttribute('aria-labelledby')
            ];
            el.remove();
            return { state, labelled, cleared, fromLabel, fromText,
                fromAlt, fallback };
        }, COMPONENT);

        expect(result.state).toEqual([null, 'trigger']);
        expect(result.labelled).toEqual(['Visible columns', null]);
        expect(result.cleared).toEqual([null, 'trigger', '']);
        expect(result.fromLabel).toBe('Choose columns');
        expect(result.fromText).toBe('Columns');
        expect(result.fromAlt).toBe('Columns icon');
        expect(result.fallback).toEqual([null, 'trigger']);
    });

test('restores slotted trigger attributes when the slot empties',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.innerHTML = '<button type="button" slot="trigger" ' +
                'aria-haspopup="menu" aria-expanded="true">Columns</button>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const control = el.querySelector('[slot="trigger"]');
            const applied = {
                hasPopup: control.getAttribute('aria-haspopup'),
                expanded: control.getAttribute('aria-expanded')
            };
            control.remove();
            await new Promise((resolve) => setTimeout(resolve, 0));
            const restored = {
                hasPopup: control.getAttribute('aria-haspopup'),
                expanded: control.getAttribute('aria-expanded')
            };

            const plain = document.createElement('button');
            plain.type = 'button';
            plain.slot = 'trigger';
            plain.textContent = 'Columns';
            el.appendChild(plain);
            await new Promise((resolve) => setTimeout(resolve, 0));
            plain.remove();
            await new Promise((resolve) => setTimeout(resolve, 0));
            const removed = {
                hasPopup: plain.getAttribute('aria-haspopup'),
                expanded: plain.getAttribute('aria-expanded')
            };
            el.remove();
            return { applied, restored, removed };
        }, COMPONENT);

        expect(result.applied).toEqual({
            hasPopup: 'dialog', expanded: 'false'
        });
        expect(result.restored).toEqual({
            hasPopup: 'menu', expanded: 'true'
        });
        expect(result.removed).toEqual({ hasPopup: null, expanded: null });
    });

test('renders trigger, intro, close and tooltip from attributes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const state = () => ({
                triggerText: sr.querySelector('[part="trigger-text"]')
                    .textContent,
                triggerLabel: sr.querySelector('[part="trigger"]')
                    .getAttribute('aria-label'),
                tooltip: sr.querySelector('[part="trigger"]')
                    .getAttribute('title'),
                intro: sr.querySelector('[part="intro"]').textContent,
                introHidden: sr.querySelector('[part="intro"]').hidden,
                closeText: sr.querySelector('[part="close-text"]').textContent
            });
            const initial = state();

            el.setText('Columns');
            el.setLabel('Choose columns');
            el.setAttribute('tooltip', 'Columns visibility manager');
            el.setIntroText('Hide: ');
            el.setCloseText('Close');
            const configured = state();
            const markup = sr.querySelector('[part="trigger-text"]')
                .querySelector('b');

            el.setText('<b>Columns</b>');
            const literal = state().triggerText;

            el.setText(null);
            el.setLabel(null);
            el.setAttribute('tooltip', '');
            el.setIntroText(null);
            el.setCloseText(null);
            el.setTickAllText(null);
            const cleared = state();
            el.remove();
            return { initial, configured, markup: Boolean(markup),
                literal, cleared };
        }, COMPONENT);

        expect(result.initial).toEqual({
            triggerText: '', triggerLabel: null, tooltip: null,
            intro: '', introHidden: true, closeText: ''
        });
        expect(result.configured).toEqual({
            triggerText: 'Columns', triggerLabel: 'Choose columns',
            tooltip: 'Columns visibility manager',
            intro: 'Hide: ', introHidden: false, closeText: 'Close'
        });
        expect(result.markup).toBe(false);
        expect(result.literal).toBe('<b>Columns</b>');
        expect(result.cleared).toEqual({
            triggerText: '', triggerLabel: null, tooltip: null,
            intro: '', introHidden: true, closeText: ''
        });
    });

test('the open attribute drives the popover and open-change',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.setAttribute('open', '');
            document.body.appendChild(el);
            const popup = () => el.shadowRoot.querySelector('[part="popover"]');

            const seen = [];
            document.addEventListener('open-change', (event) => seen.push({
                open: event.detail.open, bubbles: event.bubbles,
                composed: event.composed
            }));
            const declared = { hidden: popup().hidden,
                attr: el.hasAttribute('open') };

            el.removeAttribute('open');
            const closed = { hidden: popup().hidden };

            el.setOpen(true);
            const reopened = { hidden: popup().hidden };

            el.setOpen(false);
            const cleared = { hidden: popup().hidden };

            el.remove();
            return { declared, closed, reopened, cleared, seen };
        }, COMPONENT);

        expect(result.declared).toEqual({ hidden: false, attr: true });
        expect(result.closed.hidden).toBe(true);
        expect(result.reopened.hidden).toBe(false);
        expect(result.cleared.hidden).toBe(true);
        expect(result.seen).toEqual([
            { open: false, bubbles: true, composed: true },
            { open: true, bubbles: true, composed: true },
            { open: false, bubbles: true, composed: true }
        ]);
    });

test('duplicate option values toggle their own checkbox', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOptions([
            { value: 0, text: 'City' },
            { value: 0, text: 'City (copy)' },
            { value: 1, text: 'Country' }
        ]);
        document.body.appendChild(el);
        const items = Array.from(el.shadowRoot.querySelectorAll(
            'li:not([data-tick-all])'));
        const boxes = items.map((item) => item.querySelector('input'));
        boxes[1].click();
        const duplicate = {
            values: el.getCheckedValues(),
            first: { checked: boxes[0].checked,
                part: items[0].getAttribute('part') },
            second: { checked: boxes[1].checked,
                part: items[1].getAttribute('part') }
        };
        boxes[1].click();
        const cleared = el.getCheckedValues();
        el.remove();
        return { duplicate, cleared };
    }, COMPONENT);

    expect(result.duplicate).toEqual({
        values: ['0'],
        first: { checked: false, part: 'item' },
        second: { checked: true, part: 'item item-checked' }
    });
    expect(result.cleared).toEqual([]);
});

test('duplicate option values ignore a disabled sibling', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOptions([
            { value: 0, text: 'City', disabled: true },
            { value: 0, text: 'City (copy)' }
        ]);
        document.body.appendChild(el);
        const items = Array.from(el.shadowRoot.querySelectorAll(
            'li:not([data-tick-all])'));
        const boxes = items.map((item) => item.querySelector('input'));
        boxes[1].click();
        const state = {
            values: el.getCheckedValues(),
            disabledBox: boxes[0].disabled,
            first: items[0].getAttribute('part'),
            second: items[1].getAttribute('part')
        };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        values: ['0'],
        disabledBox: true,
        first: 'item',
        second: 'item item-checked'
    });
});

test('applies popover state to a nested slotted trigger control',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.innerHTML = '<span slot="trigger">' +
                '<button type="button" aria-label="Choose columns">' +
                '<img alt=""></button></span>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = el.shadowRoot;
            const wrapper = el.querySelector('span');
            const button = el.querySelector('button');
            const popup = sr.querySelector('[part="popover"]');
            const before = {
                wrapperPopup: wrapper.getAttribute('aria-haspopup'),
                wrapperExpanded: wrapper.getAttribute('aria-expanded'),
                buttonPopup: button.getAttribute('aria-haspopup'),
                buttonExpanded: button.getAttribute('aria-expanded'),
                popupLabel: popup.getAttribute('aria-label'),
                labelledby: popup.getAttribute('aria-labelledby')
            };

            button.click();
            const opened = {
                buttonExpanded: button.getAttribute('aria-expanded'),
                wrapperExpanded: wrapper.getAttribute('aria-expanded')
            };

            el.remove();
            const restored = {
                buttonPopup: button.getAttribute('aria-haspopup'),
                buttonExpanded: button.getAttribute('aria-expanded')
            };
            return { before, opened, restored };
        }, COMPONENT);

        expect(result.before).toEqual({
            wrapperPopup: null,
            wrapperExpanded: null,
            buttonPopup: 'dialog',
            buttonExpanded: 'false',
            popupLabel: 'Choose columns',
            labelledby: null
        });
        expect(result.opened).toEqual({
            buttonExpanded: 'true', wrapperExpanded: null
        });
        expect(result.restored).toEqual({
            buttonPopup: null, buttonExpanded: null
        });
    });

test('opening inside a shadow root focuses the first checkbox',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const outer = document.createElement('div');
            document.body.appendChild(outer);
            const root = outer.attachShadow({ mode: 'open' });
            const el = document.createElement('tf-cols-visibility');
            el.innerHTML = '<button type="button" slot="trigger">' +
                'Columns</button>';
            el.setOptions([
                { value: 0, text: 'City' },
                { value: 1, text: 'Country' }
            ]);
            root.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));

            const sr = el.shadowRoot;
            const trigger = el.querySelector('button');
            const first = sr.querySelector('li:not([data-tick-all]) input');
            sr.querySelector('[part="trigger"]');

            trigger.click();
            const opened = {
                focused: sr.activeElement === first,
                hidden: sr.querySelector('[part="popover"]').hidden
            };

            sr.querySelector('[part="close"]').click();
            const closed = {
                focused: root.activeElement === trigger,
                hidden: sr.querySelector('[part="popover"]').hidden
            };

            el.remove();
            outer.remove();
            return { opened, closed };
        }, COMPONENT);

        expect(result.opened).toEqual({ focused: true, hidden: false });
        expect(result.closed).toEqual({ focused: true, hidden: true });
    });

test('before-open-change fires before the popover visibility changes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.setOptions([{ value: 0, text: 'City' }]);
            document.body.appendChild(el);
            const popup = el.shadowRoot.querySelector('[part="popover"]');

            const seen = [];
            document.addEventListener('before-open-change', (event) => {
                seen.push({
                    name: 'before',
                    open: event.detail.open,
                    hidden: popup.hidden,
                    bubbles: event.bubbles,
                    composed: event.composed
                });
            });
            document.addEventListener('open-change', (event) => {
                seen.push({
                    name: 'after',
                    open: event.detail.open,
                    hidden: popup.hidden
                });
            });

            el.setOpen(true);
            el.setOpen(false);
            el.setOpen(false);
            el.remove();
            return seen;
        }, COMPONENT);

        expect(result).toEqual([
            { name: 'before', open: true, hidden: true,
                bubbles: true, composed: true },
            { name: 'after', open: true, hidden: false },
            { name: 'before', open: false, hidden: false,
                bubbles: true, composed: true },
            { name: 'after', open: false, hidden: true }
        ]);
    });

test('disabled blocks the triggers and the checkboxes', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setAttribute('enable-tick-all', '');
        el.innerHTML = '<button type="button" data-control ' +
            'slot="trigger">Columns</button>';
        el.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(el);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const sr = el.shadowRoot;
        const box = sr.querySelector('li:not([data-tick-all]) input');

        el.setAttribute('disabled', '');
        const disabled = {
            trigger: sr.querySelector('[part="trigger"]').disabled,
            close: sr.querySelector('[part="close"]').disabled,
            box: box.disabled,
            tickAll: sr.querySelector('[data-tick-all="true"] input')
                .disabled
        };
        el.querySelector('[data-control]').click();
        const blocked = !el.hasAttribute('open');
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        const unchanged = el.getCheckedValues().length === 0;

        el.removeAttribute('disabled');
        el.querySelector('[data-control]').click();
        const opened = el.hasAttribute('open');
        el.remove();
        return { disabled, blocked, unchanged, opened };
    }, COMPONENT);

    expect(result.disabled).toEqual({
        trigger: true, close: true, box: true, tickAll: true
    });
    expect(result.blocked).toBe(true);
    expect(result.unchanged).toBe(true);
    expect(result.opened).toBe(true);
});

test('setOpen does not open while disabled', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(el);
        const sr = el.shadowRoot;
        const popup = sr.querySelector('[part="popover"]');
        const trigger = sr.querySelector('[part="trigger"]');

        el.setAttribute('disabled', '');
        el.setOpen(true);
        const blocked = {
            open: el.hasAttribute('open'),
            hidden: popup.hidden,
            expanded: trigger.getAttribute('aria-expanded')
        };

        el.removeAttribute('disabled');
        el.setOpen(true);
        const opened = el.hasAttribute('open');

        el.setAttribute('disabled', '');
        el.setOpen(false);
        const closed = {
            open: el.hasAttribute('open'),
            hidden: popup.hidden
        };
        el.remove();
        return { blocked, opened, closed };
    }, COMPONENT);

    expect(result.blocked).toEqual({
        open: false, hidden: true, expanded: 'false'
    });
    expect(result.opened).toBe(true);
    expect(result.closed).toEqual({ open: false, hidden: true });
});

test('selection-change ignores unknown and disabled checkboxes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-cols-visibility');
            el.setOptions([
                { value: 0, text: 'City' },
                { value: 1, text: 'Country', disabled: true }
            ]);
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const boxes = sr.querySelectorAll('li:not([data-tick-all]) input');
            const seen = [];
            document.addEventListener('selection-change',
                (event) => seen.push(event.detail.value));

            sr.querySelector('[part="list"]').dispatchEvent(
                new Event('change', { bubbles: true }));
            boxes[1].checked = true;
            boxes[1].dispatchEvent(new Event('change', { bubbles: true }));
            const stray = document.createElement('input');
            stray.type = 'checkbox';
            stray.checked = true;
            sr.querySelector('[part="list"]').appendChild(stray);
            stray.dispatchEvent(new Event('change', { bubbles: true }));
            const values = el.getCheckedValues();
            el.remove();
            return { seen, values };
        }, COMPONENT);

        expect(result).toEqual({ seen: [], values: [] });
    });

test('the close control closes the popover', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(el);
        el.setOpen(true);
        const opened = el.hasAttribute('open');
        el.shadowRoot.querySelector('[part="close"]').click();
        const state = {
            opened,
            closed: !el.hasAttribute('open'),
            hidden: el.shadowRoot.querySelector('[part="popover"]').hidden
        };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({ opened: true, closed: true, hidden: true });
});

test('keeps state independent between instances', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const a = document.createElement('tf-cols-visibility');
        const b = document.createElement('tf-cols-visibility');
        a.setOptions([{ value: 0, text: 'City', checked: true }]);
        b.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(a);
        document.body.appendChild(b);
        a.setOpen(true);
        const state = {
            aOpen: a.hasAttribute('open'),
            bOpen: b.hasAttribute('open'),
            aValues: a.getCheckedValues(),
            bValues: b.getCheckedValues()
        };
        a.remove();
        b.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        aOpen: true, bOpen: false, aValues: ['0'], bValues: []
    });
});

test('removing and re-appending an open element keeps its state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const host = document.createElement('div');
            document.body.appendChild(host);
            const el = document.createElement('tf-cols-visibility');
            host.appendChild(el);
            el.setOpen(true);
            el.remove();
            host.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const state = {
                attr: el.hasAttribute('open'),
                hidden: el.shadowRoot.querySelector('[part="popover"]')
                    .hidden
            };
            el.remove();
            host.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({ attr: true, hidden: false });
    });

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML =
                '<tf-cols-visibility trigger-text="Columns" open>' +
                '</tf-cols-visibility>';
            const before = document.querySelector('tf-cols-visibility');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-cols-visibility');
            const popup = el.shadowRoot.querySelector('[part="popover"]');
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
            text: 'Columns'
        });
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-cols-visibility');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-cols-visibility') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing definition', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        class Stub extends HTMLElement {}
        customElements.define('tf-cols-visibility', Stub);
        await import(component);
        return { kept: customElements.get('tf-cols-visibility') === Stub };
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

test('exposes ::part() styling hooks for the popover', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOptions([{ value: 0, text: 'City', checked: true }]);
        document.body.appendChild(el);
        const style = document.createElement('style');
        style.textContent =
            'tf-cols-visibility::part(trigger) { color: rgb(1, 2, 3); }' +
            'tf-cols-visibility::part(popover) { color: rgb(9, 8, 7); }' +
            'tf-cols-visibility::part(item-checked) {' +
            ' color: rgb(4, 5, 6); }';
        document.head.appendChild(style);
        const sr = el.shadowRoot;
        const colorOf = (part) => getComputedStyle(
            sr.querySelector(`[part~="${part}"]`)).color;
        const state = {
            trigger: colorOf('trigger'),
            popover: colorOf('popover'),
            checked: colorOf('item-checked')
        };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        trigger: 'rgb(1, 2, 3)',
        popover: 'rgb(9, 8, 7)',
        checked: 'rgb(4, 5, 6)'
    });
});

// The shipped extension stylesheet styles the parts (#1215): the trigger
// reproduces `a.colVis`, the popover reproduces `div.colVisCont`, the
// list reproduces `ul.cols_checklist` and its items, and the checked
// item carries `.cols_checklist_slc_item`.
test('shipped stylesheet styles the popover parts', async ({ page }) => {
    await page.goto(FIXTURE);
    await page.addStyleTag({
        url: '/dist/tablefilter/style/colsVisibility.css'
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

        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'position:relative;width:600px;' +
            'font-family:Arial;font-size:13px;';
        document.body.appendChild(wrapper);

        const legacySpan = document.createElement('span');
        legacySpan.className = 'colVisSpan';
        const legacyBtn = document.createElement('a');
        legacyBtn.className = 'colVis';
        legacyBtn.href = 'javascript:;';
        legacyBtn.textContent = 'Columns';
        legacySpan.appendChild(legacyBtn);
        const legacyBox = document.createElement('div');
        legacyBox.className = 'colVisCont';
        legacyBox.style.display = 'block';
        const legacyIntro = document.createElement('p');
        legacyIntro.textContent = 'Hide: ';
        const legacyList = document.createElement('ul');
        legacyList.className = 'cols_checklist';
        const legacyItem = document.createElement('li');
        legacyItem.className = 'cols_checklist_item';
        const legacySlc = document.createElement('li');
        legacySlc.className = 'cols_checklist_item cols_checklist_slc_item';
        legacyList.append(legacyItem, legacySlc);
        legacyBox.append(legacyIntro, legacyList);
        legacySpan.appendChild(legacyBox);
        wrapper.appendChild(legacySpan);

        const el = document.createElement('tf-cols-visibility');
        el.className = 'colVisSpan';
        el.setText('Columns');
        el.setIntroText('Hide: ');
        el.setOptions([
            { value: 0, text: 'City' },
            { value: 1, text: 'Country', checked: true }
        ]);
        wrapper.appendChild(el);
        el.setOpen(true);
        await new Promise((resolve) => setTimeout(resolve, 0));

        const sr = el.shadowRoot;
        const popup = sr.querySelector('[part="popover"]');
        const items = sr.querySelectorAll('li:not([data-tick-all])');
        const POPUP_PROPS = ['position', 'width', 'backgroundColor',
            'borderTopWidth', 'borderTopColor', 'paddingTop', 'textAlign'];
        const TRIGGER_PROPS = ['display', 'paddingTop', 'paddingLeft',
            'verticalAlign'];
        const ARROW_PROPS = ['position', 'left', 'width',
            'height', 'borderBottomWidth', 'borderBottomColor',
            'marginLeft', 'pointerEvents'];
        const snapshot = {
            popup: style(popup, POPUP_PROPS),
            legacyBox: style(legacyBox, POPUP_PROPS),
            trigger: style(sr.querySelector('[part="trigger"]'),
                TRIGGER_PROPS),
            legacyBtn: style(legacyBtn, TRIGGER_PROPS),
            arrowOuter: style(sr.querySelector('[part="arrow-outer"]'),
                ARROW_PROPS),
            legacyBefore: style(legacyBox, ARROW_PROPS, '::before'),
            arrowInner: style(sr.querySelector('[part="arrow-inner"]'),
                ARROW_PROPS),
            legacyAfter: style(legacyBox, ARROW_PROPS, '::after'),
            intro: style(sr.querySelector('[part="intro"]'),
                ['marginTop', 'marginBottom']),
            legacyIntro: style(legacyIntro, ['marginTop', 'marginBottom']),
            list: style(sr.querySelector('[part="list"]'),
                ['paddingLeft', 'marginTop', 'listStyleType']),
            legacyList: style(legacyList,
                ['paddingLeft', 'marginTop', 'listStyleType']),
            item: style(items[0], ['paddingTop', 'backgroundColor']),
            legacyItem: style(legacyItem,
                ['paddingTop', 'backgroundColor']),
            checked: style(items[1], ['backgroundColor', 'color']),
            legacyChecked: style(legacySlc, ['backgroundColor', 'color']),
            checkbox: style(items[0].querySelector('input'),
                ['verticalAlign', 'marginTop']),
            popupZ: getComputedStyle(popup).zIndex
        };
        el.remove();
        wrapper.remove();
        return snapshot;
    }, COMPONENT);

    expect(result.popup).toEqual(result.legacyBox);
    expect(result.popup.width).toBe('250px');
    expect(result.trigger).toEqual(result.legacyBtn);
    expect(result.arrowOuter).toEqual(result.legacyBefore);
    expect(result.arrowInner).toEqual(result.legacyAfter);
    expect(result.intro).toEqual(result.legacyIntro);
    expect(result.list).toEqual(result.legacyList);
    expect(result.item).toEqual(result.legacyItem);
    expect(result.checked).toEqual(result.legacyChecked);
    expect(result.checkbox.verticalAlign).toBe('middle');
    expect(result.popupZ).toBe('10000');
});

// Scans the labelled trigger closed, the labelled popover open, and the
// tick-all state.
test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-cols-visibility-scope';
        document.body.appendChild(scope);

        const closed = document.createElement('tf-cols-visibility');
        closed.setText('Columns');
        closed.setLabel('Columns visibility manager');
        closed.setIntroText('Hide: ');
        closed.setCloseText('Close');
        closed.setOptions([
            { value: 0, text: 'City' }, { value: 1, text: 'Country' }
        ]);
        scope.appendChild(closed);

        const open = document.createElement('tf-cols-visibility');
        open.setAttribute('enable-tick-all', '');
        open.setTickAllText('Select all:');
        open.setText('Columns');
        open.setLabel('Columns visibility manager');
        open.setPopoverLabel('Visible columns');
        open.setIntroText('Hide: ');
        open.setCloseText('Close');
        open.setOptions([
            { value: 0, text: 'City', checked: true },
            { value: 1, text: 'Country' }
        ]);
        open.setAttribute('open', '');
        scope.appendChild(open);
    }, COMPONENT);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-cols-visibility',
        { include: '#tf-cols-visibility-scope' }
    );

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});

test('names the popover from an img trigger element', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.innerHTML = '<img slot="trigger" alt="Columns icon">';
        document.body.appendChild(el);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const label = el.shadowRoot.querySelector('[part="popover"]')
            .getAttribute('aria-label');
        el.remove();
        return label;
    }, COMPONENT);

    expect(result).toBe('Columns icon');
});

test('normalizes null and incomplete option entries', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        document.body.appendChild(el);
        el.setOptions([null, { text: 'City' }, undefined]);
        const items = el.shadowRoot
            .querySelectorAll('li:not([data-tick-all])');
        const state = Array.from(items).map((item) => ({
            value: item.querySelector('input').value,
            text: item.querySelector('[part="item-text"]').textContent
        }));
        el.setCheckedValues(null);
        const values = el.getCheckedValues();
        el.remove();
        return { state, values };
    }, COMPONENT);

    expect(result.values).toEqual([]);
    expect(result.state).toEqual([
        { value: '', text: '' },
        { value: '', text: 'City' },
        { value: '', text: '' }
    ]);
});

test('options created while disabled render disabled', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setAttribute('disabled', '');
        el.setOptions([{ value: 0, text: 'City' }]);
        document.body.appendChild(el);
        const box = el.shadowRoot
            .querySelector('li:not([data-tick-all]) input');
        const disabled = box.disabled;
        el.remove();
        return disabled;
    }, COMPONENT);

    expect(result).toBe(true);
});

test('open set while detached applies on connect', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-cols-visibility');
        el.setOpen(true);
        const beforeConnect = el.shadowRoot
            .querySelector('[part="popover"]').hidden;
        document.body.appendChild(el);
        const afterConnect = el.shadowRoot
            .querySelector('[part="popover"]').hidden;
        el.remove();
        return { beforeConnect, afterConnect };
    }, COMPONENT);

    expect(result).toEqual({ beforeConnect: true, afterConnect: false });
});
