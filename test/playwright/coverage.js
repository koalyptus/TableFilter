const fs = require('fs');
const path = require('path');
const { test: base, expect } = require('@playwright/test');

const outputDir = path.resolve(process.cwd(), '.nyc_output');

const test = base.extend({
    coverage: [async ({ page }, use, testInfo) => {
        await use();

        if (!process.env.COVERAGE) {
            return;
        }

        const coverage = await page.evaluate(() => window.__coverage__ || {});
        if (!Object.keys(coverage).length) {
            return;
        }

        fs.mkdirSync(outputDir, { recursive: true });
        const id = String(testInfo.testId || testInfo.titlePath.join(' '))
            .replace(/[^a-zA-Z0-9_-]/g, '_');
        fs.writeFileSync(
            path.join(outputDir, `${id}.json`), JSON.stringify(coverage));
    }, { auto: true }]
});

module.exports = { test, expect };
