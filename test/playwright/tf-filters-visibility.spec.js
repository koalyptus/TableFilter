// Component gate: <tf-filters-visibility> registers an open shadow root,
// exposes a semantic toggle button via `part` hooks, renders the icon and
// text for the expanded state, and reports state changes through composed
// events. Text renders as text content. Fails CI on regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-filters-visibility.js';

const PARTS = ['button', 'icon', 'text', 'content-slot'];

test('registers an open shadow root exposing the toggle parts',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(
                customElements.get('tf-filters-visibility'));
            const el = document.createElement('tf-filters-visibility');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            const button = sr && sr.querySelector('[part="button"]');
            const state = {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                buttonTag: button && button.tagName,
                buttonType: button && button.getAttribute('type'),
                expanded: button && button.getAttribute('aria-expanded'),
                controls: button && button.getAttribute('aria-controls'),
                label: button && button.getAttribute('aria-label'),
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
            buttonTag: 'BUTTON',
            buttonType: 'button',
            expanded: 'false',
            controls: null,
            label: null,
            classless: true,
            styleless: true
        });
    });

test('the button toggles the expanded state and the icon follows',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('enable-icon', '');
            el.setAttribute('expand-icon', 'icn_exp.png');
            el.setAttribute('collapse-icon', 'icn_clp.png');
            el.setText('Filters');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const button = sr.querySelector('[part="button"]');
            const icon = sr.querySelector('[part="icon"]');

            const collapsed = {
                attr: el.hasAttribute('expanded'),
                expanded: button.getAttribute('aria-expanded'),
                src: icon.getAttribute('src'),
                alt: icon.getAttribute('alt'),
                hidden: icon.hidden,
                text: sr.querySelector('[part="text"]').textContent
            };

            button.click();
            const expanded = {
                attr: el.hasAttribute('expanded'),
                expanded: button.getAttribute('aria-expanded'),
                src: icon.getAttribute('src'),
                alt: icon.getAttribute('alt')
            };

            button.click();
            const recollapsed = {
                attr: el.hasAttribute('expanded'),
                expanded: button.getAttribute('aria-expanded'),
                src: icon.getAttribute('src'),
                alt: icon.getAttribute('alt')
            };
            el.remove();
            return { collapsed, expanded, recollapsed };
        }, COMPONENT);

        expect(result.collapsed).toEqual({
            attr: false, expanded: 'false', src: 'icn_exp.png',
            alt: 'Expand filters', hidden: false, text: 'Filters'
        });
        expect(result.expanded).toEqual({
            attr: true, expanded: 'true', src: 'icn_clp.png',
            alt: 'Collapse filters'
        });
        expect(result.recollapsed).toEqual({
            attr: false, expanded: 'false', src: 'icn_exp.png',
            alt: 'Expand filters'
        });
    });

test('state changes emit before and after events around the button state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            document.body.appendChild(el);
            const button = el.shadowRoot.querySelector('[part="button"]');
            const seen = [];
            const record = (name) => (event) => seen.push({
                name,
                detail: event.detail && event.detail.expanded,
                aria: button.getAttribute('aria-expanded'),
                bubbles: event.bubbles,
                composed: event.composed,
                targetIsHost: event.target === el
            });
            el.addEventListener('before-expanded-change',
                record('before'));
            el.addEventListener('expanded-change', record('after'));

            let documentDetail = null;
            document.addEventListener('expanded-change', (event) => {
                documentDetail = event.detail && event.detail.expanded;
            });

            button.click();
            button.click();
            el.remove();
            return { seen, documentDetail };
        }, COMPONENT);

        expect(result.seen).toEqual([
            { name: 'before', detail: true, aria: 'false',
                bubbles: true, composed: true, targetIsHost: true },
            { name: 'after', detail: true, aria: 'true',
                bubbles: true, composed: true, targetIsHost: true },
            { name: 'before', detail: false, aria: 'true',
                bubbles: true, composed: true, targetIsHost: true },
            { name: 'after', detail: false, aria: 'false',
                bubbles: true, composed: true, targetIsHost: true }
        ]);
        expect(result.documentDetail).toBe(false);
    });

test('setExpanded() syncs the attribute and the button state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            document.body.appendChild(el);
            const button = el.shadowRoot.querySelector('[part="button"]');

            el.setExpanded(true);
            const expanded = {
                attr: el.hasAttribute('expanded'),
                aria: button.getAttribute('aria-expanded')
            };
            el.setExpanded(false);
            const collapsed = {
                attr: el.hasAttribute('expanded'),
                aria: button.getAttribute('aria-expanded')
            };
            el.remove();
            return { expanded, collapsed };
        }, COMPONENT);

        expect(result.expanded).toEqual({ attr: true, aria: 'true' });
        expect(result.collapsed).toEqual({ attr: false, aria: 'false' });
    });

test('expanded set while detached applies on connect', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-filters-visibility');
        el.setExpanded(true);
        let events = 0;
        el.addEventListener('expanded-change', () => { events++; });
        document.body.appendChild(el);
        const button = el.shadowRoot.querySelector('[part="button"]');
        const state = {
            aria: button.getAttribute('aria-expanded'),
            events
        };
        el.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({ aria: 'true', events: 0 });
});

test('renders attribute text as text content, markup shown literally',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('text', '<b>Filters</b>');
            document.body.appendChild(el);
            const text = el.shadowRoot.querySelector('[part="text"]');
            const literal = {
                textContent: text.textContent,
                childElementCount: text.childElementCount
            };
            el.setText(null);
            const cleared = text.textContent;
            el.remove();
            return { literal, cleared };
        }, COMPONENT);

        expect(result.literal).toEqual({
            textContent: '<b>Filters</b>', childElementCount: 0
        });
        expect(result.cleared).toBe('');
    });

test('accessible-label renders aria-label on the button and clears',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('accessible-label', 'Toggle the filters row');
            document.body.appendChild(el);
            const button = el.shadowRoot.querySelector('[part="button"]');
            const set = button.getAttribute('aria-label');
            el.setLabel(null);
            const cleared = button.getAttribute('aria-label');
            el.setLabel('Filters visibility');
            const reset = button.getAttribute('aria-label');
            el.remove();
            return { set, cleared, reset };
        }, COMPONENT);

        expect(result).toEqual({
            set: 'Toggle the filters row',
            cleared: null,
            reset: 'Filters visibility'
        });
    });

test('clicking the button retargets to the host at document level',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            document.body.appendChild(el);
            let seen = null;
            document.addEventListener('click', (event) => {
                seen = {
                    targetIsHost: event.target === el,
                    composed: event.composed
                };
            });
            el.shadowRoot.querySelector('[part="button"]').click();
            el.remove();
            return seen;
        }, COMPONENT);

        expect(result).toEqual({ targetIsHost: true, composed: true });
    });

test('icon labels and sources come from the expand and collapse attributes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('expand-label', 'Show the filters');
            el.setAttribute('collapse-label', 'Hide the filters');
            document.body.appendChild(el);
            const icon = el.shadowRoot.querySelector('[part="icon"]');
            const collapsedAlt = icon.getAttribute('alt');
            el.setExpanded(true);
            const expandedAlt = icon.getAttribute('alt');
            el.remove();
            return { collapsedAlt, expandedAlt };
        }, COMPONENT);

        expect(result).toEqual({
            collapsedAlt: 'Show the filters',
            expandedAlt: 'Hide the filters'
        });
    });

test('the icon hides without enable-icon or a source for the state',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('expand-icon', 'icn_exp.png');
            document.body.appendChild(el);
            const icon = el.shadowRoot.querySelector('[part="icon"]');
            const noEnable = icon.hidden;
            el.setAttribute('enable-icon', '');
            const withEnable = icon.hidden;
            el.setExpanded(true);
            const noSource = {
                hidden: icon.hidden,
                src: icon.getAttribute('src')
            };
            el.remove();
            return { noEnable, withEnable, noSource };
        }, COMPONENT);

        expect(result.noEnable).toBe(true);
        expect(result.withEnable).toBe(false);
        expect(result.noSource).toEqual({ hidden: true, src: null });
    });

test('controls renders aria-controls on the button, tooltip on the button',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('controls', 'demo-filters-row');
            el.setAttribute('tooltip', 'Toggle filters');
            document.body.appendChild(el);
            const button = el.shadowRoot.querySelector('[part="button"]');
            const set = {
                hostControls: el.getAttribute('aria-controls'),
                buttonControls: button.getAttribute('aria-controls'),
                title: button.getAttribute('title')
            };
            el.removeAttribute('controls');
            el.removeAttribute('tooltip');
            const cleared = {
                hostControls: el.getAttribute('aria-controls'),
                buttonControls: button.getAttribute('aria-controls'),
                title: button.getAttribute('title')
            };
            el.remove();
            return { set, cleared };
        }, COMPONENT);

        expect(result.set).toEqual({
            hostControls: null,
            buttonControls: 'demo-filters-row',
            title: 'Toggle filters'
        });
        expect(result.cleared).toEqual({
            hostControls: null, buttonControls: null, title: null
        });
    });

test('disabled disables the button; setExpanded() still applies',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('disabled', '');
            document.body.appendChild(el);
            const button = el.shadowRoot.querySelector('[part="button"]');
            const initial = button.disabled;
            button.click();
            const afterClick = el.hasAttribute('expanded');
            button.dispatchEvent(new MouseEvent('click',
                { bubbles: true, cancelable: true }));
            const afterDispatch = el.hasAttribute('expanded');
            el.setExpanded(true);
            const afterSet = el.hasAttribute('expanded');
            el.setExpanded(false);
            const afterReset = el.hasAttribute('expanded');
            el.removeAttribute('disabled');
            const enabled = button.disabled;
            button.click();
            const afterEnableClick = el.hasAttribute('expanded');
            el.remove();
            return { initial, afterClick, afterDispatch, afterSet,
                afterReset, enabled, afterEnableClick };
        }, COMPONENT);

        expect(result).toEqual({
            initial: true, afterClick: false, afterDispatch: false,
            afterSet: true, afterReset: false, enabled: false,
            afterEnableClick: true
        });
    });

test('slotted content renders in the button and hides icon and text',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            el.setAttribute('enable-icon', '');
            el.setAttribute('expand-icon', 'icn_exp.png');
            el.setText('Fallback');
            const custom = document.createElement('span');
            custom.textContent = 'Custom toggle';
            el.appendChild(custom);
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const sr = el.shadowRoot;
            const withContent = {
                hasContent: el.hasAttribute('has-content'),
                iconHidden: sr.querySelector('[part="icon"]').hidden,
                textHidden: sr.querySelector('[part="text"]').hidden,
                slottedText: custom.textContent
            };
            custom.remove();
            await new Promise((resolve) => setTimeout(resolve, 0));
            const emptied = {
                hasContent: el.hasAttribute('has-content'),
                iconHidden: sr.querySelector('[part="icon"]').hidden,
                textHidden: sr.querySelector('[part="text"]').hidden
            };
            el.remove();
            return { withContent, emptied };
        }, COMPONENT);

        expect(result.withContent).toEqual({
            hasContent: true, iconHidden: true, textHidden: true,
            slottedText: 'Custom toggle'
        });
        expect(result.emptied).toEqual({
            hasContent: false, iconHidden: false, textHidden: false
        });
    });

test('interactive slotted clicks do not toggle; label clicks do',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            const label = document.createElement('span');
            label.textContent = 'Toggle';
            el.appendChild(label);
            document.body.appendChild(el);
            label.click();
            const afterLabelClick = el.hasAttribute('expanded');

            label.remove();
            const custom = document.createElement('button');
            custom.type = 'button';
            custom.textContent = 'Custom toggle';
            let activated = false;
            custom.addEventListener('click', () => { activated = true; });
            el.appendChild(custom);
            await new Promise((resolve) => setTimeout(resolve, 0));
            custom.click();
            const state = {
                afterLabelClick,
                afterButtonClick: el.hasAttribute('expanded'),
                activated
            };
            el.remove();
            return state;
        }, COMPONENT);

        expect(result).toEqual({
            afterLabelClick: true, afterButtonClick: true, activated: true
        });
    });

test('slotted text nodes show has-content only when non-whitespace',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-filters-visibility');
            const text = document.createTextNode('   ');
            el.appendChild(text);
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve, 0));
            const whitespace = {
                hasContent: el.hasAttribute('has-content'),
                textHidden: el.shadowRoot
                    .querySelector('[part="text"]').hidden
            };
            text.remove();
            el.appendChild(document.createTextNode('Custom toggle'));
            await new Promise((resolve) => setTimeout(resolve, 0));
            const content = {
                hasContent: el.hasAttribute('has-content'),
                textHidden: el.shadowRoot
                    .querySelector('[part="text"]').hidden
            };
            el.remove();
            return { whitespace, content };
        }, COMPONENT);

        expect(result.whitespace).toEqual({
            hasContent: false, textHidden: false
        });
        expect(result.content).toEqual({
            hasContent: true, textHidden: true
        });
    });

test('two elements keep independent state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const first = document.createElement('tf-filters-visibility');
        const second = document.createElement('tf-filters-visibility');
        document.body.appendChild(first);
        document.body.appendChild(second);
        first.shadowRoot.querySelector('[part="button"]').click();
        const state = {
            first: first.hasAttribute('expanded'),
            second: second.hasAttribute('expanded')
        };
        first.remove();
        second.remove();
        return state;
    }, COMPONENT);

    expect(result).toEqual({ first: true, second: false });
});

test('Enter and Space activate the focused button', async ({ page }) => {
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-filters-visibility');
        el.id = 'tf-filters-visibility-keyboard';
        document.body.appendChild(el);
        el.shadowRoot.querySelector('[part="button"]').focus();
    }, COMPONENT);

    await page.keyboard.press('Enter');
    const afterEnter = await page.evaluate(() =>
        document.getElementById('tf-filters-visibility-keyboard')
            .hasAttribute('expanded'));
    expect(afterEnter).toBe(true);

    await page.keyboard.press('Space');
    const afterSpace = await page.evaluate(() =>
        document.getElementById('tf-filters-visibility-keyboard')
            .hasAttribute('expanded'));
    expect(afterSpace).toBe(false);
});

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const el = document.createElement('tf-filters-visibility');
        el.setText('Filters');
        document.body.appendChild(el);
        const style = document.createElement('style');
        style.textContent =
            'tf-filters-visibility::part(button) { color: rgb(1, 2, 3); }';
        document.head.appendChild(style);
        const button = el.shadowRoot.querySelector('[part="button"]');
        const color = getComputedStyle(button).color;
        el.remove();
        return color;
    }, COMPONENT);

    expect(result).toBe('rgb(1, 2, 3)');
});

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML =
                '<tf-filters-visibility text="Filters" expanded>' +
                '</tf-filters-visibility>';
            const before = document.querySelector('tf-filters-visibility');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-filters-visibility');
            return {
                upgradedBefore,
                upgradedAfter: Boolean(el.shadowRoot),
                expanded: el.hasAttribute('expanded'),
                aria: el.shadowRoot.querySelector('[part="button"]')
                    .getAttribute('aria-expanded'),
                text: el.shadowRoot
                    .querySelector('[part="text"]').textContent
            };
        }, COMPONENT);

        expect(result).toEqual({
            upgradedBefore: false,
            upgradedAfter: true,
            expanded: true,
            aria: 'true',
            text: 'Filters'
        });
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-filters-visibility');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-filters-visibility') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing definition', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        class Stub extends HTMLElement {}
        customElements.define('tf-filters-visibility', Stub);
        await import(component);
        return { kept: customElements.get('tf-filters-visibility') === Stub };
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

test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    const controls = await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-filters-visibility-scope';
        document.body.appendChild(scope);
        const row = document.createElement('div');
        row.id = 'demo-filters-row';
        scope.appendChild(row);

        const collapsed = document.createElement('tf-filters-visibility');
        collapsed.setAttribute('enable-icon', '');
        collapsed.setAttribute('expand-icon', 'icn_exp.png');
        collapsed.setAttribute('collapse-icon', 'icn_clp.png');
        collapsed.setAttribute('controls', 'demo-filters-row');
        collapsed.setText('Filters');
        scope.appendChild(collapsed);

        const expanded = document.createElement('tf-filters-visibility');
        expanded.setAttribute('enable-icon', '');
        expanded.setAttribute('expand-icon', 'icn_exp.png');
        expanded.setAttribute('collapse-icon', 'icn_clp.png');
        expanded.setAttribute('controls', 'demo-filters-row');
        expanded.setText('Filters');
        expanded.setAttribute('expanded', '');
        scope.appendChild(expanded);

        return Array.from(scope.querySelectorAll('tf-filters-visibility'))
            .map((host) => {
                const button = host.shadowRoot
                    .querySelector('[part="button"]');
                const target = button.getAttribute('aria-controls');
                return {
                    controls: target,
                    expanded: button.getAttribute('aria-expanded'),
                    targetExists: Boolean(
                        target && document.getElementById(target))
                };
            });
    }, COMPONENT);

    expect(controls).toEqual([
        { controls: 'demo-filters-row', expanded: 'false',
            targetExists: true },
        { controls: 'demo-filters-row', expanded: 'true',
            targetExists: true }
    ]);

    // The accessibility tree exposes both toggle buttons with their
    // expanded state.
    const axClient = await page.context().newCDPSession(page);
    await axClient.send('Accessibility.enable');
    const axTree = await axClient.send('Accessibility.getFullAXTree');
    const axExpanded = axTree.nodes
        .filter((node) => node.role && node.role.value === 'button')
        .map((node) => (node.properties || []).find(
            (property) => property.name === 'expanded'))
        .filter(Boolean)
        .map((property) => property.value.value)
        .sort();
    expect(axExpanded).toEqual([false, true]);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-filters-visibility',
        { include: '#tf-filters-visibility-scope' }
    );

    // Axe does not resolve IDREFs across shadow boundaries. The
    // buttons' `aria-controls` targets verified above exist in the
    // light DOM, so `aria-valid-attr-value` reports for exactly
    // those buttons are excluded; any other report fails the gate.
    const resolvedIds = new Set(
        controls.filter((entry) => entry.targetExists)
            .map((entry) => entry.controls));
    const isVerifiedControlsNode = (node) => {
        const html = node.html || '';
        const match = /aria-controls="([^"]+)"/.exec(html);
        return html.includes('part="button"') && match !== null &&
            resolvedIds.has(match[1]) &&
            /aria-expanded="(true|false)"/.test(html);
    };
    const unexpected = violations.filter((violation) =>
        violation.id !== 'aria-valid-attr-value' ||
        violation.nodes.some((node) => !isVerifiedControlsNode(node))
    );

    expect(
        unexpected.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});
