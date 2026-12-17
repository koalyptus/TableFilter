// Theme roller gate: the demo page matches the legacy theme roller
// (books table, grouped headers, inline filters, inline theme select)
// and renders its features through the <tf-*> elements. The page lives
// in static/templates/ and is built into the gitignored demos/ by
// grunt build-demos; the Vite dev server that serves the repo root
// compiles the element modules it imports.
//
// The element modules are absent from both published bundles, so the
// page imports them from source and init waits for the registrations
// (`type="module"` scripts are deferred). The loader hides on a timer
// after init, so the gate waits for the hidden state instead of
// reading it directly. Fails CI on regression.
const { test, expect } = require('./coverage');
const { legacyOverlayProbe } = require('./legacyOverlayProbe');

const DEMO_PAGE = 'demos/tf-theme-roller.html';

const COMPONENTS = [
    'tf-active-column',
    'tf-checklist',
    'tf-clear-button',
    'tf-dropdown',
    'tf-help',
    'tf-loader',
    'tf-no-results',
    'tf-pager',
    'tf-results-per-page',
    'tf-rows-counter',
    'tf-sort-header',
    'tf-status'
];

test(`theme roller mounts the tf components: ${DEMO_PAGE}`,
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

        // Singleton features render exactly one host each; the pop-up
        // filter element stays out of this demo (inline filters).
        // Column features render one host per column.
        for (const tag of COMPONENTS) {
            if (tag === 'tf-active-column' || tag === 'tf-checklist' ||
                tag === 'tf-dropdown' || tag === 'tf-sort-header') {
                continue;
            }
            await expect(page.locator(tag)).toHaveCount(1);
        }
        await expect(page.locator('tf-active-column')).toHaveCount(0);
        await expect(page.locator('tf-checklist')).toHaveCount(1);
        await expect(page.locator('tf-dropdown')).toHaveCount(2);
        await expect(page.locator('tf-popup-filter')).toHaveCount(0);
        await expect(page.locator('tf-sort-header')).toHaveCount(6);

        // The loader hides after its close delay (250ms from init).
        await page.waitForFunction(() => {
            const el = document.querySelector('tf-loader');
            return el && getComputedStyle(el).display === 'none';
        }, null, { timeout: 15000 });

        // The theme link loads asynchronously after init.
        await page.waitForFunction(() => {
            const link = document.getElementById('TFdefault');
            return Boolean(link && link.sheet &&
                link.sheet.cssRules.length > 0);
        }, null, { timeout: 10000 });

        const state = await page.evaluate(() => {
            const q = (s) => document.querySelector(s);
            const qa = (s) => Array.from(document.querySelectorAll(s));
            const checklist = q('tf-checklist');
            const rows = qa('#books tbody tr')
                .filter((row) => row.offsetParent !== null).length;
            return {
                sortHeaderCols: qa('tf-sort-header')
                    .map((host) => host.closest('th').cellIndex),
                checklistCol: checklist.closest('td').cellIndex,
                checklistOptions: checklist.shadowRoot
                    .querySelectorAll('[part~="option"]').length,
                dropdownCols: qa('tf-dropdown')
                    .map((host) => host.closest('td').cellIndex),
                dropdownOptions: qa('tf-dropdown').map((host) =>
                    host.shadowRoot.querySelector('[part="select"]')
                        .options.length),
                // Visual parity (#1204): the shipped stylesheet paints
                // the select part, with no page component CSS.
                dropdownSelect: (() => {
                    const select = q('tf-dropdown').shadowRoot
                        .querySelector('[part="select"]');
                    const style = getComputedStyle(select);
                    return {
                        height: style.height,
                        borderStyle: style.borderTopStyle,
                        borderColor: style.borderTopColor,
                        background: style.backgroundColor,
                        radius: style.borderTopLeftRadius
                    };
                })(),
                rowsLabel: q('tf-rows-counter').shadowRoot
                    .querySelector('[part="label"]').textContent,
                rowsCount: q('tf-rows-counter').shadowRoot
                    .querySelector('[part="count"]').textContent,
                statusLabel: q('tf-status').shadowRoot
                    .querySelector('[part="label"]').textContent,
                helpLabel: q('tf-help').shadowRoot
                    .querySelector('[part="trigger"]')
                    .getAttribute('aria-label'),
                clearText: q('tf-clear-button').shadowRoot
                    .querySelector('[part="button"]').textContent.trim(),
                loaderText: q('tf-loader').shadowRoot
                    .querySelector('[part="message"]').textContent,
                loaderDisplay: getComputedStyle(q('tf-loader')).display,
                // Visual parity (#1102): the shipped stylesheet paints
                // the bridged host and the message part inherits its
                // colour, weight and text shadow.
                loaderClass: q('tf-loader').className,
                loaderPosition: getComputedStyle(q('tf-loader')).position,
                loaderWeight: getComputedStyle(q('tf-loader')).fontWeight,
                loaderBackground:
                    getComputedStyle(q('tf-loader')).backgroundColor,
                loaderRadius:
                    getComputedStyle(q('tf-loader')).borderTopLeftRadius,
                loaderColor: getComputedStyle(q('tf-loader')).color,
                loaderShadow: getComputedStyle(q('tf-loader')).textShadow,
                loaderMessageWeight: getComputedStyle(
                    q('tf-loader').shadowRoot
                        .querySelector('[part="message"]')).fontWeight,
                loaderMessageColor: getComputedStyle(
                    q('tf-loader').shadowRoot
                        .querySelector('[part="message"]')).color,
                loaderMessageShadow: getComputedStyle(
                    q('tf-loader').shadowRoot
                        .querySelector('[part="message"]')).textShadow,
                pagerTotalPages: q('tf-pager')
                    .getAttribute('total-pages'),
                visibleRows: rows,
                themeHref: document.getElementById('TFdefault').href,
                infBackground: getComputedStyle(q('.inf'))
                    .backgroundColor
            };
        });

        expect(state.sortHeaderCols).toEqual([0, 1, 2, 3, 4, 5]);
        expect(state.checklistCol).toBe(1);
        expect(state.checklistOptions).toBeGreaterThan(0);
        expect(state.dropdownCols).toEqual([3, 4]);
        expect(state.dropdownOptions.every((count) => count > 0)).toBe(true);
        expect(state.dropdownSelect).toEqual({
            height: '35px',
            borderStyle: 'solid',
            borderColor: 'rgb(153, 153, 153)',
            background: 'rgb(255, 255, 255)',
            radius: '2px'
        });
        expect(state.rowsLabel).toBe('Books: ');
        expect(state.rowsCount).toBe('1-10 / 18');
        expect(state.statusLabel).toBe('');
        expect(state.helpLabel).toBe('Help');
        expect(state.clearText).toBe('Clear');
        expect(state.loaderText).toBe('Loading rows...');
        expect(state.loaderDisplay).toBe('none');
        expect(state.loaderClass).toBe('loader');
        expect(state.loaderPosition).toBe('absolute');
        expect(state.loaderWeight).toBe('600');
        expect(state.loaderBackground).toBe('rgb(167, 167, 168)');
        expect(state.loaderRadius).toBe('10px');
        expect(state.loaderColor).toBe('rgb(255, 255, 255)');
        expect(state.loaderShadow).toBe('rgb(51, 51, 51) 1px 1px 0px');
        expect(state.loaderMessageWeight).toBe(state.loaderWeight);
        expect(state.loaderMessageColor).toBe(state.loaderColor);
        expect(state.loaderMessageShadow).toBe(state.loaderShadow);
        // The loader sits directly before the table and the no-results
        // message directly after it, where the legacy divs would be.
        expect(await legacyOverlayProbe(page, 'tf-loader', '#books', 'before'))
            .toEqual({ displaced: false, displacedAfterInjection: true });
        expect(await legacyOverlayProbe(
            page, 'tf-no-results', '#books', 'after'))
            .toEqual({ displaced: false, displacedAfterInjection: true });
        expect(state.pagerTotalPages).toBe('2');
        expect(state.visibleRows).toBe(10);
        expect(state.themeHref).toContain('default/default.css');

        // An impossible Title filter surfaces <tf-no-results> (inline
        // text filters apply on Enter); the clear button restores the
        // paged rows.
        await page.locator('#books input.flt').first().click();
        await page.keyboard.type('no-such-book-zzz');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => {
            const el = document.querySelector('tf-no-results');
            return el && getComputedStyle(el).display !== 'none' &&
                el.textContent.includes('No results');
        }, null, { timeout: 8000 });

        // The shipped stylesheet carries the shown message look (#1111):
        // the bridged host wears the `.no-results` box and the projected
        // content inherits it through the message-slot part. The page
        // carries no component presentation CSS.
        const shownNoResults = await page.evaluate(() => {
            const el = document.querySelector('tf-no-results');
            const hostStyle = getComputedStyle(el);
            const slotStyle = getComputedStyle(
                el.shadowRoot.querySelector('[part="message-slot"]'));
            return {
                className: el.className,
                hasContent: el.hasAttribute('has-content'),
                messageDisplay: getComputedStyle(
                    el.shadowRoot.querySelector('[part="message"]')).display,
                hostColor: hostStyle.color,
                hostFontSize: hostStyle.fontSize,
                hostPaddingTop: hostStyle.paddingTop,
                hostPaddingBottom: hostStyle.paddingBottom,
                hostTextAlign: hostStyle.textAlign,
                hostMaxHeight: hostStyle.maxHeight,
                hostBackground: hostStyle.backgroundColor,
                slotDisplay: slotStyle.display,
                slotColor: slotStyle.color,
                slotTextAlign: slotStyle.textAlign
            };
        });

        expect(shownNoResults.className).toBe('no-results');
        expect(shownNoResults.hasContent).toBe(true);
        expect(shownNoResults.messageDisplay).toBe('none');
        expect(shownNoResults.hostColor).toBe('rgb(51, 51, 51)');
        expect(shownNoResults.hostBackground).toBe('rgb(244, 244, 244)');
        expect(shownNoResults.hostTextAlign).toBe('center');
        expect(shownNoResults.hostPaddingTop)
            .toBe(shownNoResults.hostFontSize);
        expect(shownNoResults.hostPaddingBottom)
            .toBe(shownNoResults.hostFontSize);
        expect(shownNoResults.hostMaxHeight).toBe(
            `${parseFloat(shownNoResults.hostFontSize) * 5}px`);
        expect(shownNoResults.slotDisplay).toBe('block');
        expect(shownNoResults.slotColor)
            .toBe(shownNoResults.hostColor);
        expect(shownNoResults.slotTextAlign)
            .toBe(shownNoResults.hostTextAlign);

        // Filtering the Title column marks it through <tf-active-column>.
        const activeColumn = await page.evaluate(() => {
            const markers = Array.from(
                document.querySelectorAll('#books tf-active-column'));
            const active = markers.filter(
                (marker) => marker.hasAttribute('active'));
            const header = active[0] && active[0].closest('th');
            return {
                markerCount: markers.length,
                activeCount: active.length,
                activeFor: active[0] && active[0].getAttribute('for'),
                headerText: header && header.textContent.trim(),
                headerClass: header && header.className,
                activeCells: document.querySelectorAll(
                    '#books tbody td.activeCell').length
            };
        });
        expect(activeColumn.markerCount).toBe(6);
        expect(activeColumn.activeCount).toBe(1);
        expect(activeColumn.activeFor).toBe('books');
        expect(activeColumn.headerText).toBe('Title');
        expect(activeColumn.headerClass).toContain('activeHeader');
        expect(activeColumn.activeCells).toBeGreaterThan(0);

        await page.evaluate(() => {
            document.querySelector('tf-clear-button').shadowRoot
                .querySelector('[part="button"]').click();
        });
        await page.waitForFunction(() => {
            const el = document.querySelector('tf-no-results');
            const rows = Array.from(
                document.querySelectorAll('#books tbody tr'));
            return el && getComputedStyle(el).display === 'none' &&
                rows.filter((row) => row.offsetParent !== null)
                    .length === 10;
        }, null, { timeout: 8000 });

        const clearedActiveColumn = await page.evaluate(() => ({
            markers: document.querySelectorAll('#books tf-active-column')
                .length,
            active: document.querySelectorAll(
                '#books tf-active-column[active]').length,
            headerClass: document.querySelector('#books th.activeHeader') ?
                'activeHeader' : '',
            activeCells: document.querySelectorAll(
                '#books tbody td.activeCell').length
        }));
        expect(clearedActiveColumn).toEqual({
            markers: 6,
            active: 0,
            headerClass: '',
            activeCells: 0
        });

        // Paging puts the status message in the toolbar slot and
        // shows the loader over the table: the status host stays
        // inside the toolbar while the message is up, and the loader
        // box sits inside the table box. Both clear ~250ms after the
        // operation.
        await page.evaluate(() => {
            document.querySelector('tf-pager').shadowRoot
                .querySelector('[part="next"]').click();
        });
        await page.waitForFunction(() => {
            const host = document.querySelector('tf-status');
            const msg = host.shadowRoot
                .querySelector('[part="message"]');
            const h = host.getBoundingClientRect();
            const i = host.closest('.inf').getBoundingClientRect();
            const loader = document.querySelector('tf-loader');
            const l = loader.getBoundingClientRect();
            const t = document.querySelector('#books')
                .getBoundingClientRect();
            return msg.textContent.length > 0 &&
                h.top >= i.top && h.bottom <= i.bottom &&
                h.left >= i.left && h.right <= i.right &&
                getComputedStyle(loader).display !== 'none' &&
                l.left >= t.left && l.right <= t.right &&
                l.top >= t.top && l.bottom <= t.bottom;
        }, null, { timeout: 8000, polling: 10 });

        // The theme select swaps the theme stylesheet href and the
        // toolbar paint follows.
        await page.locator('div > select').selectOption('skyblue');
        await page.waitForFunction((prevBackground) => {
            const link = document.getElementById('TFdefault');
            return link.href.includes('skyblue/skyblue.css') &&
                getComputedStyle(document.querySelector('.inf'))
                    .backgroundColor !== prevBackground;
        }, state.infBackground, { timeout: 8000 });

        // The theme sheet recolours the select part (#1204).
        const skyblueSelect = await page.evaluate(() => {
            const select = document.querySelector('tf-dropdown').shadowRoot
                .querySelector('[part="select"]');
            const style = getComputedStyle(select);
            return {
                borderStyle: style.borderTopStyle,
                borderColor: style.borderTopColor
            };
        });
        expect(skyblueSelect).toEqual({
            borderStyle: 'solid',
            borderColor: 'rgb(164, 190, 212)'
        });

        await page.locator('div > select').selectOption('default');
        await page.waitForFunction(() => {
            const select = document.querySelector('tf-dropdown')
                .shadowRoot.querySelector('[part="select"]');
            return document.getElementById('TFdefault').href
                .includes('default/default.css') &&
                getComputedStyle(select).borderTopColor ===
                    'rgb(153, 153, 153)';
        }, null, { timeout: 8000 });

        expect(pageErrors).toEqual([]);
    });
