// Component gate (#911): the <tf-clear-button> element registers an
// open shadow root exposing a semantic button via the `button` part,
// with an accessible name and native keyboard activation. Per the
// theming model (--tf-* custom properties + ::part()), it ships
// structure and hooks only: no invented classes and no baked-in
// presentational CSS. The ClearButton bridge (#912) is a separate
// ticket. Fails CI on regression.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-clear-button.js';

test('registers an open shadow root exposing the button part',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-clear-button'));
            const el = document.createElement('tf-clear-button');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const button = sr ? sr.querySelector('button') : null;
            return {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                hasButton: Boolean(button),
                type: button && button.getAttribute('type'),
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE')
            };
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(['button']);
        expect(result.hasButton).toBe(true);
        expect(result.type).toBe('button');
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
    });

test('renders an accessible name from attributes and text content',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-clear-button');
            el.setAttribute('accessible-label', 'Clear filters');
            document.body.appendChild(el);
            const button = el.shadowRoot.querySelector('button');

            const fromLabel = button.getAttribute('aria-label');

            el.removeAttribute('accessible-label');
            el.setAttribute('text', 'Clear');
            const fromText = button.textContent;

            return { fromLabel, fromText };
        }, COMPONENT);

        expect(result.fromLabel).toBe('Clear filters');
        expect(result.fromText).toBe('Clear');
    });

test('setLabel() and setText() update the button', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-clear-button');
        document.body.appendChild(el);
        const button = () => el.shadowRoot.querySelector('button');

        el.setLabel('Reset');
        const label = button().getAttribute('aria-label');
        el.setText('Clear all');
        const text = button().textContent;
        el.setLabel(null);
        el.setText(null);
        const cleared = {
            label: button().getAttribute('aria-label'),
            text: button().textContent
        };

        return { label, text, cleared };
    }, COMPONENT);

    expect(result.label).toBe('Reset');
    expect(result.text).toBe('Clear all');
    expect(result.cleared).toEqual({ label: null, text: '' });
});

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-clear-button');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-clear-button::part(button) { color: rgb(1, 2, 3); }
        `;
        document.head.appendChild(style);

        const button = el.shadowRoot.querySelector('button');
        return getComputedStyle(button).color;
    }, COMPONENT);

    expect(result).toBe('rgb(1, 2, 3)');
});

test('disabled attribute is reflected onto the button', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-clear-button');
        document.body.appendChild(el);
        const button = () => el.shadowRoot.querySelector('button');

        const initial = button().hasAttribute('disabled');
        el.setAttribute('disabled', '');
        const set = button().hasAttribute('disabled');
        el.removeAttribute('disabled');
        const removed = button().hasAttribute('disabled');

        return { initial, set, removed };
    }, COMPONENT);

    expect(result.initial).toBe(false);
    expect(result.set).toBe(true);
    expect(result.removed).toBe(false);
});

test('tolerates a shadow root without the button part', async ({ page }) => {
    await page.goto(FIXTURE);

    const error = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-clear-button');
        document.body.appendChild(el);
        el._button = null;
        try {
            el._update();
            return null;
        } catch (err) {
            return err.message;
        }
    }, COMPONENT);

    expect(error).toBeNull();
});

// The shipped stylesheet reaches the clear-button part (#1079): the
// no-text part reproduces `input.reset` and the text part reproduces
// `a.reset` inside the grid toolbar, with no consumer CSS beyond the
// shipped stylesheet. Each theme stylesheet is loaded alongside the base
// so the icon image, width, and hover rules are covered per theme.
test('shipped stylesheet styles the clear-button part in both modes',
    async ({ page }) => {
        const themes = ['default', 'mytheme', 'skyblue', 'transparent'];

        const readStyles = (selector, props) => page.evaluate(
            ([sel, props]) => {
                const node = document.querySelector(sel);
                const button = node.shadowRoot ?
                    node.shadowRoot.querySelector('button') : node;
                const computed = getComputedStyle(button);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            },
            [selector, props]
        );

        const ICON_PROPS = ['display', 'width', 'height', 'borderTopWidth',
            'padding', 'backgroundImage', 'verticalAlign', 'backgroundColor'];
        const TEXT_PROPS = ['fontWeight', 'lineHeight', 'padding',
            'borderTopWidth', 'backgroundColor', 'color', 'cursor',
            'textDecoration', 'fontFamily', 'fontSize'];

        for (const theme of themes) {
            await page.goto(FIXTURE);
            await page.addStyleTag({
                url: '/dist/tablefilter/style/tablefilter.css'
            });
            await page.addStyleTag({
                url: `/dist/tablefilter/style/themes/${theme}/${theme}.css`
            });

            await page.evaluate(async (component) => {
                await import(component);

                const grd = document.createElement('div');
                grd.className = 'grd_inf';
                document.body.appendChild(grd);

                const legacyIcon = document.createElement('input');
                legacyIcon.className = 'reset';
                legacyIcon.id = 'legacy-icon';
                grd.appendChild(legacyIcon);

                const legacyText = document.createElement('a');
                legacyText.className = 'reset';
                legacyText.id = 'legacy-text';
                legacyText.href = 'javascript:void(0);';
                legacyText.textContent = 'Clear';
                grd.appendChild(legacyText);

                const icon = document.createElement('tf-clear-button');
                icon.className = 'reset';
                icon.id = 'ce-icon';
                grd.appendChild(icon);

                const text = document.createElement('tf-clear-button');
                text.className = 'reset';
                text.id = 'ce-text';
                text.setAttribute('text', 'Clear');
                grd.appendChild(text);
            }, COMPONENT);

            expect(await readStyles('#ce-icon', ICON_PROPS), theme).
                toEqual(await readStyles('#legacy-icon', ICON_PROPS));
            expect(await readStyles('#ce-text', TEXT_PROPS), theme).
                toEqual(await readStyles('#legacy-text', TEXT_PROPS));

            await page.locator('#ce-icon').hover();
            const iconHover = await readStyles('#ce-icon',
                ['backgroundColor']);
            await page.locator('#legacy-icon').hover();
            const legacyIconHover = await readStyles('#legacy-icon',
                ['backgroundColor']);
            expect(iconHover, theme).toEqual(legacyIconHover);

            await page.locator('#ce-text').hover();
            const textHover = await readStyles('#ce-text',
                ['textDecoration']);
            await page.locator('#legacy-text').hover();
            const legacyTextHover = await readStyles('#legacy-text',
                ['textDecoration']);
            expect(textHover, theme).toEqual(legacyTextHover);
        }
    });
