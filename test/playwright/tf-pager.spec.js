// Component gate (#923/#924): the <tf-pager> element registers an open
// shadow root exposing a `nav` landmark with four semantic buttons —
// first, prev, next and last — each via its own part and each with an
// accessible name — plus a page indicator and a selector that exposes the
// current page through its native selected state. Per the theming model
// (--tf-*
// custom properties + ::part()), it ships structure and hooks only: no
// invented classes and no baked-in presentational CSS. The
// results-per-page select (#925) and the Paging bridge (#926) are
// separate tickets. Fails CI on regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-pager.js';

// Document order, matching the shadow template. The indicator sits
// between prev and next (legacy markup order), and the default
// `selector-type` contributes its `page-select` control.
const PARTS = [
    'nav',
    'first', 'first-text',
    'prev', 'prev-text',
    'page-status', 'page-text', 'page-selector', 'page-select',
    'of-text', 'total-pages',
    'next', 'next-text',
    'last', 'last-text'
];

test('registers an open shadow root exposing the button parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-pager'));
            const el = document.createElement('tf-pager');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const buttons = sr ? Array.from(sr.querySelectorAll('button'))
                : [];
            return {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                buttonCount: buttons.length,
                allTypeButton: buttons.every(
                    (b) => b.getAttribute('type') === 'button'),
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE')
            };
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(PARTS);
        expect(result.buttonCount).toBe(4);
        expect(result.allTypeButton).toBe(true);
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
    });

// Accessible names are configurable, never invented: the legacy Paging
// titles come from config (btn_*_page_html/title, btn_*_page_text) and
// the bridge (#926) maps them, so the scaffold ships no defaults and
// only renders aria-label when the matching attribute is set. The page
// selector is the one exception and is covered separately: legacy names
// it nowhere, so the ROADMAP default is documented rather than invented.
test('invents no accessible names by default', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        const sr = el.shadowRoot;
        const hasLabel = (part) =>
            sr.querySelector(`[part="${part}"]`)
                .hasAttribute('aria-label');
        return {
            nav: hasLabel('nav'),
            first: hasLabel('first'),
            prev: hasLabel('prev'),
            next: hasLabel('next'),
            last: hasLabel('last')
        };
    }, COMPONENT);

    expect(result.nav).toBe(false);
    expect(result.first).toBe(false);
    expect(result.prev).toBe(false);
    expect(result.next).toBe(false);
    expect(result.last).toBe(false);
});

test('renders accessible names from attributes when set',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('accessible-label', 'Table pages');
            el.setAttribute('accessible-first-label', 'Go to first page');
            el.setAttribute('accessible-prev-label', 'Go to previous page');
            el.setAttribute('accessible-last-label', 'Go to last page');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const labelOf = (part) =>
                sr.querySelector(`[part="${part}"]`)
                    .getAttribute('aria-label');
            return {
                nav: labelOf('nav'),
                first: labelOf('first'),
                prev: labelOf('prev'),
                last: labelOf('last'),
                // Unset buttons stay unnamed rather than defaulted.
                next: labelOf('next')
            };
        }, COMPONENT);

        expect(result.nav).toBe('Table pages');
        expect(result.first).toBe('Go to first page');
        expect(result.prev).toBe('Go to previous page');
        expect(result.last).toBe('Go to last page');
        expect(result.next).toBeNull();
    });

test('removes the accessible name when the attribute is cleared',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('accessible-next-label', 'Go to next page');
            document.body.appendChild(el);
            const next = () => el.shadowRoot
                .querySelector('[part="next"]');

            const set = next().getAttribute('aria-label');
            el.removeAttribute('accessible-next-label');
            const removed = next().hasAttribute('aria-label');

            return { set, removed };
        }, COMPONENT);

        expect(result.set).toBe('Go to next page');
        expect(result.removed).toBe(false);
    });

test('projects markup through the per-button named slots',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.innerHTML = `
                <svg data-icon="first"></svg>
                <svg data-icon="next"></svg>
            `;
            el.querySelector('[data-icon=first]')
                .slot = 'first';
            el.querySelector('[data-icon=next]')
                .slot = 'next';
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const projectedOf = (part) => {
                const slot = sr.querySelector(`slot[name=${part}]`);
                return slot.assignedNodes()
                    .filter((n) => n.nodeType === Node.ELEMENT_NODE)
                    .map((n) => n.getAttribute('data-icon'));
            };
            return {
                first: projectedOf('first'),
                next: projectedOf('next'),
                prev: projectedOf('prev')
            };
        }, COMPONENT);

        expect(result.first).toEqual(['first']);
        expect(result.next).toEqual(['next']);
        expect(result.prev).toEqual([]);
    });

test('renders the *-text attributes as text content',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('first-text', '|<');
            el.setAttribute('next-text', '>');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const textOf = (part) =>
                sr.querySelector(`[part="${part}-text"]`).textContent;
            const first = textOf('first');
            const next = textOf('next');
            const prev = textOf('prev');

            // Empty by default so slotted markup is never doubled.
            el.removeAttribute('next-text');
            return { first, next, prev, cleared: textOf('next') };
        }, COMPONENT);

        expect(result.first).toBe('|<');
        expect(result.next).toBe('>');
        expect(result.prev).toBe('');
        expect(result.cleared).toBe('');
    });

test('setLabel() updates the landmark name', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        el.setLabel('Pages');
        const label = el.shadowRoot.querySelector('nav')
            .getAttribute('aria-label');
        el.setLabel(null);
        const cleared = el.shadowRoot.querySelector('nav')
            .getAttribute('aria-label');
        return { label, cleared };
    }, COMPONENT);

    expect(result.label).toBe('Pages');
    expect(result.cleared).toBeNull();
});

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-pager::part(nav) { display: flex; }
            tf-pager::part(next) { color: rgb(1, 2, 3); }
        `;
        document.head.appendChild(style);

        const sr = el.shadowRoot;
        return {
            display: getComputedStyle(sr.querySelector('nav')).display,
            color: getComputedStyle(sr.querySelector('[part=next]')).color
        };
    }, COMPONENT);

    expect(result.display).toBe('flex');
    expect(result.color).toBe('rgb(1, 2, 3)');
});

test('tolerates a shadow root without the nav part', async ({ page }) => {
    await page.goto(FIXTURE);

    const error = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        el._nav = null;
        try {
            el._update();
            return null;
        } catch (err) {
            return err.message;
        }
    }, COMPONENT);

    expect(error).toBeNull();
});

test('disabled attribute is reflected onto every button',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            document.body.appendChild(el);
            const buttons = () => Array.from(
                el.shadowRoot.querySelectorAll('button'));
            const allDisabled = () =>
                buttons().every((b) => b.hasAttribute('disabled'));

            const initial = allDisabled();
            el.setAttribute('disabled', '');
            const set = allDisabled();
            el.removeAttribute('disabled');
            const removed = allDisabled();

            return { initial, set, removed, count: buttons().length };
        }, COMPONENT);

        expect(result.count).toBe(4);
        expect(result.initial).toBe(false);
        expect(result.set).toBe(true);
        expect(result.removed).toBe(false);
    });

// Page-number state (#924): the selector exposes the current page through
// its selected option or input value. The indicator is a status container
// and carries no `aria-current`. Like the rest of the element it ships
// parts and no CSS class — the legacy keys
// (nb_pages_css_class, slc_css_class, inp_css_class) are themed through
// ::part(), applied to the host by the bridge (#926).
test('exposes the current page through the selector, not aria-current',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('page', '2');
            el.setTotalPages(5);
            el.setPages([
                { text: '1', value: '0' },
                { text: '2', value: '10' }
            ]);
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const status = sr.querySelector('[part="page-status"]');
            const select = sr.querySelector('[part="page-select"]');
            const nodes = Array.from(sr.querySelectorAll('*'));
            return {
                current: status.getAttribute('aria-current'),
                selected:
                    select.options[select.selectedIndex].textContent,
                text: sr.querySelector('[part="page-text"]').textContent,
                of: sr.querySelector('[part="of-text"]').textContent,
                total: sr.querySelector('[part="total-pages"]').textContent,
                // Between prev and next, matching the legacy order.
                index: Array.from(status.parentNode.children).indexOf(status),
                classless: nodes.every((n) => !n.hasAttribute('class'))
            };
        }, COMPONENT);

        expect(result.current).toBeNull();
        expect(result.selected).toBe('2');
        // Empty until page-text and of-text are configured.
        expect(result.text).toBe('');
        expect(result.of).toBe('');
        expect(result.total).toBe('5');
        expect(result.index).toBe(2);
        expect(result.classless).toBe(true);
    });

test('renders page state from the configured attributes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('page', '2');
            el.setAttribute('page-text', ' Page ');
            el.setAttribute('of-text', ' of ');
            el.setAttribute('total-pages', '7');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const text = sr.querySelector('[part="page-text"]').textContent;
            const of = sr.querySelector('[part="of-text"]').textContent;
            const total =
                sr.querySelector('[part="total-pages"]').textContent;

            el.removeAttribute('page-text');
            return {
                text, of, total,
                cleared: sr.querySelector('[part="page-text"]').textContent
            };
        }, COMPONENT);

        expect(result.text).toBe(' Page ');
        expect(result.of).toBe(' of ');
        expect(result.total).toBe('7');
        expect(result.cleared).toBe('');
    });

// The page count comes from `total-pages` alone. Legacy resolves it from
// `validRowsIndex` and `refRow`, so a `row-count` attribute has no
// effect on it.
test('renders the page count only from total-pages', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        el.setAttribute('row-count', '25');
        document.body.appendChild(el);
        const sr = el.shadowRoot;
        const total = () => sr.querySelector('[part="total-pages"]')
            .textContent;
        const options = () =>
            sr.querySelectorAll('[part="page-select"] option').length;

        const fromRows = total();
        const optionsFromRows = options();

        // A count supplied by the host renders as-is.
        el.setAttribute('total-pages', '4');
        const supplied = total();

        el.removeAttribute('total-pages');
        const cleared = total();

        return { fromRows, optionsFromRows, supplied, cleared };
    }, COMPONENT);

    expect(result.fromRows).toBe('');
    expect(result.optionsFromRows).toBe(0);
    expect(result.supplied).toBe('4');
    expect(result.cleared).toBe('');
});

test('renders the host-supplied page entries into the select',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('page', '2');
            document.body.appendChild(el);
            // Legacy option model: page number as text, start row as
            // value.
            el.setPages([
                { text: '1', value: '0' },
                { text: '2', value: '10' },
                { text: '3', value: '20' }
            ]);
            const sr = el.shadowRoot;
            const select = sr.querySelector('[part="page-select"]');
            const options = Array.from(select.querySelectorAll('option'));
            return {
                tagName: select.tagName.toLowerCase(),
                type: select.getAttribute('type'),
                count: options.length,
                texts: options.map((o) => o.textContent),
                values: options.map((o) => o.value),
                selectedIndex: select.selectedIndex
            };
        }, COMPONENT);

        expect(result.tagName).toBe('select');
        expect(result.type).toBeNull();
        expect(result.count).toBe(3);
        expect(result.texts).toEqual(['1', '2', '3']);
        expect(result.values).toEqual(['0', '10', '20']);
        expect(result.selectedIndex).toBe(1);
    });

test('renders no page options until the host supplies a list',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const count = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('total-pages', '3');
            el.setAttribute('page', '2');
            document.body.appendChild(el);

            return el.shadowRoot.querySelector('[part="page-select"]')
                .options.length;
        }, COMPONENT);

        expect(count).toBe(0);
    });

test('swaps the selector to a bounded number input when configured',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('total-pages', '3');
            el.setAttribute('page', '3');
            document.body.appendChild(el);
            const host = el.shadowRoot.querySelector('[part="page-selector"]');
            const before = host.firstElementChild.getAttribute('part');

            el.setAttribute('selector-type', 'input');
            const input = host.firstElementChild;
            const after = {
                part: input.getAttribute('part'),
                type: input.getAttribute('type'),
                min: input.getAttribute('min'),
                max: input.getAttribute('max'),
                value: input.value,
                // Exactly one control exists, so nothing is hidden
                // with a presentational attribute.
                children: host.children.length
            };

            return { before, after };
        }, COMPONENT);

        expect(result.before).toBe('page-select');
        expect(result.after.part).toBe('page-input');
        expect(result.after.type).toBe('number');
        expect(result.after.min).toBe('1');
        expect(result.after.max).toBe('3');
        expect(result.after.value).toBe('3');
        expect(result.after.children).toBe(1);
    });

// The page selector is the only accessible name that ships a default:
// legacy names it nowhere, so the value comes from the ROADMAP, and
// `accessible-selector-label` overrides it.
test('defaults the selector name and honours accessible-selector-label',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            document.body.appendChild(el);
            const name = () => el.shadowRoot
                .querySelector('[part="page-select"]')
                .getAttribute('aria-label');

            const initial = name();

            el.setAttribute('accessible-selector-label', 'Go to page');
            const overridden = name();

            // Absent falls back to the default rather than losing the name.
            el.removeAttribute('accessible-selector-label');
            const reverted = name();

            // An explicit empty value opts out entirely.
            el.setAttribute('accessible-selector-label', '');
            const optedOut = name();

            return { initial, overridden, reverted, optedOut };
        }, COMPONENT);

        expect(result.initial).toBe('Current page');
        expect(result.overridden).toBe('Go to page');
        expect(result.reverted).toBe('Current page');
        expect(result.optedOut).toBeNull();
    });

test('setPage() and setTotalPages() update the indicator state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            document.body.appendChild(el);
            el.setPages([
                { text: '1', value: '0' },
                { text: '2', value: '10' }
            ]);
            el.setTotalPages(2);
            el.setPage(2);
            const sr = el.shadowRoot;
            const select = sr.querySelector('[part="page-select"]');
            return {
                // Page 2 selected: visible text is the page number, the
                // value is the start row, as in the legacy select.
                selectedText:
                    select.options[select.selectedIndex].textContent,
                value: select.value,
                total: sr.querySelector('[part="total-pages"]').textContent
            };
        }, COMPONENT);

        expect(result.selectedText).toBe('2');
        expect(result.value).toBe('10');
        expect(result.total).toBe('2');
    });

test('exposes ::part() hooks for the page indicator', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-pager::part(page-status) { display: flex; }
            tf-pager::part(total-pages) { color: rgb(1, 2, 3); }
        `;
        document.head.appendChild(style);

        const sr = el.shadowRoot;
        return {
            display: getComputedStyle(
                sr.querySelector('[part="page-status"]')).display,
            color: getComputedStyle(
                sr.querySelector('[part="total-pages"]')).color
        };
    }, COMPONENT);

    expect(result.display).toBe('flex');
    expect(result.color).toBe('rgb(1, 2, 3)');
});

// Paging buttons (#926): the legacy `btns: false` config (`hasBtns`)
// guards only button creation in `Paging.initLegacy()`, leaving the
// four button spans empty. Here the `buttons` attribute hides the buttons.
test('buttons="false" hides the four buttons', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        const buttons = () => Array.from(
            el.shadowRoot.querySelectorAll('button'));
        const allHidden = () =>
            buttons().every((b) => b.hasAttribute('hidden'));

        const initial = allHidden();
        el.setAttribute('buttons', 'false');
        const set = allHidden();
        el.setAttribute('buttons', 'true');
        const restored = allHidden();

        return { initial, set, restored, count: buttons().length };
    }, COMPONENT);

    expect(result.count).toBe(4);
    expect(result.initial).toBe(false);
    expect(result.set).toBe(true);
    expect(result.restored).toBe(false);
});

// The `change` event of a shadow select is not composed, so the pick is
// relayed as a composed `page-change` carrying the page number
// (`_dispatchPageChange()` in `_syncSelector()`).
test('dispatches page-change from the page select', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        el.setAttribute('total-pages', '3');
        el.setPages([
            { text: '1', value: '0' },
            { text: '2', value: '10' },
            { text: '3', value: '20' }
        ]);
        document.body.appendChild(el);

        const seen = [];
        const composed = [];
        el.addEventListener('page-change', (event) => {
            seen.push(event.detail.page);
            composed.push(event.composed);
        });

        const select = el.shadowRoot.querySelector('[part="page-select"]');
        select.selectedIndex = 2;
        select.dispatchEvent(new Event('change', { bubbles: true }));

        return { seen, composed };
    }, COMPONENT);

    expect(result.seen).toEqual(['3']);
    expect(result.composed).toEqual([true]);
});

// The input variant relays Enter the same way via `_dispatchPageChange()`
// in the input branch of `_syncSelector()`.
test('dispatches page-change from the page input on Enter',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('total-pages', '5');
            el.setAttribute('selector-type', 'input');
            document.body.appendChild(el);

            const seen = [];
            el.addEventListener('page-change', (event) => {
                seen.push(event.detail.page);
            });

            const input = el.shadowRoot.querySelector('[part="page-input"]');
            input.value = '4';
            input.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter', bubbles: true, composed: true
            }));

            return { seen };
        }, COMPONENT);

        expect(result.seen).toEqual(['4']);
    });

// A pick that resolves to no page dispatches nothing: `page-change`
// carries a page number only.
test('dispatches no page-change when the pick resolves to no page',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('selector-type', 'input');
            document.body.appendChild(el);

            const seen = [];
            el.addEventListener('page-change', (event) => {
                seen.push(event.detail.page);
            });

            const input = el.shadowRoot.querySelector('[part="page-input"]');
            input.value = '';
            input.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter', bubbles: true, composed: true
            }));

            el.setAttribute('selector-type', 'select');
            const select = el.shadowRoot.querySelector('[part="page-select"]');
            select.dispatchEvent(new Event('change', { bubbles: true }));

            return { seen };
        }, COMPONENT);

        expect(result.seen).toEqual([]);
    });

// Component edge cases (#926): attribute toggling, selector switching,
// out-of-range page state and event propagation.
test('buttons attribute toggles the hidden state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        const hidden = () => Array.from(
            el.shadowRoot.querySelectorAll('button'))
            .map((b) => b.hasAttribute('hidden'));

        el.setAttribute('buttons', 'false');
        const off = hidden();
        el.setAttribute('buttons', 'true');
        const on = hidden();
        el.removeAttribute('buttons');
        const absent = hidden();
        el.setAttribute('buttons', '');
        const empty = hidden();

        return { off, on, absent, empty };
    }, COMPONENT);

    expect(result.off).toEqual([true, true, true, true]);
    expect(result.on).toEqual([false, false, false, false]);
    expect(result.absent).toEqual([false, false, false, false]);
    expect(result.empty).toEqual([false, false, false, false]);
});

test('switching selector-type keeps one control and the page state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('total-pages', '5');
            el.setAttribute('page', '3');
            el.setPages([1, 2, 3, 4, 5].map((n) => ({
                text: String(n), value: String((n - 1) * 5)
            })));
            document.body.appendChild(el);

            const shadow = (part) =>
                el.shadowRoot.querySelector(`[part="${part}"]`);
            const selector = () => shadow('page-selector');

            el.setAttribute('selector-type', 'input');
            const input = shadow('page-input');
            const first = {
                value: input.value,
                max: input.getAttribute('max'),
                children: selector().children.length
            };

            el.setAttribute('selector-type', 'select');
            const select = shadow('page-select');
            const second = {
                options: select.options.length,
                selected: select.selectedIndex,
                text: select.options[select.selectedIndex].textContent,
                children: selector().children.length
            };

            el.setAttribute('selector-type', 'input');
            const back = shadow('page-input');
            const third = {
                value: back.value,
                children: selector().children.length
            };

            el.remove();
            return { first, second, third };
        }, COMPONENT);

        expect(result.first).toEqual({
            value: '3', max: '5', children: 1
        });
        expect(result.second).toEqual({
            options: 5, selected: 2, text: '3', children: 1
        });
        expect(result.third).toEqual({ value: '3', children: 1 });
    });

test('setPage(null) and setTotalPages(null) clear the state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('selector-type', 'input');
            el.setAttribute('total-pages', '9');
            el.setPage(4);
            document.body.appendChild(el);

            const input = () =>
                el.shadowRoot.querySelector('[part="page-input"]');
            const total = () =>
                el.shadowRoot.querySelector('[part="total-pages"]');

            const before = {
                value: input().value,
                max: input().getAttribute('max')
            };

            el.setPage(null);
            const afterPage = {
                value: input().value,
                attr: el.getAttribute('page')
            };

            el.setTotalPages(null);
            const afterTotal = {
                max: input().hasAttribute('max'),
                text: total().textContent,
                attr: el.getAttribute('total-pages')
            };

            el.remove();
            return { before, afterPage, afterTotal };
        }, COMPONENT);

        expect(result.before).toEqual({ value: '4', max: '9' });
        expect(result.afterPage).toEqual({ value: '', attr: '' });
        expect(result.afterTotal).toEqual({
            max: false, text: '', attr: ''
        });
    });

test('out-of-range page state is rendered without clamping',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('total-pages', '2');
            el.setAttribute('page', '9');
            el.setPages([
                { text: '1', value: '0' },
                { text: '2', value: '5' }
            ]);
            document.body.appendChild(el);

            const shadow = (part) =>
                el.shadowRoot.querySelector(`[part="${part}"]`);
            const select = shadow('page-select');
            const fromSelect = {
                selected: select.selectedIndex,
                text: select.options[select.selectedIndex].textContent
            };

            el.setAttribute('selector-type', 'input');
            const input = shadow('page-input');
            const fromInput = {
                value: input.value,
                max: input.getAttribute('max')
            };

            el.remove();
            return { fromSelect, fromInput };
        }, COMPONENT);

        expect(result.fromSelect).toEqual({ selected: 0, text: '1' });
        expect(result.fromInput).toEqual({ value: '9', max: '2' });
    });

test('setPages handles empty, single and non-contiguous entries',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-pager');
            el.setAttribute('page', '2');
            document.body.appendChild(el);
            const select = () =>
                el.shadowRoot.querySelector('[part="page-select"]');
            const values = () => Array.from(select().options)
                .map((o) => o.value);

            el.setPages([]);
            const empty = select().options.length;

            el.setPages([{ text: '1', value: '0' }]);
            const single = values();

            el.setPages([
                { text: '1', value: '0' },
                { text: '2', value: '10' },
                { text: '3', value: '20' }
            ]);
            const sparse = {
                values: values(),
                selected: select().selectedIndex
            };

            el.setPages(null);
            const cleared = select().options.length;

            el.remove();
            return { empty, single, sparse, cleared };
        }, COMPONENT);

        expect(result.empty).toBe(0);
        expect(result.single).toEqual(['0']);
        expect(result.sparse).toEqual({
            values: ['0', '10', '20'], selected: 1
        });
        expect(result.cleared).toBe(0);
    });

test('page-change bubbles out of the shadow root', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        el.setAttribute('total-pages', '3');
        el.setPages([
            { text: '1', value: '0' },
            { text: '2', value: '5' },
            { text: '3', value: '10' }
        ]);
        document.body.appendChild(el);

        const seen = [];
        document.addEventListener('page-change', (event) => seen.push({
            page: event.detail.page,
            bubbles: event.bubbles,
            composed: event.composed
        }));

        const select =
            el.shadowRoot.querySelector('[part="page-select"]');
        select.selectedIndex = 1;
        select.dispatchEvent(new Event('change', { bubbles: true }));

        el.remove();
        return seen;
    }, COMPONENT);

    expect(result).toEqual([
        { page: '2', bubbles: true, composed: true }
    ]);
});

test('Enter in the input dispatches the raw value', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        el.setAttribute('selector-type', 'input');
        el.setAttribute('total-pages', '3');
        document.body.appendChild(el);

        const seen = [];
        el.addEventListener('page-change',
            (event) => seen.push(event.detail.page));

        const input =
            el.shadowRoot.querySelector('[part="page-input"]');
        const press = (value) => {
            input.value = value;
            input.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter', bubbles: true, composed: true
            }));
        };

        press('0');
        press('-1');
        press('2.5');
        press('abc');

        const state = { seen, sanitised: input.value };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result.seen).toEqual(['0', '-1', '2.5']);
    expect(result.sanitised).toBe('');
});

test('selector name defaults, overrides and opts out', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        const label = () => el.shadowRoot
            .querySelector('[part="page-select"]')
            .getAttribute('aria-label');

        const initial = label();
        el.setAttribute('accessible-selector-label', 'Pick a page');
        const overridden = label();
        el.setAttribute('accessible-selector-label', '');
        const optedOut = label();
        el.removeAttribute('accessible-selector-label');
        const restored = label();

        el.remove();
        return { initial, overridden, optedOut, restored };
    }, COMPONENT);

    expect(result).toEqual({
        initial: 'Current page',
        overridden: 'Pick a page',
        optedOut: null,
        restored: 'Current page'
    });
});

test('two elements keep independent state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const a = document.createElement('tf-pager');
        const b = document.createElement('tf-pager');
        a.setAttribute('page', '1');
        b.setAttribute('page', '1');
        a.setPages([
            { text: '1', value: '0' },
            { text: '2', value: '5' },
            { text: '3', value: '10' }
        ]);
        b.setPages([
            { text: '1', value: '0' },
            { text: '2', value: '5' }
        ]);
        document.body.appendChild(a);
        document.body.appendChild(b);

        const selectA =
            a.shadowRoot.querySelector('[part="page-select"]');
        selectA.selectedIndex = 2;
        selectA.dispatchEvent(new Event('change', { bubbles: true }));

        const selectB =
            b.shadowRoot.querySelector('[part="page-select"]');
        const state = {
            a: selectA.selectedIndex,
            b: selectB.selectedIndex,
            bOptions: selectB.options.length,
            distinct: selectA !== selectB
        };

        a.remove();
        b.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({
        a: 2, b: 0, bOptions: 2, distinct: true
    });
});

test('disabled can be removed again', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        const disabled = () => Array.from(
            el.shadowRoot.querySelectorAll('button'))
            .filter((b) => b.hasAttribute('disabled')).length;

        el.setAttribute('disabled', '');
        const on = disabled();
        el.removeAttribute('disabled');
        const off = disabled();

        el.remove();
        return { on, off };
    }, COMPONENT);

    expect(result.on).toBe(4);
    expect(result.off).toBe(0);
});

// #934 gate: scans the named landmark, both button-name paths, the select
// and input selectors, and the disabled/buttonless states.
test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    const mounted = await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-pager-scope';
        document.body.appendChild(scope);

        const pages = [1, 2, 3].map((n) => ({
            text: String(n), value: String(n - 1)
        }));

        const labelled = document.createElement('tf-pager');
        labelled.setAttribute('accessible-label', 'Labelled table pages');
        labelled.setAttribute('accessible-first-label', 'First page');
        labelled.setAttribute('accessible-prev-label', 'Previous page');
        labelled.setAttribute('accessible-next-label', 'Next page');
        labelled.setAttribute('accessible-last-label', 'Last page');
        labelled.setAttribute('page', '2');
        labelled.setAttribute('total-pages', '3');
        labelled.setPages(pages);
        scope.appendChild(labelled);

        const textNamed = document.createElement('tf-pager');
        textNamed.setAttribute('accessible-label', 'Text-named table pages');
        textNamed.setAttribute('first-text', 'First');
        textNamed.setAttribute('prev-text', 'Previous');
        textNamed.setAttribute('next-text', 'Next');
        textNamed.setAttribute('last-text', 'Last');
        textNamed.setAttribute('page', '1');
        textNamed.setAttribute('total-pages', '3');
        textNamed.setPages(pages);
        scope.appendChild(textNamed);

        const input = document.createElement('tf-pager');
        input.setAttribute('accessible-label', 'Table pages with input');
        input.setAttribute('selector-type', 'input');
        input.setAttribute('accessible-selector-label', 'Go to page');
        input.setAttribute('page', '3');
        input.setAttribute('total-pages', '3');
        input.setAttribute('buttons', 'false');
        input.setPages(pages);
        scope.appendChild(input);

        const disabled = document.createElement('tf-pager');
        disabled.setAttribute('accessible-label', 'Disabled table pages');
        disabled.setAttribute('accessible-first-label', 'First page');
        disabled.setAttribute('accessible-prev-label', 'Previous page');
        disabled.setAttribute('accessible-next-label', 'Next page');
        disabled.setAttribute('accessible-last-label', 'Last page');
        disabled.setAttribute('page', '1');
        disabled.setAttribute('total-pages', '3');
        disabled.setAttribute('disabled', '');
        disabled.setPages(pages);
        scope.appendChild(disabled);

        return Array.from(scope.querySelectorAll('tf-pager'))
            .filter((pager) => pager.shadowRoot).length;
    }, COMPONENT);

    expect(mounted).toBe(4);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-pager',
        { include: '#tf-pager-scope' }
    );

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});

// The shipped stylesheet reaches the pager parts (#1080): the nav lays the
// controls out on the legacy line, the buttons take the `input.pgInp` box,
// the selector takes `select.pgSlc` / `input.pgNbInp`, and the indicator
// text takes the `span.nbpg` spacing.
test('shipped stylesheet styles the pager parts', async ({ page }) => {
    await page.goto(FIXTURE);
    await page.addStyleTag({
        url: '/dist/tablefilter/style/tablefilter.css'
    });

    const result = await page.evaluate(async (component) => {
        await import(component);

        // The legacy markup initLegacy() renders with `enable_icons: false`:
        // classless `<span>` wrappers around the button inputs.
        const legacy = document.createElement('div');
        legacy.innerHTML =
            '<span><input type="button" class="pgInp" value="|<"></span>' +
            '<span><input type="button" class="pgInp" value="<"></span>' +
            '<span class="nbpg"> Page </span>' +
            '<select class="pgSlc"><option>1</option></select>' +
            '<span class="nbpg"> of </span>' +
            '<span class="nbpg"> 2 </span>' +
            '<span><input type="button" class="pgInp" value=">"></span>' +
            '<span><input type="button" class="pgInp" value=">|"></span>';
        document.body.appendChild(legacy);

        const el = document.createElement('tf-pager');
        el.setAttribute('first-text', '|<');
        el.setAttribute('prev-text', '<');
        el.setAttribute('next-text', '>');
        el.setAttribute('last-text', '>|');
        el.setAttribute('page-text', ' Page ');
        el.setAttribute('of-text', ' of ');
        el.setAttribute('total-pages', '2');
        el.setPages([{ text: '1', value: '0' }]);
        document.body.appendChild(el);

        const inputEl = document.createElement('tf-pager');
        inputEl.setAttribute('selector-type', 'input');
        inputEl.setPages([{ text: '1', value: '0' }]);
        document.body.appendChild(inputEl);

        const legacyInput = document.createElement('input');
        legacyInput.className = 'pgNbInp';
        document.body.appendChild(legacyInput);

        const style = (node, props) => {
            const computed = getComputedStyle(node);
            return props.reduce((out, prop) => {
                out[prop] = computed[prop];
                return out;
            }, {});
        };

        const BUTTON_PROPS = ['height', 'width', 'margin', 'borderTopWidth',
            'backgroundColor', 'fontWeight', 'verticalAlign'];
        const SELECT_PROPS = ['height', 'margin', 'borderTopWidth',
            'borderTopStyle', 'borderTopColor', 'backgroundColor',
            'verticalAlign'];
        const INPUT_PROPS = ['height', 'width', 'margin', 'borderTopWidth',
            'backgroundColor', 'verticalAlign'];

        const inputPart = inputEl.shadowRoot
            .querySelector('[part="page-input"]');

        const sr = el.shadowRoot;
        const legacySpans = legacy.querySelectorAll('span.nbpg');
        const legacyButtons = legacy.querySelectorAll('input.pgInp');
        const legacySelect = legacy.querySelector('select.pgSlc');
        const elementSelect = sr.querySelector('[part="page-select"]');
        const gap = (left, right) => right.getBoundingClientRect().left -
            left.getBoundingClientRect().right;
        // Legacy renders the page count as `' ' + nbPages + ' '`, so the
        // surrounding spaces widen the span. The part renders the bare count
        // and reproduces the spaces as horizontal margins.
        const advance = (node) => {
            const rect = node.getBoundingClientRect();
            const computed = getComputedStyle(node);
            return rect.width + parseFloat(computed.marginLeft) +
                parseFloat(computed.marginRight);
        };

        return {
            element: {
                nav: style(sr.querySelector('nav'),
                    ['display', 'alignItems', 'verticalAlign']),
                button: style(sr.querySelector('[part="first"]'),
                    BUTTON_PROPS),
                select: style(elementSelect, SELECT_PROPS),
                pageText: style(sr.querySelector('[part="page-text"]'),
                    ['padding']),
                total: style(sr.querySelector('[part="total-pages"]'),
                    ['padding'])
            },
            legacy: {
                button: style(legacyButtons[0], BUTTON_PROPS),
                select: style(legacySelect, SELECT_PROPS),
                pageText: style(legacySpans[0], ['padding']),
                total: style(legacySpans[2], ['padding'])
            },
            input: style(inputPart, INPUT_PROPS),
            inputAppearance: getComputedStyle(inputPart).appearance,
            legacyInput: style(legacyInput, INPUT_PROPS),
            totalWidth: {
                element: advance(sr.querySelector('[part="total-pages"]')),
                legacy: advance(legacySpans[2])
            },
            gaps: {
                element: {
                    pageText: gap(sr.querySelector('[part="prev"]'),
                        elementSelect),
                    indicator: gap(elementSelect,
                        sr.querySelector('[part="next"]'))
                },
                legacy: {
                    pageText: gap(legacyButtons[1], legacySelect),
                    indicator: gap(legacySelect, legacyButtons[2])
                }
            }
        };
    }, COMPONENT);

    expect(result.element.nav).toEqual({
        display: 'inline-flex',
        alignItems: 'center',
        verticalAlign: 'middle'
    });
    expect(result.element.button).toEqual(result.legacy.button);
    expect(result.element.select).toEqual(result.legacy.select);
    expect(result.element.pageText).toEqual(result.legacy.pageText);
    expect(result.element.total).toEqual(result.legacy.total);
    expect(result.totalWidth.element)
        .toBeCloseTo(result.totalWidth.legacy, 1);
    expect(result.input).toEqual(result.legacyInput);
    expect(result.inputAppearance).toBe('textfield');
    expect(result.gaps.element.pageText)
        .toBeCloseTo(result.gaps.legacy.pageText, 1);
    expect(result.gaps.element.indicator)
        .toBeCloseTo(result.gaps.legacy.indicator, 1);
});

// A bare <tf-pager> defaults to the legacy theme icon buttons: the
// shipped stylesheet paints a GIF on each part, and setting that button's
// `*-text` attribute switches it to the text look.
test('shipped stylesheet paints the default icon buttons',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addStyleTag({
            url: '/dist/tablefilter/style/tablefilter.css'
        });

        const result = await page.evaluate(async (component) => {
            await import(component);

            const icon = document.createElement('tf-pager');
            document.body.appendChild(icon);

            const text = document.createElement('tf-pager');
            text.setAttribute('next-text', '>');
            document.body.appendChild(text);

            const part = (el, name) =>
                el.shadowRoot.querySelector(`[part="${name}"]`);
            const background = (el, name) =>
                getComputedStyle(part(el, name)).backgroundImage;

            return {
                icons: ['first', 'prev', 'next', 'last'].reduce(
                    (out, name) => {
                        out[name] = background(icon, name);
                        return out;
                    }, {}),
                textBackground: background(text, 'next'),
                text: part(text, 'next').textContent.trim()
            };
        }, COMPONENT);

        expect(result.icons.first).toContain('btn_first_page.gif');
        expect(result.icons.prev).toContain('btn_previous_page.gif');
        expect(result.icons.next).toContain('btn_next_page.gif');
        expect(result.icons.last).toContain('btn_last_page.gif');
        expect(result.textBackground).toBe('none');
        expect(result.text).toBe('>');
    });

// A theme loaded after the base stylesheet overrides the icon images on
// the parts, the same way it overrides `.nextPage` on the legacy input.
test('a theme overrides the pager icon images', async ({ page }) => {
    await page.goto(FIXTURE);
    await page.addStyleTag({
        url: '/dist/tablefilter/style/tablefilter.css'
    });
    await page.addStyleTag({
        url: '/dist/tablefilter/style/themes/default/default.css'
    });

    const background = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-pager');
        document.body.appendChild(el);
        return getComputedStyle(
            el.shadowRoot.querySelector('[part="next"]')).backgroundImage;
    }, COMPONENT);

    expect(background).toContain('themes/default/images/btn_next_page.gif');
});


