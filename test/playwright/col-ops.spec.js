// Column operations gate: colOps calculates the slotted light-DOM table
// under <table-filter>, writes result cells off-shadow and marks only
// those result cells as polite live regions. Results recalculate on
// filter, sort and page changes. Fails CI on regression.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';
const DEMO_PAGE = 'demos/tf-col-ops.html';

const TABLE =
    '<table id="sales-demo"><thead><tr>' +
    '<th>Region</th><th>Product</th><th>Units</th><th>Revenue</th>' +
    '</tr></thead><tbody>' +
    '<tr><td>North</td><td>Widget</td><td>2</td><td>125.50</td></tr>' +
    '<tr><td>North</td><td>Gadget</td><td>3</td><td>240.25</td></tr>' +
    '<tr><td>South</td><td>Widget</td><td>4</td><td>410.00</td></tr>' +
    '<tr><td>South</td><td>Gadget</td><td>5</td><td>625.10</td></tr>' +
    '<tr><td>West</td><td>Widget</td><td>6</td><td>730.20</td></tr>' +
    '<tr><td>West</td><td>Gadget</td><td>7</td><td>840.30</td></tr>' +
    '</tbody><tfoot><tr>' +
    '<td>Total</td><td></td>' +
    '<td id="units-total"></td><td id="revenue-total"></td>' +
    '</tr></tfoot></table>';

const COLOPS = {
    name: 'colOps',
    id: ['units-total', 'revenue-total'],
    col: [2, 3],
    operation: ['sum', 'sum'],
    write_method: ['innerhtml', 'innerhtml'],
    exclude_row: [8],
    decimal_precision: [0, 2],
    tot_row_index: [8, 8],
    format_result: [{ suffix: ' units' }, { prefix: '$' }]
};

function buildAttributes({ paging = false, sort = false } = {}) {
    let attrs = 'base-path="/dist/tablefilter/" ' +
        'col-types=\'["string","string","number","formatted-number"]\'';
    if (paging) {
        attrs += ' paging=\'{"length":3}\'';
    }
    const extensions = [];
    if (sort) {
        extensions.push({ name: 'sort' });
    }
    extensions.push(COLOPS);
    return attrs + ' extensions=\'' + JSON.stringify(extensions) + '\'';
}

async function mount(page, attributes) {
    await page.goto(FIXTURE);
    await page.evaluate(async ({ attributes, component, table }) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML = '<table-filter ' + attributes + '>' + table +
            '</table-filter>';
        document.body.appendChild(host);
    }, { attributes, component: COMPONENT, table: TABLE });
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        const ext = el && el.tf && el.tf.extension('colOps');
        return Boolean(el && el.tf && el.tf.isInitialized() &&
            ext && ext.initialized);
    }, null, { timeout: 15000 });
}

const readState = (page) => page.evaluate(() => {
    const el = document.querySelector('table-filter');
    const tf = el.tf;
    const table = tf.dom();
    const units = el.querySelector('#units-total');
    const revenue = el.querySelector('#revenue-total');
    const live = Array.from(el.querySelectorAll('[aria-live]')).map(
        (node) => ({
            id: node.id,
            tag: node.tagName,
            live: node.getAttribute('aria-live'),
            atomic: node.getAttribute('aria-atomic'),
            role: node.getAttribute('role')
        }));
    return {
        initialized: tf.isInitialized(),
        hasShadow: Boolean(el.shadowRoot),
        tableLive: table.getAttribute('aria-live'),
        tableRole: table.getAttribute('role'),
        hostLive: el.getAttribute('aria-live'),
        hostRole: el.getAttribute('role'),
        resultInHost: el.contains(units) && el.contains(revenue),
        resultInTable: table.contains(units) && table.contains(revenue),
        resultsInFooter: units.closest('tfoot') === table.tFoot &&
            revenue.closest('tfoot') === table.tFoot,
        units: units.textContent,
        revenue: revenue.textContent,
        live
    };
});

test('calculates light-DOM cells and marks only result cells as live',
    async ({ page }) => {
        await mount(page, buildAttributes());
        const state = await readState(page);

        expect(state).toMatchObject({
            initialized: true,
            hasShadow: false,
            tableLive: null,
            tableRole: null,
            hostLive: null,
            hostRole: null,
            resultInHost: true,
            resultInTable: true,
            resultsInFooter: true,
            units: '27 units',
            revenue: '$2,971.35'
        });
        expect(state.live).toEqual([
            {
                id: 'units-total',
                tag: 'TD',
                live: 'polite',
                atomic: 'true',
                role: null
            },
            {
                id: 'revenue-total',
                tag: 'TD',
                live: 'polite',
                atomic: 'true',
                role: null
            }
        ]);

        const options = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const colOps = tf.extension('colOps');
            return {
                labelIds: colOps.labelIds,
                colIndexes: colOps.colIndexes,
                operations: colOps.operations,
                outputTypes: colOps.outputTypes,
                excludeRows: colOps.excludeRows,
                decimalPrecisions: colOps.decimalPrecisions,
                totRowIndexes: colOps.totRowIndexes,
                formatResults: colOps.formatResults,
                unitsMean: colOps.columnCalc(2, 'mean', 2),
                footerRowIndex: tf.dom().tFoot.rows[0].rowIndex
            };
        });

        expect(options).toEqual({
            labelIds: ['units-total', 'revenue-total'],
            colIndexes: [2, 3],
            operations: ['sum', 'sum'],
            outputTypes: ['innerhtml', 'innerhtml'],
            excludeRows: [8],
            decimalPrecisions: [0, 2],
            totRowIndexes: [8, 8],
            formatResults: [
                { suffix: ' units', decimal: '', integerSeparator: '' },
                { prefix: '$' }
            ],
            unitsMean: 4.5,
            footerRowIndex: 8
        });
    });

test('recalculates and announces results after filtering', async ({ page }) => {
    await mount(page, buildAttributes());
    const result = await page.evaluate(() => {
        const el = document.querySelector('table-filter');
        const tf = el.tf;
        const read = () => ({
            units: el.querySelector('#units-total').textContent,
            revenue: el.querySelector('#revenue-total').textContent
        });
        let operations = 0;
        let calculations = 0;
        tf.emitter.on(['after-column-operation'], () => operations++);
        tf.emitter.on(['column-calc'], () => calculations++);

        tf.setFilterValue(0, 'South');
        tf.filter();
        const filtered = read();
        const filteredRows = tf.getFilteredData().length;
        tf.clearFilters();
        return {
            filtered,
            filteredRows,
            restored: read(),
            operations,
            calculations
        };
    });

    expect(result.filtered).toEqual({
        units: '9 units',
        revenue: '$1,035.10'
    });
    expect(result.filteredRows).toBe(2);
    expect(result.restored).toEqual({
        units: '27 units',
        revenue: '$2,971.35'
    });
    expect(result.operations).toBeGreaterThan(0);
    expect(result.calculations).toBeGreaterThan(0);
});

test('recalculates results after changing page', async ({ page }) => {
    await mount(page, buildAttributes({ paging: true, sort: true }));
    const result = await page.evaluate(() => {
        const el = document.querySelector('table-filter');
        const tf = el.tf;
        const read = () => ({
            units: el.querySelector('#units-total').textContent,
            revenue: el.querySelector('#revenue-total').textContent
        });
        const initial = read();
        const paging = tf.feature('paging');
        paging.changePage(1);
        const secondPage = read();
        paging.changePage(0);
        const firstPage = read();

        let operations = 0;
        tf.emitter.on(['after-column-operation'], () => operations++);
        tf.emitter.emit('sort', tf, 2, true);
        return {
            initial,
            secondPage,
            firstPage,
            sorted: tf.extension('sort').sorted,
            operations,
            afterSort: read()
        };
    });

    expect(result.initial).toEqual({
        units: '9 units',
        revenue: '$775.75'
    });
    expect(result.secondPage).toEqual({
        units: '18 units',
        revenue: '$2,195.60'
    });
    expect(result.firstPage).toEqual(result.initial);
    expect(result.sorted).toBe(true);
    // The sort handler's page change already recalculated once.
    expect(result.operations).toBe(1);
    expect(result.afterSort).toEqual({
        units: '18 units',
        revenue: '$2,195.60'
    });
});

test('recalculates after sorting without paging and exposes columnCalc',
    async ({ page }) => {
        await mount(page, buildAttributes({ sort: true }));
        const result = await page.evaluate(() => {
            const el = document.querySelector('table-filter');
            const tf = el.tf;
            const units = el.querySelector('#units-total');
            const firstUnits = el.querySelector(
                '#sales-demo tbody tr td:nth-child(3)');
            const colOps = tf.extension('colOps');
            const unmutated = units.textContent;
            let operations = 0;
            tf.emitter.on(['after-column-operation'], () => operations++);

            firstUnits.textContent = '10';
            tf.getHeaderElement(2).click();
            return {
                unmutated,
                sorted: tf.extension('sort').sorted,
                operations,
                units: units.textContent,
                columnCalc: colOps.columnCalc(2, 'sum', 0)
            };
        });

        expect(result.unmutated).toBe('27 units');
        expect(result.sorted).toBe(true);
        expect(result.operations).toBe(1);
        expect(result.units).toBe('35 units');
        expect(result.columnCalc).toBe(35);
    });

test('unsubscribes calculation handlers on destroy', async ({ page }) => {
    await mount(page, buildAttributes({ sort: true }));
    const result = await page.evaluate(() => {
        const tf = document.querySelector('table-filter').tf;
        const colOps = tf.extension('colOps');
        const events = [
            'column-sorted',
            'after-filtering',
            'after-page-change',
            'after-page-length-change'
        ];
        const count = () => events.map(
            (evt) => (tf.emitter.events[evt] || []).length);
        const before = count();
        tf.destroy();
        const after = count();
        return {
            removed: before.map((n, i) => n - after[i]),
            initialized: colOps.initialized
        };
    });

    expect(result.removed).toEqual([1, 1, 1, 1]);
    expect(result.initialized).toBe(false);
});

test('colOps demo page renders with zero consumer CSS', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto(`/${DEMO_PAGE}`);
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        const ext = el && el.tf && el.tf.extension('colOps');
        return Boolean(el && el.tf && el.tf.isInitialized() &&
            ext && ext.initialized);
    }, null, { timeout: 15000 });

    const initial = await readState(page);
    expect(initial).toMatchObject({
        initialized: true,
        hasShadow: false,
        tableLive: null,
        tableRole: null,
        hostLive: null,
        hostRole: null,
        resultInHost: true,
        resultInTable: true,
        resultsInFooter: true,
        units: '9 units',
        revenue: '$775.75'
    });
    expect(initial.live).toHaveLength(2);
    expect(initial.live.every((node) =>
        node.live === 'polite' && node.atomic === 'true' &&
        node.role === null)).toBe(true);

    const styling = await page.evaluate(() => ({
        stylesheet: Array.from(document.querySelectorAll(
            'link[rel="stylesheet"]'))
            .map((link) => link.getAttribute('href'))
            .filter((href) => href && href.includes('tablefilter.css')),
        inlineSelectors: Array.from(document.styleSheets)
            .filter((sheet) => sheet.ownerNode.tagName === 'STYLE')
            .flatMap((sheet) => Array.from(sheet.cssRules)
                .filter((rule) => rule.selectorText)
                .map((rule) => rule.selectorText))
    }));

    expect(styling.stylesheet).toEqual([
        '../dist/tablefilter/style/tablefilter.css'
    ]);
    expect(styling.inlineSelectors).toEqual(['body', 'pre', '.panel']);

    const updates = await page.evaluate(() => {
        const el = document.querySelector('table-filter');
        const tf = el.tf;
        const read = () => ({
            units: el.querySelector('#units-total').textContent,
            revenue: el.querySelector('#revenue-total').textContent
        });
        tf.setFilterValue(0, 'West');
        tf.filter();
        const filtered = read();
        tf.clearFilters();
        const restored = read();
        tf.feature('paging').changePage(1);
        return {
            filtered,
            restored,
            secondPage: read()
        };
    });

    expect(updates.filtered).toEqual({
        units: '13 units',
        revenue: '$1,570.50'
    });
    expect(updates.restored).toEqual({
        units: '9 units',
        revenue: '$775.75'
    });
    expect(updates.secondPage).toEqual({
        units: '18 units',
        revenue: '$2,195.60'
    });
    expect(errors).toEqual([]);
});
