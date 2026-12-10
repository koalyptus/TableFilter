// Component gates for the <tf-no-results> element.
const { test, expect } = require('./coverage');
const { scanOverlayVariants } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-no-results.js';

const summary = (violations) => violations.map(
    (v) => `${v.id}: ${v.nodes.length} node(s)`);

test('registers an open shadow root with the message-slot/message parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-no-results'));
            const el = document.createElement('tf-no-results');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            return {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                leakedToLightDom: el.querySelector('[part=message-slot]')
                    !== null,
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE')
            };
        }, COMPONENT);

        expect(result.defined).toBe(true);
        expect(result.hasShadow).toBe(true);
        expect(result.mode).toBe('open');
        expect(result.parts).toEqual(['message-slot', 'message']);
        expect(result.leakedToLightDom).toBe(false);
        expect(result.classless).toBe(true);
        expect(result.styleless).toBe(true);
    });

test('renders the text attribute into the message part', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-no-results');
        el.setAttribute('text', 'No results');
        document.body.appendChild(el);

        const message = el.shadowRoot.querySelector('[part=message]');
        const read = () => ({
            text: message.textContent,
            hidden: message.hidden
        });
        const initial = read();

        el.setAttribute('text', 'Nothing found');
        const updated = read();

        el.removeAttribute('text');
        const cleared = read();

        el.setAttribute('text', '   ');
        const whitespace = read();

        return { initial, updated, cleared, whitespace };
    }, COMPONENT);

    expect(result.initial).toEqual({ text: 'No results', hidden: false });
    expect(result.updated).toEqual({ text: 'Nothing found', hidden: false });
    expect(result.cleared).toEqual({ text: '', hidden: false });
    expect(result.whitespace).toEqual({ text: '   ', hidden: false });
});

test('preserves host presentation attributes and external placement',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const container = document.createElement('div');
            container.id = 'external-message-container';
            document.body.appendChild(container);

            const el = document.createElement('tf-no-results');
            el.className = 'custom-message-class';
            el.style.color = 'rgb(4, 5, 6)';
            el.setAttribute('data-config', 'no_results_message');
            el.setAttribute('aria-label', 'Filter result');
            el.setAttribute('text', 'No results');
            container.appendChild(el);

            const read = () => ({
                className: el.className,
                color: el.style.color,
                config: el.getAttribute('data-config'),
                label: el.getAttribute('aria-label'),
                parentId: el.parentNode.id,
                text: el.shadowRoot.querySelector('[part=message]').textContent
            });
            const initial = read();

            el.setText('Still no results');
            return { initial, updated: read() };
        }, COMPONENT);

        expect(result.initial).toEqual({
            className: 'custom-message-class',
            color: 'rgb(4, 5, 6)',
            config: 'no_results_message',
            label: 'Filter result',
            parentId: 'external-message-container',
            text: 'No results'
        });
        expect(result.updated).toEqual({
            className: 'custom-message-class',
            color: 'rgb(4, 5, 6)',
            config: 'no_results_message',
            label: 'Filter result',
            parentId: 'external-message-container',
            text: 'Still no results'
        });
    });

test('renders a markup-valued text attribute as literal text',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            el.setAttribute('text',
                '<img src="x" onerror="window.__pwned = true">');
            document.body.appendChild(el);

            const message = el.shadowRoot.querySelector('[part=message]');
            return {
                text: message.textContent,
                elements: message.querySelectorAll('*').length,
                pwned: window.__pwned === true
            };
        }, COMPONENT);

        expect(result.text)
            .toBe('<img src="x" onerror="window.__pwned = true">');
        expect(result.elements).toBe(0);
        expect(result.pwned).toBe(false);
    });

test('projects light DOM markup and hides the fallback message',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            el.innerHTML = '<strong class="custom-message">No match</strong>';
            el.setAttribute('text', 'fallback text');
            document.body.appendChild(el);

            const sr = el.shadowRoot;
            const slot = sr.querySelector('[part=message-slot]');
            const message = sr.querySelector('[part=message]');
            return {
                assignedText: slot.assignedNodes({ flatten: true })
                    .map((n) => (n.textContent || '').trim()),
                hidden: message.hidden,
                text: message.textContent
            };
        }, COMPONENT);

        expect(result.assignedText).toContain('No match');
        expect(result.hidden).toBe(true);
        expect(result.text).toBe('fallback text');
    });

test('projects bare text through the slot and hides the fallback message',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            el.textContent = 'No results\n';
            el.setAttribute('text', 'fallback text');
            document.body.appendChild(el);

            const sr = el.shadowRoot;
            return {
                assignedText: sr.querySelector('[part=message-slot]')
                    .assignedNodes({ flatten: true }).map((n) => n.textContent),
                hidden: sr.querySelector('[part=message]').hidden
            };
        }, COMPONENT);

        expect(result.assignedText.join('')).toContain('No results');
        expect(result.hidden).toBe(true);
    });

test('whitespace-only and comment-only children keep the text fallback',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            el.innerHTML = '\n    <!-- custom message placeholder -->\n';
            el.setAttribute('text', 'No results');
            document.body.appendChild(el);

            const message = el.shadowRoot.querySelector('[part=message]');
            return { hidden: message.hidden, text: message.textContent };
        }, COMPONENT);

        expect(result.hidden).toBe(false);
        expect(result.text).toBe('No results');
    });

test('slotchange toggles the message part', async ({ page }) => {
    await page.goto(FIXTURE);
    await page.addStyleTag({
        url: '/dist/tablefilter/style/tablefilter.css'
    });

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-no-results');
        el.setAttribute('text', 'fallback text');
        document.body.appendChild(el);

        const message = el.shadowRoot.querySelector('[part=message]');
        const display = () => getComputedStyle(message).display;
        const initiallyHidden = message.hidden;
        const initiallyHasContent = el.hasAttribute('has-content');
        const initiallyDisplay = display();

        const strong = document.createElement('strong');
        strong.textContent = 'No match';
        el.appendChild(strong);
        await new Promise((resolve) => setTimeout(resolve, 0));
        const hiddenWithContent = message.hidden;
        const hasContentWithContent = el.hasAttribute('has-content');
        const displayWithContent = display();

        strong.remove();
        await new Promise((resolve) => setTimeout(resolve, 0));
        const hiddenAfterRemoval = message.hidden;
        const hasContentAfterRemoval = el.hasAttribute('has-content');
        const displayAfterRemoval = display();

        return {
            initiallyHidden,
            initiallyHasContent,
            initiallyDisplay,
            hiddenWithContent,
            hasContentWithContent,
            displayWithContent,
            hiddenAfterRemoval,
            hasContentAfterRemoval,
            displayAfterRemoval
        };
    }, COMPONENT);

    expect(result.initiallyHidden).toBe(false);
    expect(result.initiallyHasContent).toBe(false);
    expect(result.initiallyDisplay).toBe('block');
    expect(result.hiddenWithContent).toBe(true);
    expect(result.hasContentWithContent).toBe(true);
    expect(result.displayWithContent).toBe('none');
    expect(result.hiddenAfterRemoval).toBe(false);
    expect(result.hasContentAfterRemoval).toBe(false);
    expect(result.displayAfterRemoval).toBe('block');
});

test('setText() sets and clears the rendered message', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-no-results');
        document.body.appendChild(el);
        const read = () =>
            el.shadowRoot.querySelector('[part=message]').textContent;

        el.setText('No results');
        const set = read();
        el.setText('');
        const empty = read();
        el.setText();
        const missing = read();
        el.setText(0);
        const zero = read();

        return { set, empty, missing, zero };
    }, COMPONENT);

    expect(result.set).toBe('No results');
    expect(result.empty).toBe('');
    expect(result.missing).toBe('');
    expect(result.zero).toBe('0');
});

test('connects as a polite ARIA status live region', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-no-results');
        el.setAttribute('role', 'note');
        el.setAttribute('aria-live', 'off');
        el.setAttribute('aria-atomic', 'false');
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

test('reconnecting re-enforces the live-region contract',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            document.body.appendChild(el);
            el.setAttribute('role', 'alert');
            el.setAttribute('aria-live', 'assertive');
            el.setAttribute('aria-atomic', 'false');
            el.remove();
            document.body.appendChild(el);
            return {
                role: el.getAttribute('role'),
                live: el.getAttribute('aria-live'),
                atomic: el.getAttribute('aria-atomic')
            };
        }, COMPONENT);

        expect(result.role).toBe('status');
        expect(result.live).toBe('polite');
        expect(result.atomic).toBe('true');
    });

test('renders pre-connection updates and keeps the contract while hidden',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            el.setAttribute('text', 'Initial');
            el.setAttribute('text', 'No results');
            const beforeConnect = el.shadowRoot
                .querySelector('[part=message]').textContent;
            document.body.appendChild(el);
            el.hidden = true;

            const message = el.shadowRoot.querySelector('[part=message]');
            const read = () => ({
                role: el.getAttribute('role'),
                live: el.getAttribute('aria-live'),
                atomic: el.getAttribute('aria-atomic'),
                hidden: el.hidden,
                text: message.textContent
            });
            const hidden = read();

            el.hidden = false;
            return { beforeConnect, hidden, shown: read() };
        }, COMPONENT);

        expect(result.beforeConnect).toBe('No results');
        expect(result.hidden).toEqual({
            role: 'status',
            live: 'polite',
            atomic: 'true',
            hidden: true,
            text: 'No results'
        });
        expect(result.shown).toEqual({
            role: 'status',
            live: 'polite',
            atomic: 'true',
            hidden: false,
            text: 'No results'
        });
    });

test('is exposed to assistive tech as a single status region',
    async ({ page }) => {
        await page.goto(FIXTURE);

        await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-no-results');
            el.setAttribute('text', 'No results');
            document.body.appendChild(el);
        }, COMPONENT);

        await expect(page.locator('tf-no-results')).toHaveRole('status');
        await expect(page.getByRole('status')).toHaveCount(1);
    });

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-no-results');
        el.setAttribute('text', 'No results');
        document.body.appendChild(el);

        const style = document.createElement('style');
        style.textContent = `
            tf-no-results::part(message-slot) { color: rgb(9, 8, 7); }
            tf-no-results::part(message) { color: rgb(1, 2, 3); }
        `;
        document.head.appendChild(style);

        const sr = el.shadowRoot;
        return {
            slot: getComputedStyle(
                sr.querySelector('[part=message-slot]')).color,
            message: getComputedStyle(sr.querySelector('[part=message]')).color
        };
    }, COMPONENT);

    expect(result.message).toBe('rgb(1, 2, 3)');
    expect(result.slot).toBe('rgb(9, 8, 7)');
});

// The shipped stylesheet reaches the no-results host and parts (#1111):
// the `.no-results` host rules apply to the bridged element, projected
// content inherits that box through the message-slot part, and the
// message part carries the same box for the plain-text fallback.
test('shipped stylesheet styles the no-results host and parts',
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

            const HOST_PROPS = ['display', 'color', 'marginTop',
                'marginRight', 'marginBottom', 'marginLeft', 'paddingTop',
                'paddingRight', 'paddingBottom', 'paddingLeft', 'textAlign',
                'maxHeight', 'backgroundColor'];
            const SLOT_PROPS = ['display', 'color', 'textAlign',
                'backgroundColor'];

            const build = (wrapperClass) => {
                const wrapper = document.createElement('div');
                if (wrapperClass) {
                    wrapper.className = wrapperClass;
                }
                document.body.appendChild(wrapper);

                const legacy = document.createElement('div');
                legacy.className = 'no-results';
                legacy.style.display = 'block';
                legacy.textContent = 'No results';
                wrapper.appendChild(legacy);

                const bridged = document.createElement('tf-no-results');
                bridged.className = 'no-results';
                bridged.style.display = 'block';
                bridged.textContent = 'No results';
                wrapper.appendChild(bridged);

                const standalone = document.createElement('tf-no-results');
                standalone.setAttribute('text', 'No results');
                wrapper.appendChild(standalone);

                const sr = bridged.shadowRoot;
                const snapshot = {
                    host: style(bridged, HOST_PROPS),
                    legacyHost: style(legacy, HOST_PROPS),
                    slot: style(
                        sr.querySelector('[part="message-slot"]'),
                        SLOT_PROPS),
                    bridgedMessageDisplay: getComputedStyle(
                        sr.querySelector('[part="message"]')).display,
                    bridgedHasContent: bridged.hasAttribute('has-content'),
                    message: style(
                        standalone.shadowRoot.querySelector(
                            '[part="message"]'),
                        HOST_PROPS),
                    standaloneHasContent:
                        standalone.hasAttribute('has-content'),
                    standaloneHostDisplay:
                        getComputedStyle(standalone).display
                };
                wrapper.remove();
                return snapshot;
            };

            return { plain: build(null), grd: build('grd_Cont') };
        }, COMPONENT);

        for (const context of ['plain', 'grd']) {
            expect(result[context].host, context)
                .toEqual(result[context].legacyHost);
            expect(result[context].message, context)
                .toEqual(result[context].legacyHost);
            expect(result[context].slot.display, context).toBe('block');
            expect(result[context].slot.color, context)
                .toBe(result[context].legacyHost.color);
            expect(result[context].slot.textAlign, context)
                .toBe(result[context].legacyHost.textAlign);
            expect(result[context].bridgedMessageDisplay, context)
                .toBe('none');
            expect(result[context].bridgedHasContent, context).toBe(true);
            expect(result[context].standaloneHasContent, context)
                .toBe(false);
            expect(result[context].standaloneHostDisplay, context)
                .toBe('block');
        }
        expect(result.plain.message.backgroundColor, 'plain message')
            .toBe('rgb(244, 244, 244)');
        expect(result.grd.message.backgroundColor, 'grd message')
            .toBe('rgba(0, 0, 0, 0)');
        expect(result.grd.host.backgroundColor, 'grd host')
            .toBe('rgba(0, 0, 0, 0)');
    });

// The shipped themes reach the no-results host and parts (#1111): each
// theme stylesheet loads over the main stylesheet, and the host, slot
// and fallback message keep the legacy `.no-results` look.
test('shipped themes style the no-results host and parts', async ({ page }) => {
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

            const legacy = document.createElement('div');
            legacy.className = 'no-results';
            legacy.style.display = 'block';
            legacy.textContent = 'No results';
            document.body.appendChild(legacy);

            const bridged = document.createElement('tf-no-results');
            bridged.className = 'no-results';
            bridged.style.display = 'block';
            bridged.textContent = 'No results';
            document.body.appendChild(bridged);

            const standalone = document.createElement('tf-no-results');
            standalone.setAttribute('text', 'No results');
            document.body.appendChild(standalone);

            const style = (node, props) => {
                const computed = getComputedStyle(node);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };

            const HOST_PROPS = ['display', 'color', 'marginTop',
                'paddingTop', 'paddingBottom', 'textAlign', 'maxHeight',
                'backgroundColor'];
            const SLOT_PROPS = ['display', 'color', 'textAlign'];

            const sr = bridged.shadowRoot;
            const snapshot = {
                host: style(bridged, HOST_PROPS),
                legacyHost: style(legacy, HOST_PROPS),
                slot: style(sr.querySelector('[part="message-slot"]'),
                    SLOT_PROPS),
                message: style(
                    standalone.shadowRoot.querySelector('[part="message"]'),
                    HOST_PROPS)
            };
            legacy.remove();
            bridged.remove();
            standalone.remove();
            return snapshot;
        }, COMPONENT);

        expect(result.host, theme).toEqual(result.legacyHost);
        expect(result.message, theme).toEqual(result.legacyHost);
        expect(result.slot.color, theme).toBe(result.legacyHost.color);
        expect(result.slot.textAlign, theme)
            .toBe(result.legacyHost.textAlign);
        expect(result.slot.display, theme).toBe('block');
    }
});

test('two instances on one page render independently', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const first = document.createElement('tf-no-results');
        first.setAttribute('text', 'First');
        const second = document.createElement('tf-no-results');
        second.setAttribute('text', 'Second');
        document.body.append(first, second);

        const text = (el) => el.shadowRoot
            .querySelector('[part=message]').textContent;
        const before = { first: text(first), second: text(second) };

        second.appendChild(document.createElement('em'));
        await new Promise((resolve) => setTimeout(resolve, 0));

        return {
            before,
            after: { first: text(first), second: text(second) },
            separateRoots: first.shadowRoot !== second.shadowRoot,
            firstHidden: first.shadowRoot
                .querySelector('[part=message]').hidden,
            secondHidden: second.shadowRoot
                .querySelector('[part=message]').hidden
        };
    }, COMPONENT);

    expect(result.before).toEqual({ first: 'First', second: 'Second' });
    expect(result.after).toEqual({ first: 'First', second: 'Second' });
    expect(result.separateRoots).toBe(true);
    expect(result.firstHidden).toBe(false);
    expect(result.secondHidden).toBe(true);
});

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML = `
                <tf-no-results text="No results">
                    <b>custom message</b>
                </tf-no-results>`;
            const before = document.querySelector('tf-no-results');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-no-results');
            const message = el.shadowRoot.querySelector('[part=message]');
            return {
                upgradedBefore,
                upgradedAfter: Boolean(el.shadowRoot),
                text: message.textContent,
                hidden: message.hidden,
                role: el.getAttribute('role'),
                live: el.getAttribute('aria-live')
            };
        }, COMPONENT);

        expect(result.upgradedBefore).toBe(false);
        expect(result.upgradedAfter).toBe(true);
        expect(result.text).toBe('No results');
        expect(result.hidden).toBe(true);
        expect(result.role).toBe('status');
        expect(result.live).toBe('polite');
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-no-results');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-no-results') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing tf-no-results definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            class Stub extends HTMLElement {}
            customElements.define('tf-no-results', Stub);
            await import(component);
            return { kept: customElements.get('tf-no-results') === Stub };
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

test('tolerates a shadow root without the message part', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-no-results');
        el.shadowRoot.querySelector('[part=message]').remove();
        el._messageEl = null;
        document.body.appendChild(el);

        let error = null;
        try {
            el.setText('No results');
            el.appendChild(document.createElement('em'));
            await new Promise((resolve) => setTimeout(resolve, 0));
        } catch (err) {
            error = err && err.message;
        }
        return {
            error,
            message: el.shadowRoot.querySelector('[part=message]')
        };
    }, COMPONENT);

    expect(result.error).toBeNull();
    expect(result.message).toBeNull();
});

// Scans the text fallback, projected content and an empty live region.
test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    const { rendered, violations } = await scanOverlayVariants(
        page, testInfo, {
            component: COMPONENT,
            tag: 'tf-no-results',
            text: 'No results found',
            projected: { tag: 'p', lead: 'No results for ', strong: 'nome' }
        }
    );

    expect(rendered).toEqual({
        text: { upgraded: true, text: 'No results found', hidden: false },
        projected: { upgraded: true, text: '', hidden: true },
        empty: { upgraded: true, text: '', hidden: false }
    });
    expect({
        text: summary(violations.text),
        projected: summary(violations.projected),
        empty: summary(violations.empty)
    }).toEqual({ text: [], projected: [], empty: [] });
});
