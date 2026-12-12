// Accessibility baseline (#896, report-only): scan the flagship
// demo page and attach violations without failing. The whole-page
// findings (filter inputs/selects without labels) are tracked by
// #948; per-component enforcement lives in axe.statusbar.spec.js.
const { test, expect } = require('@playwright/test');
const { scanAccessibility } = require('./axeScan');
const { filterRowSelector } = require('./filterRow');
const { statusBarScope } = require('./statusBar');

const DEMO_PAGE = 'demos/demo.html';

// Axe needs longer than the default 30s on this large fixture.
test.setTimeout(120000);

test(`Axe baseline (report-only): ${DEMO_PAGE}`, async (
    { page }, testInfo
) => {
    await page.goto(`/${DEMO_PAGE}`);
    await page.waitForSelector('#demo');
    // Ready means the filter row or the status bar container is in
    // the page (#1094): the row matches its configured
    // `flts_row_css_class` selector, or the filter element sits in
    // its row when that class carries no token. Attachment only —
    // the status bar is empty (zero height) until a message
    // arrives, so a visibility wait would only resolve when the
    // stylesheet happens to give the empty container height.
    await page.waitForFunction(
        () => Boolean(window.tf && window.tf.isInitialized()),
        null, { timeout: 15000 });
    const fltRowSelector = filterRowSelector(
        await page.evaluate(() => window.tf.fltsRowCssClass));
    const statusScope = await statusBarScope(page);
    await page.waitForFunction(({ rowSelector, statusSelector }) => {
        const filter = window.tf.getFilterElement(0);
        const filterReady = rowSelector ?
            Boolean(document.querySelector('#demo ' + rowSelector)) :
            Boolean(filter && filter.closest('tr'));
        const statusReady = statusSelector ?
            Boolean(document.querySelector(statusSelector)) : false;
        return filterReady || statusReady;
    }, {
        rowSelector: fltRowSelector,
        statusSelector: statusScope.selector
    }, { timeout: 15000 });

    const violations =
        await scanAccessibility(page, testInfo, DEMO_PAGE);

    // Report-only: the scan ran and produced a structured report.
    // TODO(#948): assert zero violations once the whole-page
    // findings (unlabelled filter inputs/selects) are fixed.
    expect(Array.isArray(violations)).toBe(true);
});
