// Component demo gate: the demo page mounts <tf-filters-visibility> through
// the filtersVisibility bridge in a real TableFilter page — the dedicated
// template — with the toggle button and the extension API working from
// config. The page lives in static/templates/ and is built into the
// gitignored demos/ by grunt build-demos; the Vite dev server that serves
// the repo root compiles the element module it imports and serves the
// shipped filtersVisibility.css the page links. Fails CI on regression.
const { test, expect } = require('./coverage');

const DEMO_PAGE = 'demos/tf-filters-visibility.html';

test(`filters visibility mounts through the bridge: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        // Waits until the deferred module registers the element and the
        // bridge builds the host.
        await page.waitForFunction(
            () => Boolean(customElements.get('tf-filters-visibility'))
        );
        await page.waitForSelector('tf-filters-visibility [part="button"]', {
            timeout: 15000
        });

        await expect(page.locator('tf-filters-visibility')).toHaveCount(1);

        const read = () => page.evaluate(() => {
            const host = document.querySelector('tf-filters-visibility');
            const sr = host.shadowRoot;
            const button = sr.querySelector('[part="button"]');
            const icon = sr.querySelector('[part="icon"]');
            const filtersRow = tf.dom().rows[tf.getFiltersRowIndex()];
            return {
                className: host.className,
                text: sr.querySelector('[part="text"]').textContent,
                tooltip: button.getAttribute('title'),
                expandedAttr: host.hasAttribute('expanded'),
                ariaExpanded: button.getAttribute('aria-expanded'),
                controls: button.getAttribute('aria-controls'),
                controlsRowId: filtersRow.id,
                iconSrc: (icon.getAttribute('src') || '').split('/').pop(),
                iconAlt: icon.getAttribute('alt'),
                rowDisplay: filtersRow.style.display
            };
        });

        const initial = await read();
        expect(initial).toEqual({
            className: 'expClpFlt',
            text: '',
            tooltip: 'Toggle filters',
            expandedAttr: true,
            ariaExpanded: 'true',
            controls: initial.controlsRowId,
            controlsRowId: expect.stringMatching(/-filters-row$/),
            iconSrc: 'icn_clp.png',
            iconAlt: 'Collapse filters',
            rowDisplay: ''
        });

        await page.locator('tf-filters-visibility [part="button"]')
            .click();
        const collapsed = await read();
        expect(collapsed.expandedAttr).toBe(false);
        expect(collapsed.ariaExpanded).toBe('false');
        expect(collapsed.iconSrc).toBe('icn_exp.png');
        expect(collapsed.iconAlt).toBe('Expand filters');
        expect(collapsed.rowDisplay).toBe('none');

        await page.locator('tf-filters-visibility [part="button"]')
            .click();
        const expanded = await read();
        expect(expanded.expandedAttr).toBe(true);
        expect(expanded.ariaExpanded).toBe('true');
        expect(expanded.iconSrc).toBe('icn_clp.png');
        expect(expanded.iconAlt).toBe('Collapse filters');
        expect(expanded.rowDisplay).toBe('');

        await page.getByRole('button', { name: 'Hide filters' }).click();
        const afterHide = await read();
        expect(afterHide.expandedAttr).toBe(false);
        expect(afterHide.rowDisplay).toBe('none');

        await page.getByRole('button', { name: 'Show filters' }).click();
        const afterShow = await read();
        expect(afterShow.expandedAttr).toBe(true);
        expect(afterShow.rowDisplay).toBe('');

        await page.getByRole('button', { name: 'Toggle filters' }).click();
        const afterToggle = await read();
        expect(afterToggle.expandedAttr).toBe(false);
        expect(afterToggle.rowDisplay).toBe('none');

        expect(pageErrors).toEqual([]);
    });

test('filters visibility keyboard flow on the demo page',
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);
        await page.waitForSelector('tf-filters-visibility [part="button"]', {
            timeout: 15000
        });

        await page.locator('tf-filters-visibility [part="button"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => !document.querySelector(
            'tf-filters-visibility').hasAttribute('expanded'));

        const hidden = await page.evaluate(() => {
            const row = tf.dom().rows[tf.getFiltersRowIndex()];
            return row.style.display;
        });
        expect(hidden).toBe('none');

        await page.keyboard.press('Space');
        await page.waitForFunction(() => document.querySelector(
            'tf-filters-visibility').hasAttribute('expanded'));

        const shown = await page.evaluate(() => {
            const row = tf.dom().rows[tf.getFiltersRowIndex()];
            return row.style.display;
        });
        expect(shown).toBe('');

        expect(pageErrors).toEqual([]);
    });
