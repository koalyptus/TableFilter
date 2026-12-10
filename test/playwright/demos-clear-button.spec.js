// Every generated demo routes its clear button through <tf-clear-button>
// (#1079): the bridge must not fall back to the legacy input/a.reset.
const { test, expect } = require('@playwright/test');
const fs = require('fs');

const DEMOS = fs.readdirSync('demos').filter((f) => f.endsWith('.html'));

for (const demo of DEMOS) {
    test(`${demo} routes its clear button through tf-clear-button`,
        async ({ page }) => {
            // The advanced-grid demos load an external editor and are slow
            // on cold starts; give them room.
            test.setTimeout(120000);
            await page.goto(`/demos/${demo}`, { waitUntil: 'commit' });
            await page.waitForTimeout(2500);
            const result = await page.evaluate(() => ({
                ce: document.querySelectorAll('tf-clear-button').length,
                legacy: document.querySelectorAll('input.reset, a.reset').length
            }));
            if (result.ce + result.legacy === 0) {
                return; // no clear button on this page
            }
            expect(result.ce, `${demo}: tf-clear-button`).toBeGreaterThan(0);
            expect(result.legacy, `${demo}: legacy reset`).toBe(0);
        });
}
