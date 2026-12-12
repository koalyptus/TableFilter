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

    return scanAccessibility(
        page, testInfo, `status bar on ${DEMO_PAGE}`,
        { include: scope.selector }
    );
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
    const cssClass = await page.evaluate(() => {
        window.tf.destroy();
        window.tf = new window.TableFilter('demo', {
            ...window.filtersConfig,
            status_bar: { css_class: 'my-status' }
        });
        window.tf.init();
        return window.tf.feature('statusBar').cssClass;
    });
    expect(cssClass).toBe('my-status');

    const violations = await scanStatusBar(page, testInfo);

    expect(
        violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    ).toEqual([]);
});
