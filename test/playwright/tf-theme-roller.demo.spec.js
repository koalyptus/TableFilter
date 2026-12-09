// Theme roller gate: the demo page mounts every <tf-*> element
// available so far on one table, and the theme select swaps the theme
// stylesheet on the live table. The page lives in static/templates/
// and is built into the gitignored demos/ by grunt build-demos; the
// Vite dev server that serves the repo root compiles the element
// modules it imports.
//
// The element modules are absent from both published bundles, so the
// page imports them from source and init waits for the registrations
// (`type="module"` scripts are deferred). Fails CI on regression.
const { test, expect } = require('./coverage');

const DEMO_PAGE = 'demos/tf-theme-roller.html';

const COMPONENTS = [
    'tf-checklist',
    'tf-clear-button',
    'tf-help',
    'tf-loader',
    'tf-no-results',
    'tf-pager',
    'tf-popup-filter',
    'tf-results-per-page',
    'tf-rows-counter',
    'tf-sort-header',
    'tf-status'
];

test(`theme roller mounts every tf component: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        await page.waitForFunction(
            (tags) => tags.every((tag) => Boolean(customElements.get(tag))),
            COMPONENTS
        );
        await page.waitForSelector('tf-pager [part="next"]', {
            timeout: 15000
        });

        // Singleton features render exactly one host each.
        for (const tag of COMPONENTS) {
            if (tag === 'tf-popup-filter' || tag === 'tf-sort-header' ||
                tag === 'tf-checklist') {
                continue;
            }
            await expect(page.locator(tag)).toHaveCount(1);
        }

        const state = await page.evaluate(() => {
            const hosts = Array.from(
                document.querySelectorAll('tf-popup-filter'));
            const sortHeaders = Array.from(
                document.querySelectorAll('tf-sort-header'));
            const help = document.querySelector('tf-help');
            const loader = document.querySelector('tf-loader');
            const status = document.querySelector('tf-status');
            const clearButton = document.querySelector('tf-clear-button');
            const pager = document.querySelector('tf-pager');
            return {
                popupHosts: hosts.length,
                popupColumns: hosts.map((host) =>
                    host.closest('th').cellIndex),
                sortHeaders: sortHeaders.length,
                sortHeadersInHeader: sortHeaders.every((host) =>
                    host.closest('thead')),
                helpLabel: help.shadowRoot
                    .querySelector('[part="trigger"]')
                    .getAttribute('aria-label'),
                loaderText: loader.shadowRoot
                    .querySelector('[part="message"]').textContent,
                loaderDisplay: getComputedStyle(loader).display,
                statusLabel: status.shadowRoot
                    .querySelector('[part="label"]').textContent,
                statusClass: status.className,
                clearText: clearButton.shadowRoot
                    .querySelector('[part="button"]').textContent.trim(),
                pagerPage: pager.getAttribute('page'),
                pagerTotalPages: pager.getAttribute('total-pages'),
                infBackground: getComputedStyle(
                    document.querySelector('.inf')).backgroundColor,
                themeHref: document.getElementById('TFdefault').href
            };
        });

        expect(state.popupHosts).toBe(9);
        expect(state.popupColumns).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
        expect(state.sortHeaders).toBe(9);
        expect(state.sortHeadersInHeader).toBe(true);
        expect(state.helpLabel).toBe('Help');
        expect(state.loaderText).toBe('Loading rows...');
        expect(state.loaderDisplay).toBe('none');
        expect(state.statusLabel).toBe('Status:');
        expect(state.statusClass).toContain('status');
        expect(state.clearText).toBe('Clear');
        expect(state.pagerPage).toBe('1');
        expect(state.themeHref).toContain('default/default.css');

        // The checklist renders inside the first column's pop-up.
        const popup = await page.evaluate(() => {
            const host = document.querySelector('tf-popup-filter');
            host.querySelector('button[slot="trigger"]').click();
            const checklist = host.querySelector('tf-checklist');
            const result = {
                opened: host.hasAttribute('open'),
                checklist: Boolean(checklist),
                options: checklist
                    ? checklist.shadowRoot
                        .querySelectorAll('[part~="option"]').length
                    : 0
            };
            host.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape',
                bubbles: true,
                composed: true
            }));
            result.closed = !host.hasAttribute('open');
            return result;
        });
        expect(popup.opened).toBe(true);
        expect(popup.checklist).toBe(true);
        expect(popup.options).toBeGreaterThan(0);
        expect(popup.closed).toBe(true);

        // An impossible filter value surfaces <tf-no-results>; the
        // clear button restores the rows. The pop-up text filter runs
        // on the auto-filter poll, so type into the open pop-up.
        await page.evaluate(() => {
            document.querySelectorAll('tf-popup-filter')[2]
                .querySelector('button[slot="trigger"]').click();
        });
        await page.waitForTimeout(300);
        await page.locator('tf-popup-filter').nth(2)
            .locator('.popUpFilter input').click();
        await page.keyboard.type('no-such-value-zzz');
        await page.waitForFunction(() => {
            const el = document.querySelector('tf-no-results');
            return el && getComputedStyle(el).display !== 'none' &&
                el.textContent.trim().length > 0;
        }, null, { timeout: 8000 });

        await page.evaluate(() => {
            document.querySelector('tf-clear-button').shadowRoot
                .querySelector('[part="button"]').click();
        });
        await page.waitForFunction(() => {
            const el = document.querySelector('tf-no-results');
            const rows = Array.from(
                document.querySelectorAll('#demo tbody tr'));
            return el && getComputedStyle(el).display === 'none' &&
                rows.filter((row) => row.offsetParent !== null)
                    .length === 10;
        }, null, { timeout: 8000 });

        // The theme select swaps the theme stylesheet href and the
        // toolbar paint follows.
        await page.selectOption('#tf-theme-select', 'skyblue');
        await page.waitForFunction((prevBackground) => {
            const link = document.getElementById('TFdefault');
            return link.href.includes('skyblue/skyblue.css') &&
                getComputedStyle(document.querySelector('.inf'))
                    .backgroundColor !== prevBackground;
        }, state.infBackground, { timeout: 8000 });

        await page.selectOption('#tf-theme-select', 'default');
        await page.waitForFunction(() => {
            return document.getElementById('TFdefault').href
                .includes('default/default.css');
        }, null, { timeout: 8000 });

        expect(pageErrors).toEqual([]);
    });
