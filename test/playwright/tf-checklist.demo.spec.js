// Checklist bridge gate (#930): the demo page mounts the checklist filter
// of the first column on <tf-checklist>, using the legacy div/ul/li
// structure nowhere. The element renders the legacy always-visible
// `.div_checklist` box, with no trigger or popover. The page lives in
// static/templates/ and is built into the gitignored demos/ by grunt
// build-demos; the Vite dev server that serves the repo root compiles the
// element module it imports.
//
// The gate conditions are silent-failure paths: the element is absent
// from both published bundles, so the page imports it; a
// `type="module"` script is deferred, so a bare tf.init() races the
// registration and falls back to legacy markup
// (src/modules/checkList.js, TODO #965). Fails CI on regression.
const { test, expect } = require('./coverage');
const { legacyOverlayProbe } = require('./legacyOverlayProbe');

const DEMO_PAGE = 'demos/tf-checklist.html';

test(`checklist mounts on <tf-checklist>: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        // The element registered, so the deferred module loaded.
        await page.waitForFunction(
            () => Boolean(customElements.get('tf-checklist'))
        );

        // The feature routed through the bridge: the host is in the DOM
        // with its open shadow root, not the legacy div/ul/li structure.
        await page.waitForSelector('tf-checklist [part="listbox"]', {
            timeout: 15000
        });

        // The drop-down filter of the second column routes through
        // <tf-dropdown> as well (#1163).
        await page.waitForSelector('tf-dropdown [part="select"]', {
            timeout: 15000
        });
        await expect(page.locator('tf-dropdown')).toHaveCount(1);

        // The rows counter routes through the element as well.
        await expect(page.locator('tf-rows-counter')).toHaveCount(1);

        // The status bar routes through the element as well.
        await expect(page.locator('tf-status')).toHaveCount(1);

        // The help trigger routes through the element as well.
        await expect(page.locator('tf-help')).toHaveCount(1);
        const helpLabel = await page.evaluate(() => {
            const host = document.querySelector('tf-help');
            const trigger = host && host.shadowRoot &&
                host.shadowRoot.querySelector('[part="trigger"]');
            return trigger ? trigger.getAttribute('aria-label') : null;
        });
        expect(helpLabel).toBe('Help');

        // The no-results message routes through the element as well
        // (#1111): the host carries the legacy class and the default
        // content through the slot, and sits directly after the table
        // where the legacy div would be.
        await expect(page.locator('tf-no-results')).toHaveCount(1);
        const noResults = await page.evaluate(() => {
            const host = document.querySelector('tf-no-results');
            return {
                className: host.className,
                hasContent: host.hasAttribute('has-content'),
                text: host.textContent.trim()
            };
        });
        expect(noResults).toEqual({
            className: 'no-results',
            hasContent: true,
            text: 'No results'
        });
        const noResultsPosition = await legacyOverlayProbe(
            page, 'tf-no-results', '#demo', 'after');
        expect(noResultsPosition).toEqual({
            displaced: false,
            displacedAfterInjection: true
        });

        // The activity indicator routes through the element as well
        // (#1102): the host carries the legacy class and its message
        // part, and sits directly before the table where the legacy div
        // would be.
        await expect(page.locator('tf-loader')).toHaveCount(1);
        const loader = await page.evaluate(() => {
            const host = document.querySelector('tf-loader');
            return {
                className: host.className,
                hasMessage: Boolean(host.shadowRoot &&
                    host.shadowRoot.querySelector('[part="message"]'))
            };
        });
        expect(loader).toEqual({
            className: 'loader',
            hasMessage: true
        });
        const loaderPosition = await legacyOverlayProbe(
            page, 'tf-loader', '#demo', 'before');
        expect(loaderPosition).toEqual({
            displaced: false,
            displacedAfterInjection: true
        });

        const result = await page.evaluate(() => {
            const dropdown = document.querySelector('tf-dropdown');
            const dropdownSelect = dropdown.shadowRoot.querySelector(
                '[part="select"]');
            const dropdownState = {
                id: dropdown.id,
                col: dropdown.getAttribute('col'),
                className: dropdown.className,
                accessibleLabel:
                    dropdown.getAttribute('accessible-label'),
                filled: dropdown.getAttribute('filled'),
                firstValue: dropdownSelect.options[0].value,
                options: dropdownSelect.options.length,
                legacySelects:
                    dropdown.parentElement.querySelectorAll('select').length
            };

            const host = document.querySelector('tf-checklist');
            const sr = host.shadowRoot;
            const listbox = sr.querySelector('[part="listbox"]');
            const placeholder = sr.querySelector('[part="placeholder"]');

            const option = (text) => Array.from(
                sr.querySelectorAll('[part~="option"]')
            ).find((el) =>
                el.querySelector('[part="option-text"]').textContent === text);

            // Visual parity (#1082): the shipped stylesheet reaches the
            // checklist parts and the demo carries no component CSS.
            const firstOption = sr.querySelector('[part~="option"]');
            const checklistStyles = {
                hostDisplay: getComputedStyle(host).display,
                hostBorderWidth: getComputedStyle(host).borderTopWidth,
                listboxHeight: getComputedStyle(listbox).height,
                listboxBorderWidth:
                    getComputedStyle(listbox).borderTopWidth,
                optionPadding: getComputedStyle(firstOption).padding,
                checkboxWidth: getComputedStyle(
                    firstOption.querySelector('[part="option-checkbox"]')
                ).width
            };

            const rows = () => Array.from(
                document.querySelectorAll('#demo tbody tr')
            );

            const totalRows = rows().length;
            const before = {
                listboxLabel: host.getAttribute('accessible-listbox-label'),
                role: listbox.getAttribute('role'),
                multiselectable: listbox.getAttribute('aria-multiselectable'),
                placeholderHidden: placeholder.hidden
            };

            // Angola is one of the first countries in the table; the
            // `selection-change` handler `onCESelectionChange()` filters
            // the table to Angola's rows.
            option('Angola').click();
            const visibleRows = rows().filter(
                (row) => row.offsetParent !== null
            );
            const countries = new Set(visibleRows.map(
                (row) => row.cells[0].textContent
            ));

            const after = {
                values: host.getSelectedValues(),
                selected: option('Angola').getAttribute('aria-selected'),
                visible: visibleRows.length,
                countries: Array.from(countries)
            };

            // Legacy markup is a light-DOM <div> container holding a
            // <ul>/<li> list. The element renders its listbox in the
            // shadow root, so any of those nodes inside the filter cell
            // belongs to the legacy path, whatever classes it carries.
            const legacyLeftovers =
                host.parentElement.querySelectorAll('div, ul, li').length;

            return {
                hostTag: host.tagName,
                hostId: host.id,
                col: host.getAttribute('col'),
                totalRows,
                before,
                after,
                checklistStyles,
                legacyLeftovers,
                dropdownState
            };
        });

        expect(result.hostTag).toBe('TF-CHECKLIST');
        expect(result.hostId).toBe('flt0_demo');
        expect(result.col).toBe('0');
        expect(result.totalRows).toBe(1176);
        expect(result.before.listboxLabel).toBe('country options');
        expect(result.before.role).toBe('listbox');
        expect(result.before.multiselectable).toBe('true');
        expect(result.before.placeholderHidden).toBe(true);
        expect(result.after.values).toEqual(['Angola']);
        expect(result.after.selected).toBe('true');
        expect(result.after.visible).toBeLessThan(result.totalRows);
        expect(result.after.countries).toEqual(['Angola']);
        expect(result.checklistStyles).toEqual({
            hostDisplay: 'block',
            hostBorderWidth: '0px',
            listboxHeight: '90px',
            listboxBorderWidth: '1px',
            optionPadding: '1px',
            checkboxWidth: '13px'
        });
        expect(result.legacyLeftovers).toBe(0);
        expect(result.dropdownState.id).toBe('flt1_demo');
        expect(result.dropdownState.col).toBe('1');
        expect(result.dropdownState.className).toBe('flt');
        expect(result.dropdownState.accessibleLabel).toBe('iso');
        expect(result.dropdownState.filled).toBe('1');
        expect(result.dropdownState.firstValue).toBe('');
        expect(result.dropdownState.options).toBeGreaterThan(1);
        expect(result.dropdownState.legacySelects).toBe(0);
        expect(pageErrors).toEqual([]);
    });
