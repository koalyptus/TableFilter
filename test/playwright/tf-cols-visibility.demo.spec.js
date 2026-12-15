// Component demo gate: the demo page mounts <tf-cols-visibility> through
// the colsVisibility bridge in a real TableFilter page — the dedicated
// template — with the trigger, the checkbox popover and the extension API
// working from config. The page lives in static/templates/ and is built
// into the gitignored demos/ by grunt build-demos; the Vite dev server
// that serves the repo root compiles the element module it imports and
// serves the shipped colsVisibility.css the page links. Fails CI on
// regression.
const { test, expect } = require('./coverage');

const DEMO_PAGE = 'demos/tf-cols-visibility.html';

test(`cols visibility mounts through the bridge: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        // Waits until the deferred module registers the element and the
        // bridge builds the host.
        await page.waitForFunction(
            () => Boolean(customElements.get('tf-cols-visibility'))
        );
        await page.waitForSelector('tf-cols-visibility [part="trigger"]', {
            timeout: 15000
        });

        await expect(page.locator('tf-cols-visibility')).toHaveCount(1);

        const result = await page.evaluate(() => {
            const host = document.querySelector('tf-cols-visibility');
            const sr = host.shadowRoot;
            const ext = window.tf.extension('colsVisibility');
            const boxes = () => sr.querySelectorAll(
                'li:not([data-tick-all]) input');
            const firstRow = document.querySelector('#demo tbody tr');

            const initial = {
                className: host.className,
                triggerText: sr.querySelector('[part="trigger-text"]')
                    .textContent,
                tooltip: sr.querySelector('[part="trigger"]')
                    .getAttribute('title'),
                intro: sr.querySelector('[part="intro"]').textContent,
                tickAllText: sr.querySelector(
                    '[data-tick-all="true"] [part="item-text"]')
                    .textContent,
                optionTexts: Array.from(sr.querySelectorAll(
                    'li:not([data-tick-all]) [part="item-text"]'))
                    .map((n) => n.textContent),
                checked: host.getCheckedValues(),
                hiddenCols: ext.getHiddenCols().slice(),
                cell3Display: firstRow.cells[3].style.display,
                cell5Display: firstRow.cells[5].style.display
            };

            sr.querySelector('[part="trigger"]').click();
            const popup = sr.querySelector('[part="popover"]');
            const popupStyle = getComputedStyle(popup);
            const popupRect = popup.getBoundingClientRect();
            const hit = document.elementFromPoint(
                popupRect.left + popupRect.width / 2,
                popupRect.top + popupRect.height / 2);
            const opened = {
                open: host.hasAttribute('open'),
                hidden: popup.hidden,
                width: popupStyle.width,
                paddingTop: popupStyle.paddingTop,
                hitHost: hit === host
            };

            boxes()[0].click();
            const hidFirst = {
                checked: host.getCheckedValues(),
                hiddenCols: ext.getHiddenCols().slice()
            };

            boxes()[3].click();
            const showedFourth = {
                checked: host.getCheckedValues(),
                hiddenCols: ext.getHiddenCols().slice()
            };

            sr.querySelector('[part="close"]').click();
            const closed = { open: host.hasAttribute('open') };

            return { defined: Boolean(customElements.get(
                'tf-cols-visibility')), initial, opened, hidFirst,
            showedFourth, closed };
        });

        expect(result.defined).toBe(true);
        expect(result.initial).toEqual({
            className: 'colVisSpan',
            triggerText: 'Columns\u25BC',
            tooltip: 'Columns visibility manager',
            intro: 'Columns: ',
            tickAllText: 'Select all:',
            optionTexts: ['Rank', 'Continent/Region',
                'Country / Territory', 'Area (km\u00B2)', '% of Total',
                'Notes'],
            checked: ['3', '5'],
            hiddenCols: [3, 5],
            cell3Display: 'none',
            cell5Display: 'none'
        });
        expect(result.opened).toEqual({
            open: true, hidden: false, width: '250px', paddingTop: '10px',
            hitHost: true
        });
        expect(result.hidFirst).toEqual({
            checked: ['0', '3', '5'], hiddenCols: [3, 5, 0]
        });
        expect(result.showedFourth).toEqual({
            checked: ['0', '5'], hiddenCols: [5, 0]
        });
        expect(result.closed).toEqual({ open: false });

        await page.getByRole('button', { name: 'Show Column 0' }).click();
        await page.getByRole('button', { name: 'Hide Column 0' }).click();
        await page.getByRole('button', { name: 'Toggle Column 2' }).click();

        const afterApi = await page.evaluate(() => {
            const host = document.querySelector('tf-cols-visibility');
            return {
                checked: host.getCheckedValues(),
                hiddenCols: window.tf.extension('colsVisibility')
                    .getHiddenCols().slice()
            };
        });
        expect(afterApi).toEqual({
            checked: ['0', '2', '5'], hiddenCols: [5, 0, 2]
        });
        expect(pageErrors).toEqual([]);
    });

test('cols visibility keyboard flow on the demo page', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(`/${DEMO_PAGE}`);
    await page.waitForSelector('tf-cols-visibility [part="trigger"]', {
        timeout: 15000
    });

    await page.locator('tf-cols-visibility [part="trigger"]').click();
    await page.waitForFunction(() => document
        .querySelector('tf-cols-visibility').hasAttribute('open'));

    // Space on the focused tick-all checkbox hides every column.
    await page.keyboard.press('Space');
    const afterSpace = await page.evaluate(() => window.tf
        .extension('colsVisibility').getHiddenCols().slice().sort());
    expect(afterSpace).toEqual([0, 1, 2, 3, 4, 5]);

    // Escape closes the popover and returns focus to the trigger.
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
        const host = document.querySelector('tf-cols-visibility');
        return !host.hasAttribute('open') &&
            host.shadowRoot.activeElement ===
                host.shadowRoot.querySelector('[part="trigger"]');
    });

    // Enter on the focused trigger reopens the popover.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document
        .querySelector('tf-cols-visibility').hasAttribute('open'));

    // A pointer press outside the host closes the popover.
    await page.mouse.click(5, 5);
    await page.waitForFunction(() => !document
        .querySelector('tf-cols-visibility').hasAttribute('open'));

    expect(pageErrors).toEqual([]);
});
