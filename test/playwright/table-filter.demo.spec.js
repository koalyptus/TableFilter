// Component gate (#904): the declarative demo page mounts and filters,
// which is the Milestone 0.8.0 acceptance gate for <table-filter>
// (ROADMAP/preliminary-and-milestone-0.8.0-plan.md, step 1.5). The
// page lives in static/templates/ and is built into the gitignored
// demos/ by grunt build-demos; the Vite dev server that serves the
// repo root compiles the element module it imports. Fails CI on
// regression.
const { test, expect } = require('./coverage');
const { legacyOverlayProbe } = require('./legacyOverlayProbe');
const { filterRowSelector } = require('./filterRow');

const DEMO_PAGE = 'demos/table-filter.html';

test(`declarative <table-filter> mounts and filters: ${DEMO_PAGE}`, async ({
    page
}) => {
    await page.goto(`/${DEMO_PAGE}`);

    // The module registered the custom element.
    await page.waitForFunction(
        () => Boolean(customElements.get('table-filter'))
    );

    // The engine initialised on connect, so it inserted its filter
    // row into the wrapped table (#demo, from the countries-table
    // partial).
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        return Boolean(el && el.tf && el.tf.isInitialized());
    }, null, { timeout: 15000 });
    const fltRowSelector = filterRowSelector(await page.evaluate(() =>
        document.querySelector('table-filter').tf.fltsRowCssClass));
    if (fltRowSelector) {
        await page.waitForSelector('table-filter #demo ' + fltRowSelector, {
            timeout: 15000
        });
    } else {
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const filter = el.tf.getFilterElement(0);
            return Boolean(filter && filter.closest('tr'));
        }, null, { timeout: 15000 });
    }

    const result = await page.evaluate(async () => {
        const el = document.querySelector('table-filter');
        const tf = el.tf;
        // Cache-free baseline: getFilteredData() reads a validRowsIndex
        // cache that init() only fills as a side effect of a feature
        // such as alternate_rows, so deriving `before` from it made the
        // gate depend on that styling option.
        const before = tf.getFilterableRowsNb();
        // col-1="select" is applied from the declarative attribute.
        const isoTag = tf.getFilterElement(1).tagName;

        tf.setFilterValue(1, 'AGO');
        tf.filter();
        const filtered = tf.getFilteredData().length;

        await tf.clearFilters();
        const restored = tf.getFilteredData().length;

        const noResults = tf.feature('noResults');
        const host = noResults && noResults.cont;
        const noResultsText = host && host.shadowRoot
            .querySelector('[part="message-slot"]')
            .assignedNodes({ flatten: true })
            .map((node) => node.textContent || '').join('');
        const noResultsHidden = host && host.style.display;

        tf.setFilterValue(3, 'ZZZ');
        tf.filter();
        const noResultsShown = host && host.style.display;
        // Visual parity (#1111): the shipped stylesheet carries the
        // shown message look on the bridged host and slot.
        const noResultsShownState = (() => {
            if (!host) {
                return null;
            }
            const slot = host.shadowRoot
                .querySelector('[part="message-slot"]');
            return {
                className: host.className,
                hasContent: host.hasAttribute('has-content'),
                hostColor: getComputedStyle(host).color,
                hostBackground: getComputedStyle(host).backgroundColor,
                slotDisplay: getComputedStyle(slot).display,
                slotColor: getComputedStyle(slot).color
            };
        })();
        await tf.clearFilters();
        const noResultsRestored = host && host.style.display;

        // Legacy initLegacy() renders each readout as a <div> holding two
        // <span> nodes beside the elements (src/modules/rowsCounter.js,
        // src/modules/statusBar.js).
        const isLegacyReadout = (node) =>
            node.nodeName === 'DIV' &&
            node.children.length === 2 &&
            Array.from(node.children)
                .every((child) => child.nodeName === 'SPAN');
        const legacyToolbarReadouts = (feature) => {
            const container = tf.feature(feature).container;
            return Array.from(container.parentElement.children)
                .filter(isLegacyReadout).length;
        };
        const legacyToolbarLeftovers = {
            rowsCounter: legacyToolbarReadouts('rowsCounter'),
            statusBar: legacyToolbarReadouts('statusBar')
        };
        // A readout added beside each container is counted.
        const injectedReadout = document.createElement('div');
        injectedReadout.append(
            document.createElement('span'),
            document.createElement('span')
        );
        const legacyToolbarAfterInjection = {};
        ['rowsCounter', 'statusBar'].forEach((feature) => {
            tf.feature(feature).container.parentElement
                .appendChild(injectedReadout);
            legacyToolbarAfterInjection[feature] =
                legacyToolbarReadouts(feature);
            injectedReadout.remove();
        });

        return {
            initialized: tf.isInitialized(),
            // Visual parity (#1187): the shipped stylesheet paints
            // the light-DOM table shell inside <table-filter>.
            shellState: (() => {
                const tableEl = el.table;
                const head = tableEl.querySelectorAll('thead th');
                const cell = tableEl.querySelector('tbody td');
                const headStyle = getComputedStyle(head[0]);
                const cellStyle = getComputedStyle(cell);
                return {
                    className: tableEl.className,
                    fontFamily: getComputedStyle(tableEl).fontFamily,
                    borderSpacing:
                        getComputedStyle(tableEl).borderSpacing,
                    headHeight: headStyle.height,
                    headBackground: headStyle.backgroundColor,
                    headColor: headStyle.color,
                    headPadding: headStyle.padding,
                    headBorderRight: headStyle.borderRightColor,
                    headBorderRightLast: getComputedStyle(
                        head[head.length - 1]).borderRightColor,
                    cellPadding: cellStyle.padding,
                    cellBorderBottom: cellStyle.borderBottomColor,
                    cellTextOverflow: cellStyle.textOverflow
                };
            })(),
            // Visual parity (#1188): the shipped stylesheet paints
            // the engine-built filter row and controls inside
            // <table-filter>.
            filtersState: (() => {
                const row = tf.getFilterElement(0).closest('tr');
                const cells = row.querySelectorAll('td');
                const cellStyle = getComputedStyle(cells[0]);
                const selectStyle = getComputedStyle(
                    row.querySelector('tf-dropdown')
                        .shadowRoot.querySelector('[part="select"]'));
                const inputStyle = getComputedStyle(
                    row.querySelector('input.flt'));
                const controlState = (style) => ({
                    height: style.height,
                    backgroundColor: style.backgroundColor,
                    color: style.color,
                    padding: style.padding,
                    borderTopStyle: style.borderTopStyle,
                    borderTopColor: style.borderTopColor
                });
                return {
                    rowClass: row.className,
                    rowBackground:
                        getComputedStyle(row).backgroundColor,
                    cellPadding: cellStyle.padding,
                    cellBorderTop: cellStyle.borderTopColor,
                    cellBorderBottom: cellStyle.borderBottomColor,
                    cellBorderRight: cellStyle.borderRightColor,
                    cellBorderRightLast: getComputedStyle(
                        cells[cells.length - 1]).borderRightColor,
                    select: controlState(selectStyle),
                    input: controlState(inputStyle)
                };
            })(),
            // Visual parity (#1189): the shipped stylesheet paints
            // the engine-built toolbar container and sections
            // inside <table-filter>.
            toolbarState: (() => {
                const toolbar = tf.feature('toolbar');
                const contStyle = getComputedStyle(toolbar.cont);
                const sectionState = (node) => {
                    const style = getComputedStyle(node);
                    return {
                        className: node.className,
                        float: style.float,
                        position: style.position,
                        textAlign: style.textAlign,
                        filler: getComputedStyle(node, '::after').content
                    };
                };
                return {
                    className: toolbar.cont.className,
                    clear: contStyle.clear,
                    height: contStyle.height,
                    minWidth: contStyle.minWidth,
                    backgroundColor: contStyle.backgroundColor,
                    borderTop: contStyle.borderTop,
                    overflow: contStyle.overflow,
                    borderTopLeftRadius: contStyle.borderTopLeftRadius,
                    borderTopRightRadius: contStyle.borderTopRightRadius,
                    left: sectionState(toolbar.lCont),
                    middle: sectionState(toolbar.cCont),
                    right: sectionState(toolbar.rCont)
                };
            })(),
            hasSortExt: !!tf.extension('sort'),
            isoTag,
            dropdownCount: el.querySelectorAll('tf-dropdown').length,
            loaderTag: tf.feature('loader') &&
                tf.feature('loader').cont.nodeName,
            loaderInHost: Boolean(
                document.querySelector('table-filter tf-loader')),
            loaderState: (() => {
                const host = document.querySelector(
                    'table-filter tf-loader');
                if (!host) {
                    return null;
                }
                const message = host.shadowRoot
                    .querySelector('[part="message"]');
                const hostStyle = getComputedStyle(host);
                const messageStyle = getComputedStyle(message);
                // Visual parity (#1102): the shipped stylesheet paints
                // the bridged host and the message part inherits its
                // colour, weight and text shadow.
                return {
                    className: host.className,
                    position: hostStyle.position,
                    fontWeight: hostStyle.fontWeight,
                    backgroundColor: hostStyle.backgroundColor,
                    borderRadius: hostStyle.borderTopLeftRadius,
                    color: hostStyle.color,
                    textShadow: hostStyle.textShadow,
                    messageWeight: messageStyle.fontWeight,
                    messageColor: messageStyle.color,
                    messageShadow: messageStyle.textShadow
                };
            })(),
            noResultsTag: host && host.nodeName,
            noResultsInHost: Boolean(
                document.querySelector('table-filter tf-no-results')),
            noResultsText,
            noResultsHidden,
            noResultsShown,
            noResultsShownState,
            noResultsRestored,
            rowsCounterTag: tf.feature('rowsCounter') &&
                tf.feature('rowsCounter').container.nodeName,
            rowsCounterInHost: Boolean(
                document.querySelector('table-filter tf-rows-counter')),
            rowsCounterCount: tf.feature('rowsCounter') &&
                tf.feature('rowsCounter').label.textContent,
            rowsCounterLabel: (() => {
                const host = document.querySelector(
                    'table-filter tf-rows-counter');
                const part = host && host.shadowRoot &&
                    host.shadowRoot.querySelector('[part="label"]');
                return part && part.textContent;
            })(),
            tfHelpTrigger: (() => {
                const host = document.querySelector('table-filter tf-help');
                const sr = host && host.shadowRoot;
                const trigger = sr &&
                    sr.querySelector('[part="trigger"]');
                return {
                    text: sr ? sr.querySelector('[part="trigger-text"]')
                        .textContent : null,
                    display: trigger ?
                        getComputedStyle(trigger).display : null
                };
            })(),
            legacyToolbarLeftovers,
            legacyToolbarAfterInjection,
            statusTag: tf.feature('statusBar') &&
                tf.feature('statusBar').container.nodeName,
            statusInHost: Boolean(
                document.querySelector('table-filter tf-status')),
            statusClass: (() => {
                const host = document.querySelector(
                    'table-filter tf-status');
                return host && host.className;
            })(),
            statusParts: (() => {
                const host = document.querySelector(
                    'table-filter tf-status');
                const sr = host && host.shadowRoot;
                return {
                    label: Boolean(sr &&
                        sr.querySelector('[part="label"]')),
                    message: Boolean(sr &&
                        sr.querySelector('[part="message"]'))
                };
            })(),
            before,
            filtered,
            restored
        };
    });

    expect(result.initialized).toBe(true);
    expect(result.shellState).toEqual({
        className: 'TF',
        fontFamily: 'Helvetica, arial, nimbussansl, liberationsans, ' +
            'freesans, clean, sans-serif',
        borderSpacing: '0px',
        headHeight: '35px',
        headBackground: 'rgb(234, 234, 234)',
        headColor: 'rgb(51, 51, 51)',
        headPadding: '1.6px 11.2px',
        headBorderRight: 'rgb(244, 244, 244)',
        headBorderRightLast: 'rgb(204, 204, 204)',
        cellPadding: '8px 11.2px',
        cellBorderBottom: 'rgb(198, 198, 198)',
        cellTextOverflow: 'ellipsis'
    });
    expect(result.filtersState).toEqual({
        rowClass: 'fltrow',
        rowBackground: 'rgb(234, 234, 234)',
        cellPadding: '3.2px',
        cellBorderTop: 'rgb(244, 244, 244)',
        cellBorderBottom: 'rgb(204, 204, 204)',
        cellBorderRight: 'rgb(244, 244, 244)',
        cellBorderRightLast: 'rgb(204, 204, 204)',
        select: {
            height: '35px',
            backgroundColor: 'rgb(255, 255, 255)',
            color: 'rgb(68, 68, 68)',
            padding: '0px 0px 0px 3.2px',
            borderTopStyle: 'inset',
            borderTopColor: 'rgb(244, 244, 244)'
        },
        input: {
            height: '35px',
            backgroundColor: 'rgb(255, 255, 255)',
            color: 'rgb(68, 68, 68)',
            padding: '0px 0px 0px 3.2px',
            borderTopStyle: 'inset',
            borderTopColor: 'rgb(244, 244, 244)'
        }
    });
    expect(result.toolbarState).toEqual({
        className: 'inf',
        clear: 'both',
        height: '35px',
        minWidth: '400px',
        backgroundColor: 'rgb(255, 255, 255)',
        borderTop: '1px solid rgb(204, 204, 204)',
        overflow: 'hidden',
        borderTopLeftRadius: '3px',
        borderTopRightRadius: '3px',
        left: {
            className: 'ldiv',
            float: 'left',
            position: 'static',
            textAlign: 'left',
            filler: 'none'
        },
        middle: {
            className: 'mdiv',
            float: 'left',
            position: 'static',
            textAlign: 'center',
            filler: '"\u00A0"'
        },
        right: {
            className: 'rdiv',
            float: 'right',
            position: 'static',
            textAlign: 'right',
            filler: 'none'
        }
    });
    expect(result.hasSortExt).toBe(true);
    expect(result.isoTag).toBe('TF-DROPDOWN');
    expect(result.dropdownCount).toBe(2);
    expect(result.loaderTag).toBe('TF-LOADER');
    expect(result.loaderInHost).toBe(true);
    expect(result.loaderState).toEqual({
        className: 'loader',
        position: 'absolute',
        fontWeight: '600',
        backgroundColor: 'rgb(167, 167, 168)',
        borderRadius: '10px',
        color: 'rgb(255, 255, 255)',
        textShadow: 'rgb(51, 51, 51) 1px 1px 0px',
        messageWeight: '600',
        messageColor: 'rgb(255, 255, 255)',
        messageShadow: 'rgb(51, 51, 51) 1px 1px 0px'
    });
    // The loader sits directly before the table and the no-results
    // message directly after it, where the legacy divs would be.
    expect(await legacyOverlayProbe(page, 'tf-loader', '#demo', 'before'))
        .toEqual({ displaced: false, displacedAfterInjection: true });
    expect(await legacyOverlayProbe(page, 'tf-no-results', '#demo', 'after'))
        .toEqual({ displaced: false, displacedAfterInjection: true });
    expect(result.noResultsTag).toBe('TF-NO-RESULTS');
    expect(result.noResultsInHost).toBe(true);
    expect(result.noResultsText).toContain('No results');
    expect(result.noResultsHidden).toBe('none');
    expect(result.noResultsShown).toBe('block');
    expect(result.noResultsShownState).toEqual({
        className: 'no-results',
        hasContent: true,
        hostColor: 'rgb(51, 51, 51)',
        hostBackground: 'rgb(244, 244, 244)',
        slotDisplay: 'block',
        slotColor: 'rgb(51, 51, 51)'
    });
    expect(result.noResultsRestored).toBe('none');
    expect(result.rowsCounterTag).toBe('TF-ROWS-COUNTER');
    expect(result.rowsCounterInHost).toBe(true);
    expect(result.rowsCounterLabel).toContain('Rows');
    expect(result.tfHelpTrigger).toEqual({
        text: '?',
        display: 'inline-flex'
    });
    expect(Number(result.rowsCounterCount)).toBeGreaterThan(0);
    expect(result.legacyToolbarLeftovers).toEqual({
        rowsCounter: 0, statusBar: 0
    });
    expect(result.legacyToolbarAfterInjection).toEqual({
        rowsCounter: 1, statusBar: 1
    });
    expect(result.statusTag).toBe('TF-STATUS');
    expect(result.statusInHost).toBe(true);
    expect(result.statusClass).toBe('status');
    expect(result.statusParts).toEqual({ label: true, message: true });
    expect(result.filtered).toBeGreaterThan(0);
    expect(result.filtered).toBeLessThan(result.before);
    expect(result.restored).toBe(result.before);
});

// Visual parity (#1190): the demo page carries no component
// presentation CSS. The shipped stylesheet is linked from
// partials/style.html; its inline rules style page chrome only
// (body, pre, .panel).
test(`demo page has no component presentation CSS: ${DEMO_PAGE}`,
    async ({ page }) => {
        await page.goto(`/${DEMO_PAGE}`);

        const result = await page.evaluate(() => ({
            inlineSelectors: Array.from(document.styleSheets)
                .filter((sheet) => sheet.ownerNode.tagName === 'STYLE')
                .flatMap((sheet) => Array.from(sheet.cssRules)
                    .filter((rule) => rule.selectorText)
                    .map((rule) => rule.selectorText)),
            stylesheetHrefs: Array.from(document.querySelectorAll(
                'link[rel="stylesheet"]'))
                .map((link) => link.href)
        }));

        expect(result.inlineSelectors)
            .toEqual(['body', 'pre', '.panel']);
        expect(result.stylesheetHrefs).toEqual([
            'http://localhost:8080/dist/tablefilter/style/tablefilter.css'
        ]);
    });
