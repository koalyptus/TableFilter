// Gate for <tf-sort-header> (#931, #932, #1132): the element registers an
// open shadow root exposing the header label outside the trigger and a
// single `<button type="button">` sort trigger containing a decorative icon.
// The button is the only tab stop; `accessible-label` overrides its
// accessible name, otherwise the `text` label names it.
// `sort-direction` sets `aria-sort` on the surrounding `<th>`. The sort
// extension bridge is tracked in #933. The parts are the styling surface
// (TF-COMPONENTS-CONVENTIONS.md §5).
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-sort-header.js';

// Document order, matching the shadow template.
const PARTS = ['label', 'text', 'trigger', 'icon'];

test('registers an open shadow root exposing the trigger parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-sort-header'));
            const el = document.createElement('tf-sort-header');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const buttons = sr ? Array.from(sr.querySelectorAll('button'))
                : [];
            const trigger = sr && sr.querySelector('[part="trigger"]');
            const icon = sr && sr.querySelector('[part="icon"]');
            const label = sr && sr.querySelector('[part="label"]');
            const slot = sr && sr.querySelector('slot');
            return {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                buttonCount: buttons.length,
                triggerTag: trigger && trigger.tagName.toLowerCase(),
                triggerType: trigger && trigger.getAttribute('type'),
                triggerText: trigger && trigger.textContent.trim(),
                hasDefaultSlot: Boolean(slot) && !slot.hasAttribute('name'),
                labelContainsSlot: Boolean(label && slot &&
                    label.contains(slot)),
                triggerContainsSlot: Boolean(trigger && slot &&
                    trigger.contains(slot)),
                iconHidden: icon && icon.getAttribute('aria-hidden'),
                iconTabindex: icon && icon.getAttribute('tabindex'),
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE'),
                whitespaceTextNodes: Array.from(sr.childNodes)
                    .filter((n) => n.nodeType === Node.TEXT_NODE &&
                        n.textContent.trim() === '').length
            };
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(PARTS);
        expect(result.buttonCount).toBe(1);
        expect(result.triggerTag).toBe('button');
        expect(result.triggerType).toBe('button');
        expect(result.triggerText).toBe('↕');
        expect(result.hasDefaultSlot).toBe(true);
        expect(result.labelContainsSlot).toBe(true);
        expect(result.triggerContainsSlot).toBe(false);
        expect(result.iconHidden).toBe('true');
        expect(result.iconTabindex).toBeNull();
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
        expect(result.whitespaceTextNodes).toBe(0);
    });

// The trigger carries no `aria-label`, `aria-labelledby`, `title` or
// `aria-sort` until the matching attributes are set.
test('invents no accessible names and renders no aria-sort',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-sort-header');
            document.body.appendChild(el);
            const trigger = el.shadowRoot.querySelector('[part="trigger"]');
            return {
                ariaLabel: trigger.getAttribute('aria-label'),
                ariaLabelledby: trigger.getAttribute('aria-labelledby'),
                title: trigger.getAttribute('title'),
                ariaSort: trigger.getAttribute('aria-sort'),
                hostAriaSort: el.getAttribute('aria-sort'),
                text: trigger.textContent.trim()
            };
        }, COMPONENT);

        expect(result.ariaLabel).toBeNull();
        expect(result.ariaLabelledby).toBeNull();
        expect(result.title).toBeNull();
        expect(result.ariaSort).toBeNull();
        expect(result.hostAriaSort).toBeNull();
        expect(result.text).toBe('↕');
    });

test('sets aria-sort on the closest th from sort-direction',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const th = document.createElement('th');
            const el = document.createElement('tf-sort-header');
            th.appendChild(el);
            const tr = document.createElement('tr');
            tr.appendChild(th);
            const thead = document.createElement('thead');
            thead.appendChild(tr);
            const table = document.createElement('table');
            table.appendChild(thead);
            document.body.appendChild(table);

            const states = [];
            ['ascending', 'descending', 'none'].forEach((direction) => {
                el.setAttribute('sort-direction', direction);
                states.push({
                    direction,
                    ariaSort: th.getAttribute('aria-sort'),
                    host: el.getAttribute('aria-sort'),
                    trigger: el.shadowRoot.querySelector('[part="trigger"]')
                        .getAttribute('aria-sort'),
                    icon: el.shadowRoot.querySelector('[part="icon"]')
                        .textContent
                });
            });

            el.removeAttribute('sort-direction');
            return {
                states,
                cleared: th.getAttribute('aria-sort'),
                clearedIcon: el.shadowRoot.querySelector('[part="icon"]')
                    .textContent
            };
        }, COMPONENT);

        expect(result.states).toEqual([
            {
                direction: 'ascending', ariaSort: 'ascending',
                host: null, trigger: null, icon: '▲'
            },
            {
                direction: 'descending', ariaSort: 'descending',
                host: null, trigger: null, icon: '▼'
            },
            {
                direction: 'none', ariaSort: 'none',
                host: null, trigger: null, icon: '↕'
            }
        ]);
        expect(result.cleared).toBeNull();
        expect(result.clearedIcon).toBe('↕');
    });

test('setSortDirection() and getSortDirection() reflect valid values',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const th = document.createElement('th');
            const el = document.createElement('tf-sort-header');
            th.appendChild(el);
            const tr = document.createElement('tr');
            tr.appendChild(th);
            const thead = document.createElement('thead');
            thead.appendChild(tr);
            const table = document.createElement('table');
            table.appendChild(thead);
            document.body.appendChild(table);

            const state = () => ({
                attribute: el.getAttribute('sort-direction'),
                value: el.getSortDirection(),
                ariaSort: th.getAttribute('aria-sort')
            });

            el.setSortDirection('ASCENDING');
            const normalized = state();
            el.setSortDirection('descending');
            const descending = state();
            el.setSortDirection('sideways');
            const invalid = state();
            el.setSortDirection(null);
            const cleared = state();

            return { normalized, descending, invalid, cleared };
        }, COMPONENT);

        expect(result).toEqual({
            normalized: {
                attribute: 'ascending', value: 'ascending',
                ariaSort: 'ascending'
            },
            descending: {
                attribute: 'descending', value: 'descending',
                ariaSort: 'descending'
            },
            invalid: { attribute: null, value: null, ariaSort: null },
            cleared: { attribute: null, value: null, ariaSort: null }
        });
    });

test('restores aria-sort when the header leaves a column',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const th = document.createElement('th');
            const el = document.createElement('tf-sort-header');
            th.appendChild(el);
            const otherTh = document.createElement('th');
            otherTh.setAttribute('aria-sort', 'descending');
            const tr = document.createElement('tr');
            tr.appendChild(th);
            tr.appendChild(otherTh);
            const thead = document.createElement('thead');
            thead.appendChild(tr);
            const table = document.createElement('table');
            table.appendChild(thead);
            document.body.appendChild(table);

            el.setAttribute('sort-direction', 'ascending');
            const initial = {
                first: th.getAttribute('aria-sort'),
                second: otherTh.getAttribute('aria-sort')
            };

            el._sortTarget = otherTh;
            el._updateSortTarget();
            const retargeted = {
                first: th.getAttribute('aria-sort'),
                second: otherTh.getAttribute('aria-sort')
            };

            otherTh.appendChild(el);
            const moved = {
                first: th.getAttribute('aria-sort'),
                second: otherTh.getAttribute('aria-sort')
            };

            el.remove();
            return {
                initial,
                retargeted,
                moved,
                removed: {
                    first: th.getAttribute('aria-sort'),
                    second: otherTh.getAttribute('aria-sort')
                }
            };
        }, COMPONENT);

        expect(result).toEqual({
            initial: { first: 'ascending', second: 'descending' },
            retargeted: { first: 'ascending', second: 'descending' },
            moved: { first: null, second: 'ascending' },
            removed: { first: null, second: 'descending' }
        });
    });

test('two headers in one column keep the active aria-sort',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);

            const setup = () => {
                const th = document.createElement('th');
                const a = document.createElement('tf-sort-header');
                const b = document.createElement('tf-sort-header');
                th.appendChild(a);
                th.appendChild(b);
                const tr = document.createElement('tr');
                tr.appendChild(th);
                const thead = document.createElement('thead');
                thead.appendChild(tr);
                const table = document.createElement('table');
                table.appendChild(thead);
                document.body.appendChild(table);
                a.setAttribute('sort-direction', 'ascending');
                b.setAttribute('sort-direction', 'descending');
                return { th, a, b };
            };

            const removeAFirst = setup();
            removeAFirst.a.remove();
            const afterA = removeAFirst.th.getAttribute('aria-sort');
            removeAFirst.b.remove();
            const afterBothFromA = removeAFirst.th.getAttribute(
                'aria-sort');

            const removeBFirst = setup();
            removeBFirst.b.remove();
            const afterB = removeBFirst.th.getAttribute('aria-sort');
            removeBFirst.a.remove();
            const afterBothFromB = removeBFirst.th.getAttribute(
                'aria-sort');

            return { afterA, afterBothFromA, afterB, afterBothFromB };
        }, COMPONENT);

        expect(result).toEqual({
            afterA: 'descending',
            afterBothFromA: null,
            afterB: 'ascending',
            afterBothFromB: null
        });
    });

test('clearing or invalidating a direction restores an existing aria-sort',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const th = document.createElement('th');
            th.setAttribute('aria-sort', 'descending');
            const el = document.createElement('tf-sort-header');
            th.appendChild(el);
            const tr = document.createElement('tr');
            tr.appendChild(th);
            const thead = document.createElement('thead');
            thead.appendChild(tr);
            const table = document.createElement('table');
            table.appendChild(thead);
            document.body.appendChild(table);

            const state = () => ({
                attribute: el.getAttribute('sort-direction'),
                ariaSort: th.getAttribute('aria-sort')
            });

            el.setAttribute('sort-direction', 'ascending');
            const applied = state();
            el.setSortDirection('sideways');
            const invalid = state();
            el.setAttribute('sort-direction', 'none');
            const none = state();
            el.removeAttribute('sort-direction');
            const cleared = state();

            return { applied, invalid, none, cleared };
        }, COMPONENT);

        expect(result).toEqual({
            applied: { attribute: 'ascending', ariaSort: 'ascending' },
            invalid: { attribute: null, ariaSort: 'descending' },
            none: { attribute: 'none', ariaSort: 'none' },
            cleared: { attribute: null, ariaSort: 'descending' }
        });
    });

test('a shared column follows the most recently updated header',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const th = document.createElement('th');
            th.setAttribute('aria-sort', 'descending');
            const a = document.createElement('tf-sort-header');
            const b = document.createElement('tf-sort-header');
            th.appendChild(a);
            th.appendChild(b);
            const tr = document.createElement('tr');
            tr.appendChild(th);
            const thead = document.createElement('thead');
            thead.appendChild(tr);
            const table = document.createElement('table');
            table.appendChild(thead);
            document.body.appendChild(table);

            a.setAttribute('sort-direction', 'ascending');
            b.setAttribute('sort-direction', 'none');
            const second = th.getAttribute('aria-sort');
            a.setAttribute('sort-direction', 'descending');
            const updated = th.getAttribute('aria-sort');
            b.remove();
            const afterB = th.getAttribute('aria-sort');
            a.remove();
            const afterA = th.getAttribute('aria-sort');

            return { second, updated, afterB, afterA };
        }, COMPONENT);

        expect(result).toEqual({
            second: 'none',
            updated: 'descending',
            afterB: 'descending',
            afterA: 'descending'
        });
    });

test('applies a direction set outside a column when the header attaches',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-sort-header');
            document.body.appendChild(el);
            el.setSortDirection('descending');
            const outside = el.closest('th') === null;

            const th = document.createElement('th');
            const tr = document.createElement('tr');
            tr.appendChild(th);
            const thead = document.createElement('thead');
            thead.appendChild(tr);
            const table = document.createElement('table');
            table.appendChild(thead);
            document.body.appendChild(table);
            th.appendChild(el);
            const attached = th.getAttribute('aria-sort');

            el.remove();
            return { outside, attached, removed: th.getAttribute('aria-sort') };
        }, COMPONENT);

        expect(result).toEqual({
            outside: true,
            attached: 'descending',
            removed: null
        });
    });

test('renders accessible names from attributes when set',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-sort-header');
            el.setAttribute('accessible-label', 'Sort by destination');
            document.body.appendChild(el);
            const trigger = el.shadowRoot.querySelector('[part="trigger"]');
            const set = trigger.getAttribute('aria-label');
            el.removeAttribute('accessible-label');
            return {
                set,
                removed: trigger.getAttribute('aria-label')
            };
        }, COMPONENT);

        expect(result.set).toBe('Sort by destination');
        expect(result.removed).toBeNull();
    });

test('renders the text attribute as text content', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-sort-header');
        el.setAttribute('text', 'Destination');
        document.body.appendChild(el);
        const text = el.shadowRoot.querySelector('[part="text"]');

        const label = text.textContent;
        el.setAttribute('text', '<b>Destination</b>');
        return {
            label,
            escaped: text.textContent,
            hasMarkup: text.children.length
        };
    }, COMPONENT);

    expect(result.label).toBe('Destination');
    expect(result.escaped).toBe('<b>Destination</b>');
    expect(result.hasMarkup).toBe(0);
});

test('projects header markup through the default slot',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-sort-header');
            el.innerHTML = '<span id="label">Destination</span>';
            document.body.appendChild(el);
            const slot = el.shadowRoot.querySelector('slot');
            const assigned = slot.assignedNodes();
            return {
                assigned: assigned.length,
                id: assigned[0] && assigned[0].id,
                projected: Boolean(
                    el.querySelector('#label').assignedSlot)
            };
        }, COMPONENT);

        expect(result.assigned).toBe(1);
        expect(result.id).toBe('label');
        expect(result.projected).toBe(true);
    });

// The `text` attribute and the default slot are two label sources: the
// projected content wins and the text part renders empty. Whitespace-only
// content counts as no content.
test('renders one label source, preferring projected content',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const textOf = (el) => el.shadowRoot
                .querySelector('[part="text"]').textContent;
            const lightTextOf = (el) => el.textContent.trim();

            const attributeOnly = document.createElement('tf-sort-header');
            attributeOnly.setAttribute('text', 'Destination');
            document.body.appendChild(attributeOnly);

            const projected = document.createElement('tf-sort-header');
            projected.setAttribute('text', 'Destination');
            projected.innerHTML = '<em>Destination</em>';
            document.body.appendChild(projected);

            const whitespace = document.createElement('tf-sort-header');
            whitespace.setAttribute('text', 'Country');
            whitespace.textContent = '   ';
            document.body.appendChild(whitespace);

            const textNode = document.createElement('tf-sort-header');
            textNode.textContent = 'Status';
            document.body.appendChild(textNode);

            const late = document.createElement('tf-sort-header');
            late.setAttribute('text', 'Region');
            document.body.appendChild(late);
            const beforeLate = textOf(late);
            late.appendChild(document.createElement('em')).textContent =
                'Region';
            await new Promise((resolve) => setTimeout(resolve, 0));
            const afterLate = textOf(late);

            return {
                attributeOnly: textOf(attributeOnly),
                projected: {
                    text: textOf(projected),
                    trigger: lightTextOf(projected)
                },
                whitespace: textOf(whitespace),
                textNode: lightTextOf(textNode),
                late: { beforeLate, afterLate }
            };
        }, COMPONENT);

        expect(result).toEqual({
            attributeOnly: 'Destination',
            projected: { text: '', trigger: 'Destination' },
            whitespace: 'Country',
            textNode: 'Status',
            late: { beforeLate: 'Region', afterLate: '' }
        });
    });

test('setText() and setLabel() update the trigger', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-sort-header');
        document.body.appendChild(el);
        const trigger = el.shadowRoot.querySelector('[part="trigger"]');
        const text = el.shadowRoot.querySelector('[part="text"]');

        el.setText('Country');
        el.setLabel('Sort by country');
        const set = {
            text: text.textContent,
            label: trigger.getAttribute('aria-label'),
            labelledby: trigger.getAttribute('aria-labelledby'),
            textAttr: el.getAttribute('text'),
            labelAttr: el.getAttribute('accessible-label')
        };

        el.setText('Country');
        el.setLabel(null);
        const fallback = {
            text: text.textContent,
            label: trigger.getAttribute('aria-label'),
            labelledby: trigger.getAttribute('aria-labelledby')
        };

        el.setText(null);
        el.setLabel(null);
        return {
            set,
            fallback,
            cleared: {
                text: text.textContent,
                label: trigger.getAttribute('aria-label'),
                labelledby: trigger.getAttribute('aria-labelledby')
            }
        };
    }, COMPONENT);

    expect(result.set).toEqual({
        text: 'Country',
        label: 'Sort by country',
        labelledby: null,
        textAttr: 'Country',
        labelAttr: 'Sort by country'
    });
    expect(result.fallback).toEqual({
        text: 'Country',
        label: 'Country',
        labelledby: null
    });
    expect(result.cleared).toEqual({
        text: '',
        label: null,
        labelledby: null
    });
});

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-sort-header');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-sort-header::part(label) { color: rgb(7, 8, 9); }
            tf-sort-header::part(trigger) { display: flex; }
            tf-sort-header::part(text) { color: rgb(4, 5, 6); }
            tf-sort-header::part(icon) { color: rgb(1, 2, 3); }
        `;
        document.head.appendChild(style);

        const sr = el.shadowRoot;
        return {
            labelColor: getComputedStyle(
                sr.querySelector('[part="label"]')).color,
            display: getComputedStyle(
                sr.querySelector('[part="trigger"]')).display,
            textColor: getComputedStyle(
                sr.querySelector('[part="text"]')).color,
            color: getComputedStyle(
                sr.querySelector('[part="icon"]')).color
        };
    }, COMPONENT);

    expect(result.labelColor).toBe('rgb(7, 8, 9)');
    expect(result.display).toBe('flex');
    expect(result.textColor).toBe('rgb(4, 5, 6)');
    expect(result.color).toBe('rgb(1, 2, 3)');
});

// The legacy sort extension listens for clicks on the `<th>`
// (src/extensions/sort/adapterSortabletable.js). A click on the shadow
// button is composed and retargets to the host.
test('click on the trigger bubbles out of the shadow root',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-sort-header');
            el.setAttribute('text', 'Destination');
            document.body.appendChild(el);

            const events = [];
            document.addEventListener('click', (evt) => {
                events.push({
                    target: evt.target.tagName.toLowerCase(),
                    composed: evt.composed
                });
            });
            el.shadowRoot.querySelector('[part="trigger"]').click();
            return events;
        }, COMPONENT);

        expect(result).toEqual([{ target: 'tf-sort-header', composed: true }]);
    });

test('Enter and Space activate the focused trigger', async ({ page }) => {
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-sort-header');
        el.setAttribute('text', 'Destination');
        document.body.appendChild(el);
        window.__clicks = 0;
        el.addEventListener('click', () => { window.__clicks++; });
        el.shadowRoot.querySelector('[part="trigger"]').focus();
    }, COMPONENT);

    await page.keyboard.press('Enter');
    const afterEnter = await page.evaluate(() => window.__clicks);
    await page.keyboard.press('Space');
    const afterSpace = await page.evaluate(() => window.__clicks);

    expect(afterEnter).toBe(1);
    expect(afterSpace).toBe(2);
});

test('two elements keep independent state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const a = document.createElement('tf-sort-header');
        const b = document.createElement('tf-sort-header');
        a.setText('Destination');
        a.setLabel('Sort by destination');
        b.setText('Country');
        document.body.appendChild(a);
        document.body.appendChild(b);

        const state = {
            aText: a.shadowRoot.querySelector('[part="text"]').textContent,
            bText: b.shadowRoot.querySelector('[part="text"]').textContent,
            aLabel: a.shadowRoot.querySelector('[part="trigger"]')
                .getAttribute('aria-label'),
            bLabel: b.shadowRoot.querySelector('[part="trigger"]')
                .getAttribute('aria-label'),
            distinct: a.shadowRoot !== b.shadowRoot
        };

        a.remove();
        b.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        aText: 'Destination',
        bText: 'Country',
        aLabel: 'Sort by destination',
        bLabel: 'Country',
        distinct: true
    });
});

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML = `
                <tf-sort-header text="Destination"
                    accessible-label="Sort by destination">
                </tf-sort-header>`;
            const before = document.querySelector('tf-sort-header');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-sort-header');
            return {
                upgradedBefore,
                upgradedAfter: Boolean(el.shadowRoot),
                text: el.shadowRoot.querySelector('[part="text"]')
                    .textContent,
                label: el.shadowRoot.querySelector('[part="trigger"]')
                    .getAttribute('aria-label')
            };
        }, COMPONENT);

        expect(result).toEqual({
            upgradedBefore: false,
            upgradedAfter: true,
            text: 'Destination',
            label: 'Sort by destination'
        });
    });

test('upgrades declarative sort-direction on a column header',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML = `
                <table><thead><tr><th scope="col">
                    <tf-sort-header text="Destination"
                        sort-direction="descending">
                    </tf-sort-header>
                </th></tr></thead></table>`;
            await import(component);
            const el = document.querySelector('tf-sort-header');
            return {
                direction: el.getSortDirection(),
                ariaSort: el.closest('th').getAttribute('aria-sort')
            };
        }, COMPONENT);

        expect(result).toEqual({
            direction: 'descending',
            ariaSort: 'descending'
        });
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-sort-header');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-sort-header') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing tf-sort-header definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            class Stub extends HTMLElement {}
            customElements.define('tf-sort-header', Stub);
            await import(component);
            return { kept: customElements.get('tf-sort-header') === Stub };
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

// The shipped stylesheet reaches the shadow parts (#1128): the trigger is a
// transparent 11px target, the icon carries the legacy `.sort-arrow` box and
// the up/down theme images, and the `inline-indicator` attribute keeps both
// in flow.
test('shipped stylesheet styles the trigger and icon parts',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addStyleTag({
            url: '/dist/tablefilter/style/tablefilter.css'
        });

        for (const image of ['upsimple.png', 'downsimple.png']) {
            const response = await page.request.get(
                '/dist/tablefilter/style/themes/' + image);
            expect(response.ok()).toBe(true);
        }

        const result = await page.evaluate(async (component) => {
            await import(component);

            const build = (parent) => {
                const th = document.createElement('th');
                const el = document.createElement('tf-sort-header');
                el.setAttribute('text', 'Country');
                th.appendChild(el);
                const tr = document.createElement('tr');
                tr.appendChild(th);
                const thead = document.createElement('thead');
                thead.appendChild(tr);
                const table = document.createElement('table');
                table.className = 'TF';
                table.appendChild(thead);
                parent.appendChild(table);
                return { el, table };
            };

            const scope = document.createElement('div');
            document.body.appendChild(scope);
            const { el } = build(scope);
            const trigger = el.shadowRoot.querySelector('[part="trigger"]');
            const icon = el.shadowRoot.querySelector('[part="icon"]');

            const read = () => {
                const triggerStyle = getComputedStyle(trigger);
                const iconStyle = getComputedStyle(icon);
                return {
                    iconDisplay: iconStyle.display,
                    iconWidth: iconStyle.width,
                    iconHeight: iconStyle.height,
                    iconPosition: iconStyle.position,
                    iconBackground: iconStyle.backgroundImage,
                    iconBackgroundPosition: iconStyle.backgroundPosition,
                    iconBackgroundRepeat: iconStyle.backgroundRepeat,
                    hostCursor: getComputedStyle(el).cursor,
                    triggerPosition: triggerStyle.position,
                    triggerWidth: triggerStyle.width,
                    triggerHeight: triggerStyle.height,
                    triggerBorder: triggerStyle.borderTopWidth,
                    triggerBackground: triggerStyle.backgroundColor
                };
            };

            el.removeAttribute('sort-direction');
            const none = read();
            el.setAttribute('sort-direction', 'ascending');
            const ascending = read();
            el.setAttribute('sort-direction', 'descending');
            const descending = read();

            const respScope = document.createElement('div');
            document.body.appendChild(respScope);
            const resp = build(respScope);
            resp.el.setAttribute('inline-indicator', '');
            resp.el.setAttribute('sort-direction', 'ascending');
            const respTrigger = resp.el.shadowRoot
                .querySelector('[part="trigger"]');
            const respIcon = resp.el.shadowRoot.querySelector('[part="icon"]');
            const responsive = {
                trigger: getComputedStyle(respTrigger).position,
                icon: getComputedStyle(respIcon).position
            };
            resp.el.removeAttribute('sort-direction');
            const responsiveUnsorted = {
                trigger: getComputedStyle(respTrigger).position,
                icon: getComputedStyle(respIcon).display
            };

            const grid = document.createElement('div');
            document.body.appendChild(grid);
            const gridCell = build(grid);
            gridCell.el.setAttribute('inline-indicator', '');
            gridCell.el.setAttribute('sort-direction', 'ascending');
            const gridLayout = {
                trigger: getComputedStyle(gridCell.el.shadowRoot
                    .querySelector('[part="trigger"]')).position,
                icon: getComputedStyle(gridCell.el.shadowRoot
                    .querySelector('[part="icon"]')).position
            };

            const classScope = document.createElement('div');
            classScope.className = 'grd_Cont';
            document.body.appendChild(classScope);
            const classCell = build(classScope);
            classCell.table.className = 'TF resp';
            classCell.el.setAttribute('sort-direction', 'ascending');
            const legacyClasses = {
                trigger: getComputedStyle(classCell.el.shadowRoot
                    .querySelector('[part="trigger"]')).position,
                icon: getComputedStyle(classCell.el.shadowRoot
                    .querySelector('[part="icon"]')).position
            };

            return {
                none, ascending, descending,
                responsive, responsiveUnsorted, gridLayout, legacyClasses
            };
        }, COMPONENT);

        expect(result.none.iconDisplay).toBe('none');
        expect(result.ascending.iconDisplay).toBe('block');
        expect(result.ascending.iconBackground)
            .toContain('themes/upsimple.png');
        expect(result.descending.iconDisplay).toBe('block');
        expect(result.descending.iconBackground)
            .toContain('themes/downsimple.png');

        ['ascending', 'descending'].forEach((direction) => {
            expect(result[direction].iconWidth).toBe('11px');
            expect(result[direction].iconHeight).toBe('11px');
            expect(result[direction].iconPosition).toBe('absolute');
            expect(result[direction].iconBackgroundPosition)
                .toBe('50% 50%');
            expect(result[direction].iconBackgroundRepeat).toBe('no-repeat');
            expect(result[direction].hostCursor).toBe('pointer');
            expect(result[direction].triggerPosition).toBe('absolute');
            expect(result[direction].triggerWidth).toBe('11px');
            expect(result[direction].triggerHeight).toBe('11px');
            expect(result[direction].triggerBorder).toBe('0px');
            expect(result[direction].triggerBackground)
                .toBe('rgba(0, 0, 0, 0)');
        });

        expect(result.responsive).toEqual({
            trigger: 'static', icon: 'static'
        });
        expect(result.responsiveUnsorted).toEqual({
            trigger: 'static', icon: 'none'
        });
        expect(result.gridLayout).toEqual({
            trigger: 'static', icon: 'static'
        });
        expect(result.legacyClasses).toEqual({
            trigger: 'absolute', icon: 'absolute'
        });
    });

// Both naming paths: the column label as content and `accessible-label`.
test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-sort-header-scope';
        scope.innerHTML = `
            <table>
                <thead><tr>
                    <th scope="col">
                        <tf-sort-header text="Destination"
                            sort-direction="ascending">
                        </tf-sort-header>
                    </th>
                    <th scope="col">
                        <tf-sort-header accessible-label="Sort by country">
                            <em>Country</em>
                        </tf-sort-header>
                    </th>
                </tr></thead>
                <tbody><tr><td>Sydney</td><td>Australia</td></tr></tbody>
            </table>`;
        document.body.appendChild(scope);
    }, COMPONENT);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-sort-header',
        { include: '#tf-sort-header-scope' }
    );

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});
