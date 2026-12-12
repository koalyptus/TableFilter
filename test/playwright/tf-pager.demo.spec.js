// Paging bridge gate (#926, #1042): the demo page mounts Paging on
// <tf-pager> and the results-per-page selector on <tf-results-per-page>,
// using the legacy spans and selects nowhere, and Loader on <tf-loader>
// with its `text` configured. The page lives in static/templates/ and is
// built into the gitignored demos/ by grunt build-demos; the Vite dev
// server that serves the repo root compiles the element modules it
// imports.
//
// The gate conditions are silent-failure paths: the elements are absent
// from both published bundles, so the page imports them; a
// `type="module"` script is deferred, so a bare tf.init() races the
// registration and falls back to legacy markup; and the pager bridge only
// uses the element when no `btn_*_page_html` is configured
// (src/modules/paging.js, TODO #965). Fails CI on regression.
const { test, expect } = require('./coverage');
const { legacyOverlayProbe } = require('./legacyOverlayProbe');

const DEMO_PAGE = 'demos/tf-pager.html';

test(`paging mounts on <tf-pager>: ${DEMO_PAGE}`, async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(`/${DEMO_PAGE}`);

    // The elements registered, so the deferred modules loaded.
    await page.waitForFunction(
        () => Boolean(customElements.get('tf-pager')) &&
            Boolean(customElements.get('tf-loader')) &&
            Boolean(customElements.get('tf-results-per-page'))
    );

    // The feature routed through the bridge: the host is in the DOM with
    // its open shadow root, not the legacy select and button spans.
    await page.waitForSelector('tf-pager [part="next"]', {
        timeout: 15000
    });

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
    expect(await legacyOverlayProbe(page, 'tf-no-results', '#demo', 'after'))
        .toEqual({ displaced: false, displacedAfterInjection: true });

    // Loader mounts hidden (init calls show(NONE) after closeDelay) and
    // carries the configured text in the element's message part.
    await page.waitForFunction(() => {
        const el = document.querySelector('tf-loader');
        return el && getComputedStyle(el).display === 'none';
    }, { timeout: 15000 });

    const loaderAtRest = await page.evaluate(() => {
        const el = document.querySelector('tf-loader');
        const message = el.shadowRoot.querySelector('[part=message]');
        // The shipped default-theme loader styles reach the bridged host
        // and message part (#1102): the `.loader` class carries the box
        // and typography, and the message part inherits them.
        const hostStyle = getComputedStyle(el);
        const messageStyle = getComputedStyle(message);
        return {
            tag: el.nodeName,
            className: el.className,
            text: el.getAttribute('text'),
            message: message.textContent,
            messageHidden: message.hidden,
            position: hostStyle.position,
            zIndex: hostStyle.zIndex,
            fontWeight: hostStyle.fontWeight,
            backgroundColor: hostStyle.backgroundColor,
            borderRadius: hostStyle.borderTopLeftRadius,
            color: hostStyle.color,
            textShadow: hostStyle.textShadow,
            messageWeight: messageStyle.fontWeight,
            messageColor: messageStyle.color,
            messageShadow: messageStyle.textShadow,
            messageMargin: messageStyle.marginTop
        };
    });

    // The host attributes are driven by the feature
    // (src/modules/paging.js), so the page state is asserted through them.
    const result = await page.evaluate(async () => {
        const host = document.querySelector('tf-pager');
        const sr = host.shadowRoot;
        const resultsHost = document.querySelector('tf-results-per-page');
        const resultsSelect = resultsHost.shadowRoot
            .querySelector('[part="results-select"]');

        // Visual parity (#1080): the shipped stylesheet reaches the parts
        // and the demo carries no pager presentation CSS of its own. The
        // default icons come from the theme GIFs on the button parts.
        const navStyle = getComputedStyle(sr.querySelector('[part="nav"]'));
        const nextStyle = getComputedStyle(sr.querySelector('[part="next"]'));
        const pageTextStyle = getComputedStyle(
            sr.querySelector('[part="page-text"]'));
        const pagerStyles = {
            navDisplay: navStyle.display,
            nextHeight: nextStyle.height,
            nextWidth: nextStyle.width,
            nextBorder: nextStyle.borderTopWidth,
            nextBackgroundColor: nextStyle.backgroundColor,
            nextFontWeight: nextStyle.fontWeight,
            pageTextPadding: pageTextStyle.padding
        };
        const pagerIcon = {
            backgroundImage: nextStyle.backgroundImage,
            text: sr.querySelector('[part="next"]').textContent.trim(),
            label: sr.querySelector('[part="next"]').getAttribute('aria-label')
        };

        const resultsBefore = {
            tag: resultsHost.nodeName,
            className: resultsHost.className,
            label: resultsHost.shadowRoot
                .querySelector('[part="results-text"]').textContent,
            options: Array.from(resultsSelect.options)
                .map((option) => option.value),
            selected: resultsSelect.value,
            attr: resultsHost.getAttribute('page-length')
        };

        // Visual parity (#1081): the shipped stylesheet reaches the
        // results-per-page parts and the demo carries no CSS of its own.
        const resultsSelectStyle = getComputedStyle(resultsSelect);
        const resultsStyles = {
            selectHeight: resultsSelectStyle.height,
            selectMargin: resultsSelectStyle.margin,
            selectBorder: resultsSelectStyle.borderTopWidth,
            selectBackgroundColor: resultsSelectStyle.backgroundColor,
            selectVerticalAlign: resultsSelectStyle.verticalAlign
        };

        // Visual parity (#1079): the clear button routes through the
        // element and the shipped stylesheet styles the text part. The
        // demo carries no clear-button presentation CSS of its own.
        const clearHost = document.querySelector('tf-clear-button');
        const clearButton = clearHost && clearHost.shadowRoot &&
            clearHost.shadowRoot.querySelector('button');
        const clearStyle = clearButton ? getComputedStyle(clearButton) : null;
        const clearStyles = clearButton ? {
            text: clearHost.getAttribute('text'),
            paddingTop: clearStyle.paddingTop,
            paddingLeft: clearStyle.paddingLeft,
            fontWeight: clearStyle.fontWeight,
            lineHeight: clearStyle.lineHeight,
            borderTopWidth: clearStyle.borderTopWidth,
            backgroundColor: clearStyle.backgroundColor,
            backgroundImage: clearStyle.backgroundImage
        } : null;

        // 1177 rows (countries-table partial) at length 10.
        const totalPages = host.getAttribute('total-pages');

        const before = host.getAttribute('page');

        const loader = document.querySelector('tf-loader');
        let loaderShown = getComputedStyle(loader).display !== 'none';
        let loaderOverTable = false;
        const loaderObserver = new MutationObserver(() => {
            if (getComputedStyle(loader).display !== 'none') {
                loaderShown = true;
                const l = loader.getBoundingClientRect();
                const t = document.querySelector('#demo')
                    .getBoundingClientRect();
                loaderOverTable = l.left >= t.left &&
                    l.right <= t.right &&
                    l.top >= t.top && l.bottom <= t.bottom;
            }
        });
        loaderObserver.observe(loader, {
            attributes: true,
            attributeFilter: ['style', 'class', 'hidden']
        });

        sr.querySelector('[part="next"]').click();
        const afterNext = host.getAttribute('page');

        // The shadow `change` is not composed, so the element relays the
        // pick as `page-change` (it reads `selectedIndex`, tf-pager.js).
        const slc = sr.querySelector('[part="page-select"]');
        slc.selectedIndex = 4;
        slc.dispatchEvent(new Event('change', { bubbles: true }));
        const afterSelect = host.getAttribute('page');

        // Page 5 holds rows 41-50; the feature hides the rest.
        const visible = Array.from(
            document.querySelectorAll('#demo tbody tr')
        ).filter((row) => row.offsetParent !== null).length;

        // The results element relays the shadow `change` as
        // `page-length-change`; the feature rewrites the pager state.
        resultsSelect.selectedIndex = 1;
        resultsSelect.dispatchEvent(new Event('change', { bubbles: true }));
        const afterLength = {
            attr: resultsHost.getAttribute('page-length'),
            totalPages: host.getAttribute('total-pages'),
            page: host.getAttribute('page'),
            visible: Array.from(
                document.querySelectorAll('#demo tbody tr')
            ).filter((row) => row.offsetParent !== null).length
        };

        // Legacy setResultsPerPageLegacy() renders the label as a <span>
        // immediately followed by the <select> (src/modules/paging.js).
        // The hosts render their controls in shadow roots, so `children`
        // reads only light-DOM siblings.
        const isLegacyResults = (node) =>
            (node.nodeName === 'SPAN' &&
                node.nextElementSibling &&
                node.nextElementSibling.nodeName === 'SELECT') ||
            (node.nodeName === 'SELECT' &&
                node.previousElementSibling &&
                node.previousElementSibling.nodeName === 'SPAN');
        const legacyResultsCount = () => Array.from(
            resultsHost.parentElement.children
        ).filter(isLegacyResults).length;
        const legacyResultsLeftovers = legacyResultsCount();
        // A label and selector added beside the host are counted.
        const injectedLabel = document.createElement('span');
        const injectedResults = document.createElement('select');
        resultsHost.parentElement.append(injectedLabel, injectedResults);
        const legacyResultsAfterInjection = legacyResultsCount();
        injectedLabel.remove();
        injectedResults.remove();

        // Legacy initLegacy() appends its spans, selector and buttons to
        // the pager container (src/modules/paging.js). The element renders
        // those controls in its shadow root and leaves only the host in
        // the container.
        const legacyCount = () => Array.from(host.parentElement.children)
            .filter((node) => node.nodeName !== 'TF-PAGER').length;
        const legacyLeftovers = legacyCount();
        // A selector added beside the host is counted.
        const injected = document.createElement('select');
        host.parentElement.appendChild(injected);
        const legacyLeftoversAfterInjection = legacyCount();
        injected.remove();

        // Records loader visibility from attribute changes during paging.
        await new Promise((resolve) => {
            const deadline = performance.now() + 1000;
            const check = () => {
                if (loaderShown || performance.now() > deadline) {
                    resolve();
                } else {
                    setTimeout(check, 10);
                }
            };
            check();
        });
        loaderObserver.disconnect();

        return {
            selectorTag: slc.tagName,
            totalPages,
            before,
            afterNext,
            afterSelect,
            visible,
            resultsBefore,
            afterLength,
            legacyResultsLeftovers,
            legacyResultsAfterInjection,
            legacyLeftovers,
            legacyLeftoversAfterInjection,
            loaderShown,
            loaderOverTable,
            pagerStyles,
            pagerIcon,
            resultsStyles,
            clearStyles
        };
    });

    // The loader hides again once the close delay elapses.
    await page.waitForFunction(() => {
        const el = document.querySelector('tf-loader');
        return el && getComputedStyle(el).display === 'none';
    }, { timeout: 5000 });

    expect(result.selectorTag).toBe('SELECT');
    expect(result.totalPages).toBe('118');
    expect(result.before).toBe('1');
    expect(result.afterNext).toBe('2');
    expect(result.afterSelect).toBe('5');
    expect(result.visible).toBe(10);
    expect(result.resultsBefore).toEqual({
        tag: 'TF-RESULTS-PER-PAGE',
        className: 'rspg rspgSpan',
        label: 'Records: ',
        options: ['10', '25', '50', '100'],
        selected: '10',
        attr: '10'
    });
    expect(result.afterLength).toEqual({
        attr: '25', totalPages: '48', page: '5', visible: 25
    });
    expect(result.legacyResultsLeftovers).toBe(0);
    expect(result.legacyResultsAfterInjection).toBe(2);
    expect(result.legacyLeftovers).toBe(0);
    expect(result.legacyLeftoversAfterInjection).toBe(1);
    expect(result.pagerStyles).toEqual({
        navDisplay: 'inline-flex',
        nextHeight: '35px',
        nextWidth: '35px',
        nextBorder: '0px',
        nextBackgroundColor: 'rgba(0, 0, 0, 0)',
        nextFontWeight: '700',
        pageTextPadding: '0px 5px'
    });
    expect(result.pagerIcon.backgroundImage)
        .toContain('btn_next_page.gif');
    expect(result.pagerIcon.text).toBe('');
    expect(result.pagerIcon.label).toBe('Next page');
    expect(result.resultsStyles).toEqual({
        selectHeight: '35px',
        selectMargin: '0px 0px 0px 5px',
        selectBorder: '1px',
        selectBackgroundColor: 'rgb(255, 255, 255)',
        selectVerticalAlign: 'middle'
    });
    expect(result.clearStyles).toEqual({
        text: 'Clear',
        paddingTop: '5px',
        paddingLeft: '5px',
        fontWeight: expect.stringMatching(/^(normal|400)$/),
        lineHeight: '35px',
        borderTopWidth: '0px',
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backgroundImage: 'none'
    });
    expect(result.loaderShown).toBe(true);
    expect(result.loaderOverTable).toBe(true);
    expect(loaderAtRest).toEqual({
        tag: 'TF-LOADER',
        className: 'loader',
        text: 'Loading rows...',
        message: 'Loading rows...',
        messageHidden: false,
        position: 'absolute',
        zIndex: '1000',
        fontWeight: '600',
        backgroundColor: 'rgb(167, 167, 168)',
        borderRadius: '10px',
        color: 'rgb(255, 255, 255)',
        textShadow: 'rgb(51, 51, 51) 1px 1px 0px',
        messageWeight: '600',
        messageColor: 'rgb(255, 255, 255)',
        messageShadow: 'rgb(51, 51, 51) 1px 1px 0px',
        messageMargin: '0px'
    });
    // The loader sits directly before the table where the legacy div
    // would be.
    expect(await legacyOverlayProbe(page, 'tf-loader', '#demo', 'before'))
        .toEqual({ displaced: false, displacedAfterInjection: true });
    expect(pageErrors).toEqual([]);
});
