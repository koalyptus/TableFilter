// Component gates (#905 scaffold, #906 live region): the <tf-status>
// element registers an open shadow root exposing the `label`/`message`
// parts and renders the `text`/`message` attributes statically, and its
// host connects as a polite ARIA status region. Per the theming model
// (--tf-* custom properties + ::part()), it ships structure and hooks
// only: no invented classes and no baked-in presentational CSS. The
// StatusBar bridge (#907) is a separate ticket. Fails CI on regression.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-status.js';

test('registers an open shadow root exposing the label/message parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-status'));
            const el = document.createElement('tf-status');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            return {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                leakedToLightDom: el.querySelector('[part=label]') !== null,
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE')
            };
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(['label', 'message']);
        expect(result.leakedToLightDom).toBe(false);
        // The component ships no classes and no presentational styles;
        // themes style the parts via --tf-* tokens and ::part().
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
    });

test('renders the text and message attributes into the shadow parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-status');
            el.setAttribute('text', 'Rows:');
            el.setAttribute('message', '1 176');
            document.body.appendChild(el);

            const sr = el.shadowRoot;
            const read = () => ({
                label: sr.querySelector('[part=label]').textContent,
                message: sr.querySelector('[part=message]').textContent
            });
            const initial = read();

            el.setAttribute('message', '42');
            const updated = read();

            el.removeAttribute('text');
            const cleared = read();

            return { initial, updated, cleared };
        }, COMPONENT);

        expect(result.initial).toEqual({ label: 'Rows:', message: '1 176' });
        expect(result.updated).toEqual({ label: 'Rows:', message: '42' });
        expect(result.cleared).toEqual({ label: '', message: '42' });
    });

test('setMessage() sets and clears the rendered message',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-status');
            document.body.appendChild(el);
            const msg = () =>
                el.shadowRoot.querySelector('[part=message]').textContent;

            el.setMessage('Filtering...');
            const set = msg();
            el.setMessage('');
            const empty = msg();
            el.setMessage();
            const missing = msg();
            // A falsy non-string must render, not be dropped.
            el.setMessage(0);
            const zero = msg();

            return { set, empty, missing, zero };
        }, COMPONENT);

        expect(result.set).toBe('Filtering...');
        expect(result.empty).toBe('');
        expect(result.missing).toBe('');
        expect(result.zero).toBe('0');
    });

// #1012: legacy StatusBar injected messages with innerHTML
// (`msgContainer.innerHTML = t`), so configured messages may contain
// markup. The message part must render it as HTML; the `text` label
// stays text (legacy used a text node for `text`). Exercises the real
// consumer entry point, `setMessage()`, not just the attribute.
test('renders setMessage() as HTML, but text as plain text',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-status');
            el.setAttribute('text', '<i>Rows:</i>');
            el.setMessage('Filtering <b>data</b> &amp; more');
            document.body.appendChild(el);

            const sr = el.shadowRoot;
            const label = sr.querySelector('[part=label]');
            const msg = sr.querySelector('[part=message]');
            return {
                labelHasMarkup: label.querySelector('i') !== null,
                labelText: label.textContent,
                messageBold: msg.querySelector('b') &&
                    msg.querySelector('b').textContent,
                messageText: msg.textContent
            };
        }, COMPONENT);

        // label: markup escaped, rendered as text.
        expect(result.labelHasMarkup).toBe(false);
        expect(result.labelText).toBe('<i>Rows:</i>');
        // message: markup parsed, entities decoded.
        expect(result.messageBold).toBe('data');
        expect(result.messageText).toBe('Filtering data & more');
    });

// #1014 review: `message` is injected as HTML, so the config-derived
// markup is sanitised (DOMPurify) at the boundary. Ordinary markup
// survives; scripts, event handlers and javascript: URLs do not.
test('sanitises injected message HTML', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-status');
        el.setMessage(
            '<b>safe</b>' +
            '<img src=x onerror="window.__xss=1">' +
            '<script>window.__xss=2<\/script>' +
            '<a href="javascript:window.__xss=3">link</a>'
        );
        document.body.appendChild(el);

        const msg = el.shadowRoot.querySelector('[part=message]');
        const img = msg.querySelector('img');
        const link = msg.querySelector('a');
        return {
            xss: window.__xss,
            bold: msg.querySelector('b') && msg.querySelector('b').textContent,
            imgKept: img !== null,
            imgHasHandler: img !== null && img.hasAttribute('onerror'),
            scriptPresent: msg.querySelector('script') !== null,
            linkHref: link && link.getAttribute('href')
        };
    }, COMPONENT);

    expect(result.xss).toBeUndefined();
    // Benign markup is preserved (BC).
    expect(result.bold).toBe('safe');
    expect(result.imgKept).toBe(true);
    // Dangerous constructs are stripped.
    expect(result.imgHasHandler).toBe(false);
    expect(result.scriptPresent).toBe(false);
    expect(result.linkHref == null ||
        !result.linkHref.startsWith('javascript:')).toBe(true);
});

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-status');
        el.setAttribute('text', 'x');
        el.setAttribute('message', 'y');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-status::part(label) { color: rgb(1, 2, 3); }
            tf-status::part(message) { color: rgb(9, 8, 7); }
        `;
        document.head.appendChild(style);

        const label = el.shadowRoot.querySelector('[part=label]');
        const msg = el.shadowRoot.querySelector('[part=message]');
        return {
            label: getComputedStyle(label).color,
            message: getComputedStyle(msg).color
        };
    }, COMPONENT);

    expect(result.label).toBe('rgb(1, 2, 3)');
    expect(result.message).toBe('rgb(9, 8, 7)');
});

// The shipped stylesheet reaches the status host and parts (#1077):
// the `.status` host rules apply to the element (including the
// `.grd_inf .status` grid overrides), and the parts reproduce the
// legacy span layout inside `.status`.
test('shipped stylesheet styles the status host and parts',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addStyleTag({
            url: '/dist/tablefilter/style/tablefilter.css'
        });

        const result = await page.evaluate(async (component) => {
            await import(component);

            const style = (node, props) => {
                const computed = getComputedStyle(node);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };

            const HOST_PROPS = ['display', 'float', 'overflow', 'minWidth',
                'margin', 'padding', 'position', 'fontSize', 'color'];
            const PART_PROPS = ['display', 'fontSize', 'fontWeight',
                'lineHeight', 'color'];

            const build = (wrapperClass) => {
                const wrapper = document.createElement('div');
                if (wrapperClass) {
                    wrapper.className = wrapperClass;
                }
                document.body.appendChild(wrapper);

                const legacy = document.createElement('div');
                legacy.className = 'status';
                legacy.innerHTML =
                    '<span>Status: </span><span>Filtering...</span>';
                wrapper.appendChild(legacy);

                const el = document.createElement('tf-status');
                el.className = 'status';
                el.setAttribute('text', 'Status: ');
                el.setAttribute('message', 'Filtering...');
                wrapper.appendChild(el);

                const sr = el.shadowRoot;
                const legacySpans = legacy.querySelectorAll('span');
                const snapshot = {
                    host: style(el, HOST_PROPS),
                    legacyHost: style(legacy, HOST_PROPS),
                    label: style(sr.querySelector('[part="label"]'),
                        PART_PROPS),
                    legacyLabel: style(legacySpans[0], PART_PROPS),
                    message: style(sr.querySelector('[part="message"]'),
                        PART_PROPS),
                    legacyMessage: style(legacySpans[1], PART_PROPS)
                };
                wrapper.remove();
                return snapshot;
            };

            return { plain: build(null), grd: build('grd_inf') };
        }, COMPONENT);

        for (const context of ['plain', 'grd']) {
            expect(result[context].host)
                .toEqual(result[context].legacyHost);
            expect(result[context].label)
                .toEqual(result[context].legacyLabel);
            expect(result[context].message)
                .toEqual(result[context].legacyMessage);
        }
        expect(result.grd.host.position).toBe('absolute');
        expect(result.grd.host.fontSize).toBe('12px');
    });

// The shipped themes reach the status host and parts (#1077): each
// theme stylesheet styles the bridged host through the `.status`
// class, and the parts inherit the toolbar typography.
test('shipped themes style the status host and parts', async ({ page }) => {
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

            const toolbar = document.createElement('div');
            toolbar.className = 'inf';
            document.body.appendChild(toolbar);

            const legacy = document.createElement('div');
            legacy.className = 'status';
            legacy.innerHTML =
                '<span>Status: </span><span>Filtering...</span>';
            toolbar.appendChild(legacy);

            const el = document.createElement('tf-status');
            el.className = 'status';
            el.setAttribute('text', 'Status: ');
            el.setAttribute('message', 'Filtering...');
            toolbar.appendChild(el);

            const style = (node, props) => {
                const computed = getComputedStyle(node);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };

            const HOST_PROPS = ['display', 'float', 'overflow', 'minWidth',
                'margin', 'padding', 'borderRightWidth'];
            const PART_PROPS = ['display', 'fontSize', 'color'];

            const sr = el.shadowRoot;
            const legacySpans = legacy.querySelectorAll('span');
            const snapshot = {
                host: style(el, HOST_PROPS),
                legacyHost: style(legacy, HOST_PROPS),
                label: style(sr.querySelector('[part="label"]'),
                    PART_PROPS),
                legacyLabel: style(legacySpans[0], PART_PROPS),
                message: style(sr.querySelector('[part="message"]'),
                    PART_PROPS),
                legacyMessage: style(legacySpans[1], PART_PROPS)
            };
            toolbar.remove();
            return snapshot;
        }, COMPONENT);

        expect(result.host, theme).toEqual(result.legacyHost);
        expect(result.label, theme).toEqual(result.legacyLabel);
        expect(result.message, theme).toEqual(result.legacyMessage);
    }
});

// #906: the host is the live region. `role="status"` implies polite and
// atomic, so they are set (not defaulted) on connect and a consumer's
// value is corrected; the shadow parts stay ARIA-free so a message
// change is announced once, not twice.
test('connects as a polite ARIA status live region', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-status');
        // Enforcement, not a default: a wrong consumer value is fixed.
        el.setAttribute('aria-live', 'off');
        document.body.appendChild(el);
        return {
            role: el.getAttribute('role'),
            live: el.getAttribute('aria-live'),
            atomic: el.getAttribute('aria-atomic'),
            nestedAria: el.shadowRoot.querySelectorAll(
                '[role], [aria-live], [aria-atomic]'
            ).length
        };
    }, COMPONENT);

    expect(result.role).toBe('status');
    expect(result.live).toBe('polite');
    expect(result.atomic).toBe('true');
    expect(result.nestedAria).toBe(0);
});

test('is exposed to assistive tech as a single status region',
    async ({ page }) => {
        await page.goto(FIXTURE);

        await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-status');
            el.setAttribute('text', 'Rows:');
            el.setAttribute('message', '42');
            document.body.appendChild(el);
        }, COMPONENT);

        await expect(page.locator('tf-status')).toHaveRole('status');
        await expect(page.getByRole('status')).toHaveCount(1);
    });
