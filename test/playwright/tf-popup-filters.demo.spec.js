// Pop-up filter bridge gate (#921): the demo page mounts the legacy
// `popup_filters` configuration on <tf-popup-filter>, so every filterable
// column gets a button trigger and its filter runs inside the element
// popup. The page lives in static/templates/ and is built into the
// gitignored demos/ by grunt build-demos; the Vite dev server that serves
// the repo root compiles the element module the page imports.
//
// The gate conditions are silent-failure paths: the element is absent from
// both published bundles, so the page imports it, and a `type="module"`
// script is deferred, so a bare tf.init() races the registration and falls
// back to legacy markup. Fails CI on regression.
const { test, expect } = require('./coverage');
const { legacyOverlayProbe } = require('./legacyOverlayProbe');

const DEMO_PAGE = 'demos/tf-popup-filters.html';

test(`popup filters mount on <tf-popup-filter>: ${DEMO_PAGE}`,
    async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);

        await page.waitForFunction(
            () => Boolean(customElements.get('tf-popup-filter')));
        await page.waitForSelector('tf-popup-filter button[slot="trigger"]',
            { timeout: 15000 });

        // The select filter routes through <tf-dropdown> as well (#1163);
        // it starts inside the closed popup, so it is only attached.
        await page.waitForSelector('tf-dropdown [part="select"]', {
            timeout: 15000,
            state: 'attached'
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
        expect(await legacyOverlayProbe(
            page, 'tf-no-results', '#demo', 'after'))
            .toEqual({ displaced: false, displacedAfterInjection: true });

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
        expect(await legacyOverlayProbe(page, 'tf-loader', '#demo', 'before'))
            .toEqual({ displaced: false, displacedAfterInjection: true });

        const initial = await page.evaluate(() => {
            const hosts = Array.from(
                document.querySelectorAll('tf-popup-filter'));
            const sortHeaders = Array.from(
                document.querySelectorAll('tf-sort-header'));
            return {
                hosts: hosts.length,
                columns: hosts.map((host) => host.closest('th').cellIndex),
                inHeader: hosts.every((host) => host.closest('thead')),
                shadowPopups: hosts.filter((host) =>
                    host.shadowRoot &&
                    host.shadowRoot.querySelector('[part="popup"]')).length,
                popupLabels: hosts.map((host) =>
                    host.getAttribute('accessible-popup-label')),
                checklistElement:
                    Boolean(hosts[2].querySelector('tf-checklist')),
                checklistOptions: hosts[2].querySelector('tf-checklist')
                    .shadowRoot.querySelectorAll('[part~="option"]').length,
                dropdownElement:
                    Boolean(hosts[1].querySelector('tf-dropdown')),
                dropdownOptions: hosts[1].querySelector('tf-dropdown')
                    .shadowRoot.querySelector('[part="select"]')
                    .options.length,
                legacySelects:
                    hosts[1].querySelectorAll('select').length,
                legacyPlaceholders:
                    document.querySelectorAll('div.popUpPlaceholder').length,
                legacyPlaceholderColumn:
                    document.querySelector('div.popUpPlaceholder')
                        .closest('th').cellIndex,
                legacyIcons: document.querySelectorAll('span.ci').length,
                sortHeaders: sortHeaders.length,
                sortHeadersInHeader: sortHeaders.every((host) =>
                    host.closest('thead'))
            };
        });

        const result = await page.evaluate(() => {
            const hosts = Array.from(
                document.querySelectorAll('tf-popup-filter'));
            const checklistHost = hosts[2];
            const container = checklistHost.querySelector('.popUpFilter');
            const slotted =
                checklistHost.querySelector('button[slot="trigger"]');

            checklistHost.querySelector('button[slot="trigger"]').click();
            // Visual parity (#1120): the shipped stylesheet reaches the
            // popup and trigger parts and the demo carries no component
            // presentation CSS of its own. The popup part carries the
            // legacy div.popUpFilter box; the projected container
            // renders inside it without a second box, and the slotted
            // trigger carries no button chrome.
            const popup = checklistHost.shadowRoot
                .querySelector('[part="popup"]');
            const popupStyle = getComputedStyle(popup);
            const containerStyle = getComputedStyle(container);
            const slottedStyle = getComputedStyle(slotted);
            const shipped = {
                popupWidth: popupStyle.width,
                popupBackground: popupStyle.backgroundColor,
                popupBorderColor: popupStyle.borderTopColor,
                popupShadow: popupStyle.boxShadow,
                popupPadding: popupStyle.paddingTop,
                containerPosition: containerStyle.position,
                containerBackground: containerStyle.backgroundColor,
                containerBorder: containerStyle.borderTopWidth,
                containerShadow: containerStyle.boxShadow,
                slottedBackground: slottedStyle.backgroundColor,
                slottedBorder: slottedStyle.borderTopWidth,
                slottedPadding: slottedStyle.paddingTop,
                hostPosition: getComputedStyle(checklistHost).position
            };
            const opened = {
                hasOpen: checklistHost.hasAttribute('open'),
                popupHidden: checklistHost.shadowRoot
                    .querySelector('[part="popup"]').hidden,
                display: container.style.display
            };

            checklistHost.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape',
                bubbles: true,
                composed: true
            }));
            const closed = {
                hasOpen: checklistHost.hasAttribute('open'),
                display: container.style.display
            };

            const select = hosts[1].querySelector('tf-dropdown')
                .shadowRoot.querySelector('[part="select"]');
            select.value = 'RUS';
            select.dispatchEvent(new Event('change', { bubbles: true }));

            return { opened, closed, shipped };
        });

        await page.waitForFunction(() => {
            const rows = Array.from(
                document.querySelectorAll('#demo tbody tr'));
            return rows.filter((row) => row.offsetParent !== null)
                .length === 3;
        }, { timeout: 8000 });

        expect(initial).toEqual({
            hosts: 8,
            columns: [0, 1, 2, 3, 4, 5, 6, 7],
            inHeader: true,
            shadowPopups: 8,
            popupLabels: Array(8).fill('Column filter'),
            checklistElement: true,
            checklistOptions: 8,
            dropdownElement: true,
            dropdownOptions: 10,
            legacySelects: 0,
            // col_8 has no filter, so it keeps the legacy container and no
            // trigger.
            legacyPlaceholders: 1,
            legacyPlaceholderColumn: 8,
            legacyIcons: 0,
            sortHeaders: 9,
            sortHeadersInHeader: true
        });
        expect(result.opened).toEqual({
            hasOpen: true,
            popupHidden: false,
            display: 'block'
        });
        expect(result.closed).toEqual({
            hasOpen: false,
            display: 'none'
        });
        expect(result.shipped).toEqual({
            popupWidth: '100px',
            popupBackground: 'rgb(234, 234, 234)',
            popupBorderColor: 'rgb(234, 234, 234)',
            popupShadow: 'rgb(136, 136, 136) 3px 3px 2px 0px',
            popupPadding: '0px',
            containerPosition: 'static',
            containerBackground: 'rgba(0, 0, 0, 0)',
            containerBorder: '0px',
            containerShadow: 'none',
            slottedBackground: 'rgba(0, 0, 0, 0)',
            slottedBorder: '0px',
            slottedPadding: '0px',
            hostPosition: 'relative'
        });
        expect(pageErrors).toEqual([]);
    });
