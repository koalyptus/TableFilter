// Gate for <tf-dropdown>: the element registers an open shadow root
// exposing a native <select> that carries the platform combobox
// semantics and keyboard behaviour. The select carries the legacy
// `.flt` / `select.flt_multi` look from the shipped stylesheet
// (#1204). Per the theming model (--tf-* custom properties +
// ::part()), it ships structure and hooks only: no invented classes
// and no baked-in presentational CSS. Fails CI on regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-dropdown.js';

// Document order, matching the shadow template.
const PARTS = ['select'];

test('registers an open shadow root exposing the select part',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-dropdown'));
            const observed = customElements.get('tf-dropdown')
                .observedAttributes;
            const el = document.createElement('tf-dropdown');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const select = sr.querySelector('[part="select"]');
            return {
                defined,
                observed,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                selectTag: select.tagName.toLowerCase(),
                label: select.getAttribute('aria-label'),
                multiple: select.multiple,
                disabled: select.disabled,
                title: select.title,
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE')
            };
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.observed).toEqual([
            'accessible-label', 'multiple', 'disabled', 'tooltip', 'col'
        ]);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(PARTS);
        expect(result.selectTag).toBe('select');
        expect(result.label).toBeNull();
        expect(result.multiple).toBe(false);
        expect(result.disabled).toBe(false);
        expect(result.title).toBe('');
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
    });

test('renders the accessible name from accessible-label and setLabel()',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-dropdown');
            el.setAttribute('accessible-label', 'Country');
            document.body.appendChild(el);
            const select = el.shadowRoot.querySelector('[part="select"]');
            const read = () => select.getAttribute('aria-label');

            const fromAttribute = read();
            el.setAttribute('accessible-label', '');
            const cleared = read();
            el.setLabel('City');
            const fromSetter = {
                attribute: el.getAttribute('accessible-label'),
                label: read()
            };
            el.setLabel(null);
            const nulled = {
                attribute: el.getAttribute('accessible-label'),
                label: read()
            };
            el.setLabel(42);
            const numeric = read();

            return { fromAttribute, cleared, fromSetter, nulled, numeric };
        }, COMPONENT);

        expect(result.fromAttribute).toBe('Country');
        expect(result.cleared).toBeNull();
        expect(result.fromSetter).toEqual({
            attribute: 'City', label: 'City'
        });
        expect(result.nulled).toEqual({ attribute: '', label: null });
        expect(result.numeric).toBe('42');
    });

test('renders option entries from primitives and objects',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-dropdown');
            document.body.appendChild(el);
            el.setOptions([
                { value: '', text: 'Clear', hidden: true },
                'Sydney',
                { value: 'perth', text: 'Perth', disabled: true },
                { value: 42, selected: true },
                { value: null, text: null },
                null,
                undefined,
                { text: '<b>Paris</b>' }
            ]);
            const select = el.shadowRoot.querySelector('[part="select"]');
            const options = Array.from(select.querySelectorAll('option'));
            return {
                options: options.map((o) => ({
                    value: o.value,
                    text: o.textContent,
                    disabled: o.disabled,
                    selected: o.selected,
                    hidden: o.hidden
                })),
                markup: Boolean(options[7].querySelector('b')),
                value: el.value,
                selected: el.getSelectedValues()
            };
        }, COMPONENT);

        expect(result.options).toEqual([
            { value: '', text: 'Clear', disabled: false,
                selected: false, hidden: true },
            { value: 'Sydney', text: 'Sydney', disabled: false,
                selected: false, hidden: false },
            { value: 'perth', text: 'Perth', disabled: true,
                selected: false, hidden: false },
            { value: '42', text: '42', disabled: false,
                selected: true, hidden: false },
            { value: '', text: '', disabled: false,
                selected: false, hidden: false },
            { value: '', text: '', disabled: false,
                selected: false, hidden: false },
            { value: '', text: '', disabled: false,
                selected: false, hidden: false },
            { value: '', text: '<b>Paris</b>', disabled: false,
                selected: false, hidden: false }
        ]);
        // Option text renders as textContent: markup stays literal.
        expect(result.markup).toBe(false);
        expect(result.value).toBe('42');
        expect(result.selected).toEqual(['42']);
    });

test('setOptions() replaces the list and clears a non-array argument',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-dropdown');
            document.body.appendChild(el);
            const count = () => el.shadowRoot
                .querySelector('[part="select"]').querySelectorAll('option')
                .length;

            el.setOptions(['a', 'b']);
            const rendered = count();
            el.setOptions(['c']);
            const replaced = {
                count: count(),
                values: el.getSelectedValues(),
                value: el.value
            };
            el.setOptions('c');
            const fromString = count();
            el.setOptions(null);
            const fromNull = count();

            return { rendered, replaced, fromString, fromNull };
        }, COMPONENT);

        expect(result.rendered).toBe(2);
        expect(result.replaced).toEqual({
            count: 1, values: ['c'], value: 'c'
        });
        expect(result.fromString).toBe(0);
        expect(result.fromNull).toBe(0);
    });

test('setSelectedValues() and getSelectedValues() round-trip a multiple',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-dropdown');
            el.setAttribute('multiple', '');
            document.body.appendChild(el);
            el.setOptions(['a', 'b', 'c', '42']);

            let changes = 0;
            el.addEventListener('selection-change', () => { changes++; });

            el.setSelectedValues(['c', 'missing', 'a', 42]);
            const selected = el.getSelectedValues();
            const optionFlags = Array.from(el.options)
                .map((o) => o.selected);
            const hostSelected = Array.from(el.selectedOptions)
                .map((o) => o.value);

            el.setSelectedValues([]);
            const cleared = el.getSelectedValues();
            el.setSelectedValues(null);
            const nulled = el.getSelectedValues();
            el.setSelectedValues('a');
            const fromString = el.getSelectedValues();

            return {
                selected, optionFlags, hostSelected, cleared, nulled,
                fromString, changes
            };
        }, COMPONENT);

        expect(result.selected).toEqual(['a', 'c', '42']);
        expect(result.optionFlags).toEqual([true, false, true, true]);
        expect(result.hostSelected).toEqual(['a', 'c', '42']);
        expect(result.cleared).toEqual([]);
        expect(result.nulled).toEqual([]);
        expect(result.fromString).toEqual([]);
        expect(result.changes).toBe(0);
    });

test('value and multiple properties delegate to the select',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-dropdown');
            document.body.appendChild(el);
            el.setOptions(['a', 'b', 'c']);
            const select = el.shadowRoot.querySelector('[part="select"]');

            el.value = 'b';
            const written = { host: el.value, select: select.value };
            el.value = 'missing';
            const missing = {
                host: el.value,
                index: select.selectedIndex
            };

            el.multiple = true;
            const multiOn = {
                host: el.multiple,
                attribute: el.hasAttribute('multiple'),
                select: select.multiple
            };
            el.setSelectedValues(['a', 'c']);
            el.multiple = false;
            const multiOff = {
                host: el.multiple,
                attribute: el.hasAttribute('multiple'),
                select: select.multiple,
                values: el.getSelectedValues()
            };

            return { written, missing, multiOn, multiOff };
        }, COMPONENT);

        expect(result.written).toEqual({ host: 'b', select: 'b' });
        expect(result.missing).toEqual({ host: '', index: -1 });
        expect(result.multiOn).toEqual({
            host: true, attribute: true, select: true
        });
        expect(result.multiOff).toEqual({
            host: false, attribute: false, select: false, values: ['a']
        });
    });

test('disabled and tooltip render onto the select', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-dropdown');
        el.setAttribute('tooltip', 'Pick a country');
        document.body.appendChild(el);
        el.setOptions(['a']);
        const select = el.shadowRoot.querySelector('[part="select"]');

        const enabled = {
            host: el.disabled,
            select: select.disabled,
            title: select.title
        };
        el.disabled = true;
        const disabled = {
            host: el.disabled,
            attribute: el.hasAttribute('disabled'),
            select: select.disabled
        };
        el.disabled = false;
        const reenabled = { host: el.disabled, select: select.disabled };
        el.removeAttribute('tooltip');
        const noTooltip = select.title;
        el.setAttribute('disabled', '');
        const fromAttribute = select.disabled;

        return { enabled, disabled, reenabled, noTooltip, fromAttribute };
    }, COMPONENT);

    expect(result.enabled).toEqual({
        host: false, select: false, title: 'Pick a country'
    });
    expect(result.disabled).toEqual({
        host: true, attribute: true, select: true
    });
    expect(result.reenabled).toEqual({ host: false, select: false });
    expect(result.noTooltip).toBe('');
    expect(result.fromAttribute).toBe(true);
});

test('focus() moves focus into the shadow select', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-dropdown');
        el.setAttribute('accessible-label', 'Country');
        document.body.appendChild(el);
        el.setOptions(['a', 'b']);

        el.focus();
        const select = el.shadowRoot.querySelector('[part="select"]');
        return {
            hostActive: el.shadowRoot.activeElement === select,
            documentActiveTag: document.activeElement &&
                document.activeElement.tagName
        };
    }, COMPONENT);

    expect(result.hostActive).toBe(true);
    expect(result.documentActiveTag).toBe('TF-DROPDOWN');
});

test('dispatches selection-change across the shadow boundary',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-dropdown');
            el.setAttribute('multiple', '');
            document.body.appendChild(el);
            el.setOptions(['a', 'b', 'c']);

            let onHost = null;
            let onDocument = null;
            let composed = null;
            el.addEventListener('selection-change', (e) => {
                onHost = e.detail;
                composed = e.composed;
            });
            document.addEventListener('selection-change', (e) => {
                onDocument = e.detail;
            });

            el.setOptions(['a', 'b', 'c']);
            el.setSelectedValues(['a']);
            const programmatic = onHost;

            const select = el.shadowRoot.querySelector('[part="select"]');
            select.selectedIndex = 1;
            select.dispatchEvent(new Event('change'));
            const single = { onHost, onDocument, composed, programmatic };

            select.selectedIndex = -1;
            select.options[0].selected = true;
            select.options[2].selected = true;
            select.dispatchEvent(new Event('change'));

            return { single, multiple: onHost, document: onDocument };
        }, COMPONENT);

        // Programmatic renders do not dispatch; a native change does,
        // and the composed relay reaches document listeners.
        expect(result.single.programmatic).toBeNull();
        expect(result.single.onHost).toEqual({
            values: ['b'], value: 'b'
        });
        expect(result.single.onDocument).toEqual({
            values: ['b'], value: 'b'
        });
        expect(result.single.composed).toBe(true);
        expect(result.multiple).toEqual({
            values: ['a', 'c'], value: 'a'
        });
    });

test('two elements keep independent state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const first = document.createElement('tf-dropdown');
        const second = document.createElement('tf-dropdown');
        document.body.appendChild(first);
        document.body.appendChild(second);
        first.setOptions(['a', 'b']);
        second.setOptions(['x', 'y']);
        first.value = 'b';
        second.setOptions(['z']);

        return {
            firstValue: first.value,
            firstCount: first.options.length,
            secondCount: second.options.length,
            distinct: first.shadowRoot.querySelector('[part="select"]') !==
                second.shadowRoot.querySelector('[part="select"]')
        };
    }, COMPONENT);

    expect(result).toEqual({
        firstValue: 'b',
        firstCount: 2,
        secondCount: 1,
        distinct: true
    });
});

test('ignores a missing render target', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-dropdown');
        document.body.appendChild(el);
        el.setOptions(['a']);
        let error = null;
        try {
            // missing select: the update guard no-ops
            const orphan = document.createElement('tf-dropdown');
            orphan._select = null;
            orphan._update();
        } catch (err) {
            error = err.message;
        }
        return { error, values: el.getSelectedValues() };
    }, COMPONENT);

    expect(result).toEqual({ error: null, values: ['a'] });
});

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML = `
                <tf-dropdown accessible-label="Country" multiple
                    tooltip="Pick one"></tf-dropdown>`;
            const before = document.querySelector('tf-dropdown');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-dropdown');
            const select = el.shadowRoot.querySelector('[part="select"]');
            el.setOptions(['a', 'b']);
            return {
                upgradedBefore,
                upgradedAfter: Boolean(el.shadowRoot),
                label: select.getAttribute('aria-label'),
                multiple: select.multiple,
                title: select.title,
                count: select.querySelectorAll('option').length
            };
        }, COMPONENT);

        expect(result).toEqual({
            upgradedBefore: false,
            upgradedAfter: true,
            label: 'Country',
            multiple: true,
            title: 'Pick one',
            count: 2
        });
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-dropdown');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-dropdown') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing tf-dropdown definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            class Stub extends HTMLElement {}
            customElements.define('tf-dropdown', Stub);
            await import(component);
            return { kept: customElements.get('tf-dropdown') === Stub };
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

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-dropdown');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-dropdown::part(select) { color: rgb(1, 2, 3); }
        `;
        document.head.appendChild(style);

        return {
            color: getComputedStyle(
                el.shadowRoot.querySelector('[part=select]')).color
        };
    }, COMPONENT);

    expect(result.color).toBe('rgb(1, 2, 3)');
});

// The shipped stylesheet reaches the select part (#1204): the part
// carries the legacy `.flt` declarations.
test('shipped stylesheet styles the select part like .flt',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addStyleTag({
            url: '/dist/tablefilter/style/tablefilter.css'
        });

        const result = await page.evaluate(async (component) => {
            await import(component);

            const legacy = document.createElement('select');
            legacy.className = 'flt';
            legacy.innerHTML = '<option>a</option>';
            document.body.appendChild(legacy);

            const el = document.createElement('tf-dropdown');
            el.className = 'flt';
            el.setOptions([{ value: '', text: 'Clear' }, 'a']);
            document.body.appendChild(el);

            const style = (node, props) => {
                const computed = getComputedStyle(node);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };
            const PROPS = ['display', 'height', 'marginTop',
                'marginRight', 'marginBottom', 'marginLeft',
                'paddingTop', 'paddingRight', 'paddingBottom',
                'paddingLeft', 'borderTopWidth', 'borderTopStyle',
                'borderTopColor', 'backgroundColor', 'color',
                'verticalAlign', 'borderTopLeftRadius', 'boxSizing',
                'fontSize'];
            const sr = el.shadowRoot;
            const elementSelect = sr.querySelector('[part="select"]');

            const focused = {};
            legacy.focus();
            focused.legacyBorder = getComputedStyle(legacy).borderTopColor;
            focused.legacyShadow = getComputedStyle(legacy).boxShadow;
            elementSelect.focus();
            focused.elementBorder =
                getComputedStyle(elementSelect).borderTopColor;
            focused.elementShadow =
                getComputedStyle(elementSelect).boxShadow;
            elementSelect.blur();

            return {
                element: style(elementSelect, PROPS),
                legacy: style(legacy, PROPS),
                hostBorderWidth: getComputedStyle(el).borderTopWidth,
                hostHeight: getComputedStyle(el).height,
                focused
            };
        }, COMPONENT);

        expect(result.element).toEqual(result.legacy);
        expect(result.hostBorderWidth).toBe('0px');
        expect(result.focused.elementBorder)
            .toBe(result.focused.legacyBorder);
        expect(result.focused.elementShadow)
            .toBe(result.focused.legacyShadow);
    });

// The multiple variant carries the `select.flt_multi` box.
test('shipped stylesheet styles the select part like select.flt_multi',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addStyleTag({
            url: '/dist/tablefilter/style/tablefilter.css'
        });

        const result = await page.evaluate(async (component) => {
            await import(component);

            const legacy = document.createElement('select');
            legacy.className = 'flt_multi';
            legacy.multiple = true;
            legacy.innerHTML = '<option>a</option>';
            document.body.appendChild(legacy);

            const el = document.createElement('tf-dropdown');
            el.className = 'my_multi';
            el.setAttribute('multiple', '');
            el.setOptions(['a']);
            document.body.appendChild(el);

            const style = (node, props) => {
                const computed = getComputedStyle(node);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };
            const PROPS = ['display', 'height', 'marginTop',
                'marginRight', 'marginBottom', 'marginLeft',
                'paddingTop', 'paddingRight', 'paddingBottom',
                'paddingLeft', 'borderTopWidth', 'borderTopStyle',
                'borderTopColor', 'backgroundColor', 'color',
                'verticalAlign', 'borderTopLeftRadius', 'boxSizing',
                'fontSize'];
            const sr = el.shadowRoot;
            const elementOption = sr.querySelector('[part="option"]');
            return {
                element: style(sr.querySelector('[part="select"]'), PROPS),
                legacy: style(legacy, PROPS),
                hostBorderWidth: getComputedStyle(el).borderTopWidth,
                optionPart: elementOption &&
                    elementOption.getAttribute('part'),
                elementOption: style(elementOption,
                    ['paddingTop', 'paddingBottom']),
                legacyOption: style(legacy.querySelector('option'),
                    ['paddingTop', 'paddingBottom'])
            };
        }, COMPONENT);

        expect(result.element).toEqual(result.legacy);
        expect(result.hostBorderWidth).toBe('0px');
        expect(result.optionPart).toBe('option');
        expect(result.elementOption).toEqual(result.legacyOption);
    });

// Each shipped theme recolours the part border with its `.flt`
// colour, for both the single and multiple variants (#1204).
test('shipped themes keep the select part on the legacy colours',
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

                const legacySingle = document.createElement('select');
                legacySingle.className = 'flt';
                legacySingle.innerHTML = '<option>a</option>';
                document.body.appendChild(legacySingle);

                const legacyMulti = document.createElement('select');
                legacyMulti.className = 'flt_multi';
                legacyMulti.multiple = true;
                legacyMulti.innerHTML = '<option>a</option>';
                document.body.appendChild(legacyMulti);

                const single = document.createElement('tf-dropdown');
                single.className = 'flt';
                single.setOptions(['a']);
                document.body.appendChild(single);

                const multi = document.createElement('tf-dropdown');
                multi.className = 'my_multi';
                multi.setAttribute('multiple', '');
                multi.setOptions(['a']);
                document.body.appendChild(multi);

                const partColor = (host) => getComputedStyle(
                    host.shadowRoot.querySelector('[part="select"]'))
                    .borderTopColor;
                return {
                    single: partColor(single),
                    legacySingle:
                        getComputedStyle(legacySingle).borderTopColor,
                    multi: partColor(multi),
                    legacyMulti:
                        getComputedStyle(legacyMulti).borderTopColor,
                    hostBorderWidth:
                        getComputedStyle(single).borderTopWidth
                };
            }, COMPONENT);

            expect(result.single, theme).toBe(result.legacySingle);
            expect(result.multi, theme).toBe(result.legacyMulti);
            expect(result.hostBorderWidth, theme).toBe('0px');
        }
    });

// Keyboard: the native select owns focus, arrow-key movement and
// type-ahead, so focusing the host lands on the select and an arrow
// pick dispatches selection-change.
test('keyboard interaction changes the selection', async ({ page }) => {
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-dropdown');
        el.id = 'kbd-dropdown';
        el.setAttribute('accessible-label', 'Country');
        document.body.appendChild(el);
        el.setOptions(['', 'a', 'b']);
        el.value = '';
        window.__kbdDetail = null;
        el.addEventListener('selection-change', (e) => {
            window.__kbdDetail = e.detail;
        });
        el.focus();
    }, COMPONENT);

    await page.keyboard.press('ArrowDown');

    const result = await page.evaluate(() => {
        const el = document.getElementById('kbd-dropdown');
        const select = el.shadowRoot.querySelector('[part="select"]');
        return {
            focused: el.shadowRoot.activeElement === select,
            value: el.value,
            detail: window.__kbdDetail
        };
    });

    expect(result.focused).toBe(true);
    expect(result.value).toBe('a');
    expect(result.detail).toEqual({ values: ['a'], value: 'a' });
});

test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-dropdown-scope';
        document.body.appendChild(scope);

        const single = document.createElement('tf-dropdown');
        single.setAttribute('accessible-label', 'Country');
        scope.appendChild(single);
        single.setOptions([
            { value: '', text: 'Clear' }, 'Australia', 'France'
        ]);

        const multi = document.createElement('tf-dropdown');
        multi.setAttribute('accessible-label', 'Cities');
        multi.setAttribute('multiple', '');
        multi.setAttribute('tooltip',
            'Use Ctrl/Cmd key for multiple selections');
        scope.appendChild(multi);
        multi.setOptions(['Paris', 'Perth', 'Sydney']);
        multi.setSelectedValues(['Paris']);
    }, COMPONENT);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-dropdown',
        { include: '#tf-dropdown-scope' }
    );

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});
