// Dropdown bridge gate (#1163): the demo page mounts the select
// filter of the first column and the multiple filter of the second
// column on <tf-dropdown>, using the legacy native <select> nowhere
// in the light DOM. The page lives in static/templates/ and is built
// into the gitignored demos/ by grunt build-demos; the Vite dev
// server that serves the repo root compiles the element module it
// imports.
//
// The gate conditions are silent-failure paths: the element is absent
// from both published bundles, so the page imports it; a
// `type="module"` script is deferred, so a bare tf.init() races the
// registration and falls back to legacy markup
// (src/modules/dropdown.js, TODO #965). Fails CI on regression.
const { test, expect } = require('./coverage');

const DEMO_PAGE = 'demos/tf-dropdown.html';

test(`dropdown mounts on <tf-dropdown>: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        // The element registered, so the deferred module loaded.
        await page.waitForFunction(
            () => Boolean(customElements.get('tf-dropdown'))
        );

        // The feature routed through the bridge: both hosts are in
        // the DOM with their open shadow roots, not legacy selects.
        await page.waitForSelector('tf-dropdown [part="select"]', {
            timeout: 15000
        });
        await expect(page.locator('tf-dropdown')).toHaveCount(2);

        // The rows counter routes through the element as well.
        await expect(page.locator('tf-rows-counter')).toHaveCount(1);

        // The status bar routes through the element as well.
        await expect(page.locator('tf-status')).toHaveCount(1);

        // The help trigger routes through the element as well.
        await expect(page.locator('tf-help')).toHaveCount(1);

        // The no-results message routes through the element as well.
        await expect(page.locator('tf-no-results')).toHaveCount(1);

        // The activity indicator routes through the element as well.
        await expect(page.locator('tf-loader')).toHaveCount(1);

        const result = await page.evaluate(() => {
            const hosts = document.querySelectorAll('tf-dropdown');
            const host = hosts[0];
            const multi = hosts[1];
            const selectOf = (el) =>
                el.shadowRoot.querySelector('[part="select"]');
            const select = selectOf(host);
            const multiSelect = selectOf(multi);
            const optionValues = (el) => Array.from(
                selectOf(el).options).map((option) => option.value);

            // Visual parity (#1204): the shipped stylesheet reaches
            // the select parts and the demo carries no component CSS.
            const styles = {
                hostBorderWidth: getComputedStyle(host).borderTopWidth,
                selectHeight: getComputedStyle(select).height,
                selectBorderWidth:
                    getComputedStyle(select).borderTopWidth,
                multiHeight: getComputedStyle(multiSelect).height
            };

            const rows = () => Array.from(
                document.querySelectorAll('#demo tbody tr')
            );
            const totalRows = rows().length;

            const before = {
                hostId: host.id,
                col: host.getAttribute('col'),
                className: host.className,
                accessibleLabel: host.getAttribute('accessible-label'),
                filled: host.getAttribute('filled'),
                countryValues: optionValues(host),
                multi: {
                    id: multi.id,
                    className: multi.className,
                    accessibleLabel:
                        multi.getAttribute('accessible-label'),
                    multiple: multiSelect.multiple,
                    title: multiSelect.title,
                    isoValues: optionValues(multi)
                }
            };

            // Benin is one of the countries in the tiny table; the
            // feature filters the table to Benin's rows.
            select.value = 'Benin';
            select.dispatchEvent(new Event('change', { bubbles: true }));
            const visibleBenin = rows().filter(
                (row) => row.offsetParent !== null
            );

            // The multiple filter narrows by iso code on top of the
            // country filter.
            Array.from(multiSelect.options).forEach((option) => {
                option.selected = ['BEN', 'BFA'].includes(option.value);
            });
            multiSelect.dispatchEvent(
                new Event('change', { bubbles: true }));
            const visibleAfterMulti = rows().filter(
                (row) => row.offsetParent !== null
            );

            const after = {
                value: host.value,
                countries: Array.from(new Set(visibleBenin.map(
                    (row) => row.cells[0].textContent))),
                visibleBenin: visibleBenin.length,
                multiValues: multi.getSelectedValues(),
                visibleAfterMulti: visibleAfterMulti.length
            };

            // Legacy markup is a light-DOM <select> in the filter
            // cell. The element renders its select in the shadow
            // root, so any light-DOM select inside the filter cell
            // belongs to the legacy path.
            const legacyLeftovers =
                host.parentElement.querySelectorAll('select').length;

            return {
                hosts: hosts.length,
                totalRows,
                before,
                after,
                styles,
                legacyLeftovers
            };
        });

        expect(result.hosts).toBe(2);
        expect(result.totalRows).toBe(38);
        expect(result.before.hostId).toBe('flt0_demo');
        expect(result.before.col).toBe('0');
        expect(result.before.className).toBe('flt');
        expect(result.before.accessibleLabel).toBe('country');
        expect(result.before.filled).toBe('1');
        expect(result.before.countryValues).toEqual([
            '', 'Benin', 'Burkina Faso', 'El Salvador', 'Russia',
            'Rwanda', 'Slovak Republic', 'Slovenia', 'Zambia', 'Zimbabwe'
        ]);
        expect(result.before.multi).toEqual({
            id: 'flt1_demo',
            className: 'flt_multi',
            accessibleLabel: 'iso',
            multiple: true,
            title: 'Use Ctrl/Cmd key for multiple selections',
            isoValues: ['', 'BEN', 'BFA', 'RUS', 'RWA', 'SLV', 'SVK',
                'SVN', 'ZMB', 'ZWE']
        });
        expect(result.after.value).toBe('Benin');
        expect(result.after.countries).toEqual(['Benin']);
        expect(result.after.visibleBenin).toBe(3);
        expect(result.after.multiValues).toEqual(['BEN', 'BFA']);
        expect(result.after.visibleAfterMulti).toBe(3);
        expect(result.styles).toEqual({
            hostBorderWidth: '0px',
            selectHeight: '35px',
            selectBorderWidth: '1px',
            multiHeight: '90px'
        });
        expect(result.legacyLeftovers).toBe(0);
        expect(pageErrors).toEqual([]);
    });
