// Accessibility enforcement (#897): the status bar must report zero
// axe violations, scoped to its own container so unrelated page
// findings (filter inputs/selects, tracked by #948) do not mask a
// real status-bar regression. Fails CI on any violation.
const { test, expect } = require('@playwright/test');
const { scanAccessibility } = require('./axeScan');
const { statusBarScope } = require('./statusBar');

const DEMO_PAGE = 'demos/demo.html';

// Page load plus the scan outlast the 30s default.
test.setTimeout(60000);

async function scanStatusBar(page, testInfo) {
    // The bar is empty until a message arrives, so it has no height
    // (none at all without the stylesheet): assert attachment, not
    // visibility. The scope is the status bar container resolved
    // through `tf.feature('statusBar')`; its message node is present
    // inside it (#1094).
    const scope = await statusBarScope(page);
    expect(scope.selector, 'status bar container is not attached')
        .toBeTruthy();
    await expect(page.locator(scope.selector),
        'status bar container is not attached')
        .toBeAttached({ timeout: 15000 });
    expect(scope.hasMessageNode,
        'status bar scope contains no message node').toBe(true);

    // The scan runs on a displayed message. Show the feature's filtering
    // message, wait for its text in the message node, and re-show it
    // whenever a pending init clear empties the node.
    await page.evaluate(() => {
        const statusBar = window.tf.feature('statusBar');
        const show = () => {
            const msg = statusBar.msgContainer;
            if (msg && !msg.textContent) {
                statusBar.message(statusBar.msgFilter);
            }
        };
        window.__statusMessageObserver = new MutationObserver(show);
        window.__statusMessageObserver.observe(statusBar.msgContainer, {
            childList: true,
            characterData: true,
            subtree: true
        });
        show();
    });
    await page.waitForFunction(() => {
        const msg = window.tf.feature('statusBar').msgContainer;
        return Boolean(msg && msg.textContent);
    }, null, { timeout: 15000 });

    try {
        return await scanAccessibility(
            page, testInfo, `status bar on ${DEMO_PAGE}`,
            { include: scope.selector }
        );
    } finally {
        await page.evaluate(() => {
            window.__statusMessageObserver.disconnect();
            delete window.__statusMessageObserver;
        });
    }
}

test(`Axe zero-violations: status bar on ${DEMO_PAGE}`, async (
    { page }, testInfo
) => {
    await page.goto(`/${DEMO_PAGE}`);

    const violations = await scanStatusBar(page, testInfo);

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});

// #1094: a configured `status_bar.css_class` does not change the
// container the scan scopes to.
test('Axe zero-violations: status bar with a configured css class ' +
    `on ${DEMO_PAGE}`, async ({ page }, testInfo) => {
    await page.goto(`/${DEMO_PAGE}`);
    const configured = await page.evaluate(() => {
        window.tf.destroy();
        window.tf = new window.TableFilter('demo', {
            ...window.filtersConfig,
            status_bar: { css_class: 'my-status' }
        });
        window.tf.init();
        const container = window.tf.feature('statusBar').container;
        return {
            cssClass: window.tf.feature('statusBar').cssClass,
            containerClass: container.className,
            defaultClassCount:
                document.querySelectorAll('.status').length
        };
    });
    expect(configured.cssClass).toBe('my-status');
    expect(configured.containerClass.split(/\s+/))
        .toContain('my-status');
    expect(configured.defaultClassCount,
        'no element carries the default status class').toBe(0);

    const violations = await scanStatusBar(page, testInfo);

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});

// #1094: on the <tf-status> host path the container is the host and
// the message node is its `message` shadow part.
test('Axe zero-violations: status bar on the tf-status host ' +
    `on ${DEMO_PAGE}`, async ({ page }, testInfo) => {
    await page.goto(`/${DEMO_PAGE}`);
    const host = await page.evaluate(async () => {
        await import('/src/components/tf-status.js');
        const defined = Boolean(customElements.get('tf-status'));
        window.tf.destroy();
        window.tf.init();
        const statusBar = window.tf.feature('statusBar');
        const container = statusBar.container;
        const msg = statusBar.msgContainer;
        return {
            defined,
            tag: container.nodeName,
            msgPart: msg && msg.getAttribute('part'),
            msgInShadow: Boolean(container.shadowRoot &&
                container.shadowRoot.contains(msg))
        };
    });
    expect(host.defined).toBe(true);
    expect(host.tag).toBe('TF-STATUS');
    expect(host.msgPart).toBe('message');
    expect(host.msgInShadow).toBe(true);

    const scope = await statusBarScope(page);
    expect(scope.tag).toBe('TF-STATUS');
    expect(scope.hasMessageNode).toBe(true);

    const violations = await scanStatusBar(page, testInfo);

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});
