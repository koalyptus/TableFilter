// Component demo gate: the demo page mounts <tf-active-column> markers
// through the MarkActiveColumns bridge under <table-filter> in a real
// TableFilter page — the dedicated template — with the active classes
// on the light-DOM header and cells, and sorting through
// <tf-sort-header> still working. The page lives in static/templates/
// and is built into the gitignored demos/ by grunt build-demos; the
// Vite dev server that serves the repo root compiles the element
// modules it imports. Fails CI on regression.
const { test, expect } = require('./coverage');

const DEMO_PAGE = 'demos/tf-active-column.html';

test(`active columns mark through the bridge: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        await page.waitForFunction(() => Boolean(
            customElements.get('tf-active-column') &&
            document.querySelector('table-filter') &&
            document.querySelector('table-filter').tf &&
            document.querySelector('table-filter').tf.isInitialized()
        ));

        const initial = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            return {
                markers: document.querySelectorAll('tf-active-column')
                    .length,
                headerClass: tf.getHeaderElement(0).className
            };
        });
        // Markers are inserted on the first marked column.
        expect(initial.markers).toBe(0);
        expect(initial.headerClass).toBe('');

        await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            tf.setFilterValue(0, 'Angola');
            const started = performance.now();
            tf.filter();
            window.__activeColumnFilterMs = performance.now() - started;
        });

        const filtered = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const header = tf.getHeaderElement(0);
            const other = tf.getHeaderElement(1);
            const host = header.querySelector('tf-active-column');
            return {
                filterMs: window.__activeColumnFilterMs,
                headerClass: header.className,
                otherHeaderClass: other.className,
                hostActive: host.hasAttribute('active'),
                hostFor: host.getAttribute('for'),
                bodyTableId: tf.dom().id,
                markedCells: tf.dom()
                    .querySelectorAll('tbody td.activeCell').length,
                headerBg: getComputedStyle(header).backgroundColor,
                sortHeaders: document.querySelectorAll('tf-sort-header')
                    .length,
                rows: tf.getFilteredData().length
            };
        });

        expect(filtered.headerClass).toContain('activeHeader');
        expect(filtered.filterMs).toBeLessThan(1000);
        expect(filtered.otherHeaderClass).toBe('');
        expect(filtered.hostActive).toBe(true);
        expect(filtered.hostFor).toBe(filtered.bodyTableId);
        expect(filtered.markedCells).toBeGreaterThan(0);
        expect(filtered.markedCells % filtered.rows).toBe(0);
        // The main stylesheet paints .activeHeader from --tf-active-col.
        expect(filtered.headerBg).toBe('rgb(102, 175, 233)');
        expect(filtered.sortHeaders).toBe(9);
        expect(filtered.rows).toBeGreaterThan(0);
        expect(filtered.rows).toBeLessThan(38);

        // Sorting through <tf-sort-header> leaves the marker in place.
        await page.locator('tf-sort-header [part="trigger"]').first()
            .click();
        const sorted = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const header = tf.getHeaderElement(0);
            const visibleRows = Array.from(
                tf.dom().querySelectorAll('tbody tr'))
                .filter((row) => row.style.display !== 'none' &&
                    getComputedStyle(row).display !== 'none');
            return {
                headerClass: header.className,
                ariaSort: header.getAttribute('aria-sort'),
                firstCell: visibleRows[0].querySelector('td').textContent
            };
        });
        expect(sorted.headerClass).toContain('activeHeader');
        expect(sorted.ariaSort).toBe('ascending');
        expect(sorted.firstCell).toBe('Angola');

        await page.evaluate(async () => {
            const tf = document.querySelector('table-filter').tf;
            await tf.clearFilters();
        });
        const cleared = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            return {
                headerClass: tf.getHeaderElement(0).className,
                markedCells: tf.dom()
                    .querySelectorAll('tbody td.activeCell').length,
                hostActive: document.querySelector('tf-active-column')
                    .hasAttribute('active')
            };
        });
        expect(cleared.headerClass).toBe('');
        expect(cleared.markedCells).toBe(0);
        expect(cleared.hostActive).toBe(false);

        expect(pageErrors).toEqual([]);
    });
