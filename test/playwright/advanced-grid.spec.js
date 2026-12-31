// Advanced Grid gate (#1161): native APG data grid mode applies
// role="grid" semantics, roving tabindex and keyboard navigation to the
// slotted light-DOM table, while preserving the legacy ezEditTable option
// surface. Fails CI on regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';
const DEMO_PAGE = 'demos/tf-advanced-grid.html';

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
    '<td>Total</td><td></td><td></td><td></td>' +
    '</tr></tfoot></table>';

const COL_TYPES =
    'col-types=\'["string","string","number","formatted-number"]\'';

function buildAttributes({
    paging = false, sort = false, grid = {}
} = {}) {
    let attrs = 'base-path="/dist/tablefilter/" ' + COL_TYPES;
    if (paging) {
        attrs += ' paging=\'{"length":3}\'';
    }
    const extensions = [];
    if (sort) {
        extensions.push({ name: 'sort' });
    }
    if (grid !== null) {
        extensions.push(Object.assign({ name: 'advancedGrid' }, grid));
    }
    return attrs + ' extensions=\'' + JSON.stringify(extensions) + '\'';
}

async function mount(page, attributes, table = TABLE) {
    await page.goto(FIXTURE);
    await page.evaluate(async ({ attributes, component, table }) => {
        await import('/src/components/tf-sort-header.js');
        await import(component);
        const host = document.createElement('div');
        host.innerHTML = '<table-filter ' + attributes + '>' + table +
            '</table-filter>';
        document.body.appendChild(host);
    }, { attributes, component: COMPONENT, table });
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        const ext = el && el.tf && el.tf.extension('advancedGrid');
        return Boolean(el && el.tf && el.tf.isInitialized() &&
            ext && ext.initialized);
    }, null, { timeout: 15000 });
}

async function mountEngine(page, {
    grid = { selection: true, default_selection: 'row' },
    paging = false,
    sort = false,
    gridLayout = false,
    selectCol = null,
    record = false,
    config = {},
    table = TABLE
} = {}) {
    await page.goto(FIXTURE);
    await page.evaluate(async (opts) => {
        await import('/src/components/tf-sort-header.js');
        const { TableFilter } = await import('/src/tablefilter.js');
        const holder = document.createElement('div');
        holder.innerHTML = opts.table;
        const table = holder.firstElementChild;
        table.id = 'grid-engine';
        document.body.appendChild(table);

        window.__gridEvents = [];
        window.__callbackArgs = [];
        window.__cellEdits = [];
        const record = (name) => function (grid, element, evt) {
            const row = element && element.parentNode &&
                element.nodeName === 'TD' ? element.parentNode : element;
            window.__gridEvents.push({
                name,
                tag: element && element.tagName,
                rowIndex: row && row.rowIndex !== undefined ?
                    row.rowIndex : null,
                cellIndex: element && element.cellIndex !== undefined ?
                    element.cellIndex : null,
                event: evt && evt.type ? evt.type : null,
                key: evt && evt.key ? evt.key : null,
                selected: grid && typeof grid.getSelectedValues ===
                    'function' ? grid.getSelectedValues() : null,
                hasApi: Boolean(grid &&
                    typeof grid.getSelectedValues === 'function' &&
                    grid.Selection &&
                    typeof grid.Selection.GetActiveRowValues ===
                        'function' &&
                    typeof grid.Selection.GetSelectedValues ===
                        'function')
            });
            if (grid && grid.Selection) {
                const selection = grid.Selection;
                const getActiveRowValues =
                    selection['GetActiveRowValues'];
                const getSelectedValues =
                    selection['GetSelectedValues'];
                window.__callbackArgs.push({
                    name,
                    activeRowValues:
                        getActiveRowValues.call(selection),
                    selectedValues:
                        getSelectedValues.call(selection),
                    defaultSelection: grid.defaultSelection
                });
            }
        };

        const gridCfg = Object.assign({ name: 'advancedGrid' }, opts.grid);
        if (opts.record) {
            gridCfg.on_before_selected_row =
                record('before:row');
            gridCfg.on_after_selected_row =
                record('after:row');
            gridCfg.on_before_selected_cell =
                record('before:cell');
            gridCfg.on_after_selected_cell =
                record('after:cell');
            gridCfg.on_validate_row =
                record('validate');
        }

        const tfConfig = Object.assign({
            base_path: '/dist/tablefilter/',
            col_types: [
                'string', 'string', 'number', 'formatted-number'
            ]
        }, opts.config);
        if (opts.paging) {
            tfConfig.paging = { length: 3 };
        }
        if (opts.gridLayout) {
            tfConfig.grid_layout = opts.gridLayout;
        }
        if (opts.sort) {
            tfConfig.extensions = [{ name: 'sort' }];
        }
        if (opts.selectCol !== null) {
            tfConfig['col_' + opts.selectCol] = 'select';
        }
        tfConfig.extensions = (tfConfig.extensions || []).concat([gridCfg]);

        const tf = new TableFilter('grid-engine', tfConfig);
        window.__tf = tf;
        tf.emitter.on(['cell-edited'],
            (tfArg, cell, oldValue, newValue, grid) => {
                window.__cellEdits.push({
                    text: cell.textContent,
                    oldValue,
                    newValue,
                    sameTf: tfArg === window.__tf,
                    hasGrid: Boolean(grid && grid.tf === window.__tf)
                });
            });
        tf.init();
        await new Promise((resolve) => {
            const timer = setInterval(() => {
                const ext = tf.extension('advancedGrid');
                if (tf.isInitialized() && ext && ext.initialized) {
                    clearInterval(timer);
                    resolve();
                }
            }, 20);
        });
    }, {
        grid, paging, sort, gridLayout, selectCol, record, config, table
    });
}

async function mountLegacy(page, overrides = {}) {
    await page.goto(FIXTURE);
    await page.evaluate(async ({ overrides, table }) => {
        window.__editTableCalls = [];
        window.__legacyCallbackRecords = [];
        window.__legacyAction = null;
        const calls = window.__editTableCalls;
        window.EditTable = class FakeEditTable {
            constructor(id, cfg, startRow) {
                this.id = id;
                this.cfg = cfg;
                this.startRow = startRow;
                this.selection = Boolean(cfg.selection);
                this.editable = Boolean(cfg.editable);
                this.defaultSelection = cfg.default_selection || 'row';
                this.nbRowsPerPage = 0;
                this.Event = { GetKey: () => 0 };
                const record = (name) => (...args) => {
                    if (name === 'SelectRowByIndex') {
                        calls.push([name, args[0]]);
                    } else if (name === 'SelectCell') {
                        calls.push([name, args[0].cellIndex]);
                    } else {
                        calls.push(name);
                    }
                };
                const state = (name, prop, value) => (...args) => {
                    record(name)(...args);
                    this[prop] = value;
                };
                this.Init = record('Init');
                this.Selection = {
                    Set: state('Selection.Set', 'selection', true),
                    Remove: state('Selection.Remove', 'selection', false),
                    ClearSelections: record('Selection.ClearSelections'),
                    SelectRowByIndex: record('SelectRowByIndex'),
                    SelectCell: record('SelectCell'),
                    GetActiveRow: () => window.__legacyActiveRow || null,
                    GetActiveCell: () => window.__legacyActiveCell || null,
                    GetActiveRowValues: () =>
                        window.__legacyActiveRowValues || [],
                    GetSelectedRows: () =>
                        window.__legacySelectedRows || [],
                    GetSelectedValues: () =>
                        window.__legacySelectedValues || []
                };
                this.ClearSelections = this.Selection.ClearSelections;
                this.Editable = {
                    Set: state('Editable.Set', 'editable', true),
                    Remove: state('Editable.Remove', 'editable', false)
                };
                window.__editTable = this;
            }
        };
        const recordCallback = (name) => function (...args) {
            window.__legacyCallbackRecords.push({
                name,
                receiver: args[0] === window.__editTable,
                tag: args[1] && args[1].tagName,
                event: args[2] && args[2].type
            });
        };
        window.__legacyFns = {
            beforeRow: recordCallback('beforeRow'),
            afterRow: recordCallback('afterRow'),
            beforeCell: recordCallback('beforeCell'),
            afterCell: recordCallback('afterCell'),
            validate: recordCallback('validate'),
            deleteAction: function (...args) {
                window.__legacyAction = args;
            }
        };
        const cfg = Object.assign({
            name: 'advancedGrid',
            selection: true,
            default_selection: 'row',
            editable: true,
            editor_model: 'cell',
            cell_editors: [
                { type: 'input', attributes: [['title', 'Edit Region']] },
                { type: 'textarea', attributes: [['title', 'Edit Product']] }
            ],
            on_before_selected_row: window.__legacyFns.beforeRow,
            on_after_selected_row: window.__legacyFns.afterRow,
            on_before_selected_cell: window.__legacyFns.beforeCell,
            on_after_selected_cell: window.__legacyFns.afterCell,
            on_validate_row: window.__legacyFns.validate,
            actions: {
                delete: {
                    on_after_submit: window.__legacyFns.deleteAction,
                    custom: 'kept'
                }
            }
        }, overrides);
        const holder = document.createElement('div');
        holder.innerHTML = table;
        const tableEl = holder.firstElementChild;
        tableEl.id = 'grid-engine';
        document.body.appendChild(tableEl);
        const { TableFilter } = await import('/src/tablefilter.js');
        const tf = new TableFilter('grid-engine', {
            base_path: '/dist/tablefilter/',
            col_types: ['string', 'string', 'number', 'formatted-number'],
            extensions: [cfg]
        });
        window.__tf = tf;
        tf.init();
    }, { overrides, table: TABLE });
    await page.waitForFunction(() => {
        const tf = window.__tf;
        const ext = tf && tf.extension('advancedGrid');
        return Boolean(tf && tf.isInitialized() && ext && ext.initialized);
    }, null, { timeout: 15000 });
}

test('mounts native APG grid on the slotted light-DOM table',
    async ({ page }) => {
        await mount(page, buildAttributes({
            grid: { selection: true, default_selection: 'row' }
        }));
        const state = await page.evaluate(() => {
            const el = document.querySelector('table-filter');
            const tf = el.tf;
            const ext = tf.extension('advancedGrid');
            const table = el.querySelector('#sales-demo');
            const thead = table.tHead;
            const filterRow = thead.rows[0];
            const headerRow = thead.rows[1];
            const rows = Array.from(table.tBodies[0].rows);
            const cells = rows.flatMap((row) => Array.from(row.cells));
            const tabbable = cells.filter(
                (cell) => cell.getAttribute('tabindex') === '0');
            const filters = [0, 1, 2, 3].map((idx) => {
                const filter = tf.getFilterElement(idx);
                return {
                    tag: filter.tagName,
                    label: filter.getAttribute('aria-label'),
                    role: filter.parentNode.getAttribute('role')
                };
            });
            return {
                hasShadow: Boolean(el.shadowRoot),
                inLightDom: el.contains(table),
                initialized: ext.initialized,
                legacy: ext._ezEditTable,
                selection: ext.selection,
                editable: ext.editable,
                defaultSelection: ext.defaultSelection,
                tableRole: table.getAttribute('role'),
                tableLabel: table.getAttribute('aria-label'),
                headerRoles: Array.from(
                    headerRow.cells).map((c) => c.getAttribute('role')),
                filterRoles: Array.from(
                    filterRow.cells).map((c) => c.getAttribute('role')),
                rowRoles: rows.map((r) => r.getAttribute('role')),
                cellRoles: rows.map((r) => Array.from(r.cells)
                    .map((c) => c.getAttribute('role'))),
                rowSelected: rows.map((r) => r.getAttribute('aria-selected')),
                cellSelected: cells.map((c) => c.getAttribute('aria-selected')),
                headerTabindex: Array.from(headerRow.cells)
                    .map((c) => c.getAttribute('tabindex')),
                filterTabindex: Array.from(filterRow.cells)
                    .map((c) => c.getAttribute('tabindex')),
                tabbableCount: tabbable.length,
                tabbableText: tabbable.map((c) => c.textContent),
                firstCellTabindex: cells[0].getAttribute('tabindex'),
                activeText: ext.getActiveCell().textContent,
                activeRowValues: ext.getActiveRowValues(),
                filters
            };
        });

        expect(state).toMatchObject({
            hasShadow: false,
            inLightDom: true,
            initialized: true,
            legacy: null,
            selection: true,
            editable: false,
            defaultSelection: 'row',
            tableRole: 'grid',
            tableLabel: 'Data grid',
            headerRoles: [
                'columnheader', 'columnheader', 'columnheader',
                'columnheader'
            ],
            filterRoles: ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
            rowRoles: ['row', 'row', 'row', 'row', 'row', 'row'],
            cellRoles: [
                ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
                ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
                ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
                ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
                ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
                ['gridcell', 'gridcell', 'gridcell', 'gridcell']
            ],
            rowSelected: ['false', 'false', 'false', 'false', 'false', 'false'],
            cellSelected: Array(24).fill(null),
            headerTabindex: [null, null, null, null],
            filterTabindex: [null, null, null, null],
            tabbableCount: 1,
            tabbableText: ['North'],
            firstCellTabindex: '0',
            activeText: 'North',
            activeRowValues: ['North', 'Widget', '2', '125.50']
        });
        expect(state.filters.map((f) => f.tag))
            .toEqual(['INPUT', 'INPUT', 'INPUT', 'INPUT']);
        expect(state.filters.map((f) => f.label)).toEqual([
            'Filter by Region', 'Filter by Product',
            'Filter by Units', 'Filter by Revenue'
        ]);
        expect(state.filters.every((f) => f.role === 'gridcell'))
            .toBe(true);
    });

test('arrow, Home/End and Ctrl+Home/End move the roving tab stop',
    async ({ page }) => {
        await mount(page, buildAttributes({
            grid: { selection: true, default_selection: 'row' }
        }));

        const read = () => page.evaluate(() => {
            const ext = document.querySelector('table-filter').tf
                .extension('advancedGrid');
            const active = ext.getActiveCell();
            const cell = active;
            const row = cell.parentNode;
            return {
                text: cell.textContent,
                rowIndex: row.rowIndex,
                colIndex: cell.cellIndex,
                tabindex: cell.getAttribute('tabindex'),
                focused: document.activeElement === cell,
                tabbable: document.querySelectorAll(
                    '#sales-demo tbody td[tabindex="0"]').length,
                otherTabbable: Array.from(document.querySelectorAll(
                    '#sales-demo tbody td')).filter((c) =>
                    c !== cell && c.getAttribute('tabindex') === '0').length
            };
        });

        await page.locator('#sales-demo tbody td').first().focus();
        await page.keyboard.press('ArrowRight');
        expect(await read()).toMatchObject({
            text: 'Widget', rowIndex: 2, colIndex: 1,
            tabindex: '0', focused: true, tabbable: 1,
            otherTabbable: 0
        });

        await page.keyboard.press('ArrowDown');
        expect(await read()).toMatchObject({
            text: 'Gadget', rowIndex: 3, colIndex: 1, focused: true
        });

        await page.keyboard.press('ArrowLeft');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 3, colIndex: 0, focused: true
        });

        await page.keyboard.press('ArrowUp');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 2, colIndex: 0, focused: true
        });

        await page.keyboard.press('End');
        expect(await read()).toMatchObject({
            text: '125.50', rowIndex: 2, colIndex: 3, focused: true
        });

        await page.keyboard.press('Home');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 2, colIndex: 0, focused: true
        });

        await page.keyboard.press('Control+End');
        expect(await read()).toMatchObject({
            text: '840.30', rowIndex: 7, colIndex: 3, focused: true
        });

        await page.keyboard.press('Control+Home');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 2, colIndex: 0, focused: true
        });

        await page.keyboard.press('ArrowLeft');
        expect(await read()).toMatchObject({
            text: '125.50', rowIndex: 2, colIndex: 3, focused: true
        });

        await page.keyboard.press('ArrowRight');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 3, colIndex: 0, focused: true
        });

        await page.keyboard.press('ArrowLeft');
        expect(await read()).toMatchObject({
            text: '125.50', rowIndex: 2, colIndex: 3, focused: true
        });

        await page.keyboard.press('Control+End');
        await page.keyboard.press('ArrowRight');
        expect(await read()).toMatchObject({
            text: 'West', rowIndex: 7, colIndex: 0, focused: true
        });
    });

test('Tab and Shift+Tab navigate cells, wrap rows and leave the grid',
    async ({ page }) => {
        await mount(page, buildAttributes({
            grid: { selection: true, default_selection: 'cell' }
        }));
        await page.evaluate(() => {
            const host = document.querySelector('table-filter');
            const before = document.createElement('button');
            before.id = 'before-grid';
            before.textContent = 'Before grid';
            host.parentNode.insertBefore(before, host);
            const after = document.createElement('button');
            after.id = 'after-grid';
            after.textContent = 'After grid';
            host.parentNode.insertBefore(after, host.nextSibling);
        });

        const read = () => page.evaluate(() => {
            const ext = document.querySelector('table-filter').tf
                .extension('advancedGrid');
            const cell = ext.getActiveCell();
            return {
                text: cell.textContent,
                rowIndex: cell.parentNode.rowIndex,
                colIndex: cell.cellIndex,
                focused: document.activeElement === cell,
                activeId: document.activeElement.id,
                tabbable: document.querySelectorAll(
                    '#sales-demo tbody td[tabindex="0"]').length
            };
        });

        await page.locator('#sales-demo tbody td').first().focus();
        await page.keyboard.press('Tab');
        expect(await read()).toMatchObject({
            text: 'Widget', rowIndex: 2, colIndex: 1,
            focused: true, tabbable: 1
        });

        await page.keyboard.press('Shift+Tab');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 2, colIndex: 0, focused: true
        });

        await page.keyboard.press('Shift+Tab');
        expect(await read()).toMatchObject({ activeId: 'before-grid' });

        await page.locator('#sales-demo tbody tr').first()
            .locator('td').nth(3).focus();
        await page.keyboard.press('Tab');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 3, colIndex: 0, focused: true
        });

        await page.locator('#sales-demo tbody tr').last()
            .locator('td').nth(3).focus();
        await page.keyboard.press('Tab');
        expect(await read()).toMatchObject({ activeId: 'after-grid' });
    });

test('Space opens the inline cell editor when editable',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'both',
                editable: true,
                cell_editors: [
                    {
                        type: 'input',
                        attributes: [['title', 'Edit Region']]
                    }
                ]
            },
            record: true
        });

        await page.locator('#grid-engine tbody td').first().click();
        await page.keyboard.press('Space');

        const started = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const cell = ext.getActiveCell();
            const editor = cell &&
                cell.querySelector('input.ezInputEditor');
            return {
                editing: Boolean(ext._impl.editing),
                editorTag: editor && editor.tagName,
                editorFocused: Boolean(editor &&
                    document.activeElement === editor),
                title: editor && editor.getAttribute('title'),
                label: editor && editor.getAttribute('aria-label'),
                selected: cell && cell.getAttribute('aria-selected'),
                validates: window.__gridEvents.filter((entry) =>
                    entry.name === 'validate').length
            };
        });

        expect(started).toEqual({
            editing: true,
            editorTag: 'INPUT',
            editorFocused: true,
            title: 'Edit Region',
            label: 'Edit Region',
            selected: 'true',
            validates: 0
        });

        await page.locator('#grid-engine input.ezInputEditor')
            .fill('Northeast');
        await page.keyboard.press('Enter');

        const committed = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const cell = ext.getActiveCell();
            return {
                text: cell.textContent,
                editing: Boolean(ext._impl.editing),
                focused: document.activeElement === cell
            };
        });

        expect(committed).toEqual({
            text: 'Northeast',
            editing: false,
            focused: true
        });
    });

test('type-ahead selects the next matching cell in the column',
    async ({ page }) => {
        await mount(page, buildAttributes({
            grid: { selection: true, default_selection: 'cell' }
        }));

        const read = () => page.evaluate(() => {
            const ext = document.querySelector('table-filter').tf
                .extension('advancedGrid');
            const cell = ext.getActiveCell();
            return {
                text: cell.textContent,
                rowIndex: cell.parentNode.rowIndex,
                colIndex: cell.cellIndex,
                focused: document.activeElement === cell
            };
        });

        await page.locator('#sales-demo tbody td').first().focus();
        await page.keyboard.press('s');
        expect(await read()).toMatchObject({
            text: 'South', rowIndex: 4, colIndex: 0, focused: true
        });

        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(700);
        await page.keyboard.press('g');
        expect(await read()).toMatchObject({
            text: 'Gadget', rowIndex: 5, colIndex: 1, focused: true
        });
    });

test('PageDown and PageUp move across pages and keep the column',
    async ({ page }) => {
        await mount(page, buildAttributes({
            paging: true,
            grid: { selection: true, default_selection: 'row' }
        }));

        const read = () => page.evaluate(() => {
            const el = document.querySelector('table-filter');
            const ext = el.tf.extension('advancedGrid');
            const cell = ext.getActiveCell();
            const paging = el.tf.feature('paging');
            const visible = Array.from(
                el.querySelectorAll('#sales-demo tbody tr'))
                .filter((r) => r.style.display !== 'none')
                .map((r) => r.cells[0].textContent);
            return {
                text: cell.textContent,
                rowIndex: cell.parentNode.rowIndex,
                colIndex: cell.cellIndex,
                focused: document.activeElement === cell,
                page: paging.currentPageNb,
                visible
            };
        });

        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 2, colIndex: 0, page: 1,
            visible: ['North', 'North', 'South']
        });

        await page.locator('#sales-demo tbody td').nth(1).focus();
        await page.keyboard.press('PageDown');
        expect(await read()).toMatchObject({
            text: 'Gadget', rowIndex: 5, colIndex: 1,
            focused: true, page: 2,
            visible: ['South', 'West', 'West']
        });

        await page.keyboard.press('PageUp');
        expect(await read()).toMatchObject({
            text: 'Widget', rowIndex: 2, colIndex: 1,
            focused: true, page: 1,
            visible: ['North', 'North', 'South']
        });
    });

test('arrow keys and grid edges cross page boundaries',
    async ({ page }) => {
        await mount(page, buildAttributes({
            paging: true,
            grid: { selection: true, default_selection: 'row' }
        }));

        const read = () => page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const ext = tf.extension('advancedGrid');
            const cell = ext.getActiveCell();
            return {
                text: cell.textContent,
                rowIndex: cell.parentNode.rowIndex,
                colIndex: cell.cellIndex,
                focused: document.activeElement === cell,
                page: tf.feature('paging').currentPageNb,
                tabbable: document.querySelectorAll(
                    '#sales-demo tbody td[tabindex="0"]').length
            };
        });

        await page.locator('#sales-demo tbody td').nth(1).focus();
        await page.keyboard.press('ArrowDown');
        expect(await read()).toMatchObject({
            text: 'Gadget', rowIndex: 3, colIndex: 1, focused: true,
            page: 1, tabbable: 1
        });
        await page.keyboard.press('ArrowDown');
        expect(await read()).toMatchObject({
            text: 'Widget', rowIndex: 4, colIndex: 1, focused: true,
            page: 1, tabbable: 1
        });
        await page.keyboard.press('ArrowDown');
        expect(await read()).toMatchObject({
            text: 'Gadget', rowIndex: 5, colIndex: 1, focused: true,
            page: 2, tabbable: 1
        });
        await page.keyboard.press('ArrowUp');
        expect(await read()).toMatchObject({
            text: 'Widget', rowIndex: 4, colIndex: 1, focused: true,
            page: 1, tabbable: 1
        });

        await page.keyboard.press('Control+End');
        expect(await read()).toMatchObject({
            text: '840.30', rowIndex: 7, colIndex: 3, focused: true,
            page: 2, tabbable: 1
        });
        await page.keyboard.press('Control+Home');
        expect(await read()).toMatchObject({
            text: 'North', rowIndex: 2, colIndex: 0, focused: true,
            page: 1, tabbable: 1
        });
    });

test('paging keeps active cell and selection on their page',
    async ({ page }) => {
        await mountEngine(page, {
            paging: true,
            grid: { selection: true, default_selection: 'both' }
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            const active = ext.getActiveCell();
            const visible = (el) => {
                const row = el.nodeName === 'TD' ? el.parentNode : el;
                return row.style.display !== 'none';
            };
            const firstVisible = rows.find(visible);
            return {
                page: tf.feature('paging').currentPageNb,
                selectedRows: ext.getSelectedRows().map(
                    (row) => rows.indexOf(row)),
                active: active ? [
                    rows.indexOf(active.parentNode), active.cellIndex
                ] : null,
                visibleActiveRows: Array.from(
                    table.querySelectorAll('.ezActiveRow'))
                    .filter(visible)
                    .map((row) => rows.indexOf(row)),
                visibleActiveCells: Array.from(
                    table.querySelectorAll('.ezActiveCell'))
                    .filter(visible)
                    .map((cell) => [
                        rows.indexOf(cell.parentNode), cell.cellIndex
                    ]),
                firstCellSelected: firstVisible.cells[0]
                    .getAttribute('aria-selected'),
                firstCellClasses: firstVisible.cells[0].className,
                firstRowClasses: firstVisible.className,
                tabStop: Array.from(table.querySelectorAll(
                    'tbody td[tabindex="0"]')).map((cell) => [
                    rows.indexOf(cell.parentNode), cell.cellIndex
                ])
            };
        });
        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();
        const changePage = (index) => page.evaluate((pageIndex) => {
            window.__tf.feature('paging').changePage(pageIndex);
        }, index);

        await row(0).click();
        expect(await read()).toEqual({
            page: 1,
            selectedRows: [0],
            active: [0, 0],
            visibleActiveRows: [0],
            visibleActiveCells: [[0, 0]],
            firstCellSelected: 'true',
            firstCellClasses: 'ezActiveCell ezETSelectedCell',
            firstRowClasses: 'ezActiveRow ezSelectedRow',
            tabStop: [[0, 0]]
        });

        await changePage(1);
        expect(await read()).toEqual({
            page: 2,
            selectedRows: [0],
            active: [0, 0],
            visibleActiveRows: [],
            visibleActiveCells: [],
            firstCellSelected: 'false',
            firstCellClasses: '',
            firstRowClasses: '',
            tabStop: [[3, 0]]
        });

        await changePage(0);
        expect(await read()).toEqual({
            page: 1,
            selectedRows: [0],
            active: [0, 0],
            visibleActiveRows: [0],
            visibleActiveCells: [[0, 0]],
            firstCellSelected: 'true',
            firstCellClasses: 'ezActiveCell ezETSelectedCell',
            firstRowClasses: 'ezActiveRow ezSelectedRow',
            tabStop: [[0, 0]]
        });
    });

test('row selection tracks aria-selected and fires row callbacks',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'row' },
            record: true
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const rows = Array.from(tf.dom().tBodies[0].rows);
            const active = ext.getActiveCell();
            return {
                rows: rows.map((r) => r.getAttribute('aria-selected')),
                cells: rows.map((r) => Array.from(r.cells)
                    .map((c) => c.getAttribute('aria-selected'))),
                selected: ext.getSelectedValues(),
                active: active && {
                    text: active.textContent,
                    rowIndex: active.parentNode.rowIndex,
                    cellIndex: active.cellIndex
                },
                focused: Boolean(active &&
                    document.activeElement === active),
                events: window.__gridEvents.slice()
            };
        });

        const initial = await read();
        expect(initial.rows).toEqual(Array(6).fill('false'));
        expect(initial.cells).toEqual(
            Array(6).fill(null).map(() => Array(4).fill(null)));
        expect(initial.selected).toEqual([]);
        expect(initial.active).toEqual({
            text: 'North', rowIndex: 2, cellIndex: 0
        });
        expect(initial.events).toEqual([]);

        await page.locator('#grid-engine tbody tr').nth(1)
            .locator('td').first().click();
        const clicked = await read();
        expect(clicked.rows).toEqual([
            'false', 'true', 'false', 'false', 'false', 'false'
        ]);
        expect(clicked.cells).toEqual(
            Array(6).fill(null).map(() => Array(4).fill(null)));
        expect(clicked.selected).toEqual([
            ['North', 'Gadget', '3', '240.25']
        ]);
        expect(clicked.active).toEqual({
            text: 'North', rowIndex: 3, cellIndex: 0
        });
        expect(clicked.focused).toBe(true);
        expect(clicked.events).toEqual([
            {
                name: 'before:row', tag: 'TR', rowIndex: 3, cellIndex: null,
                event: 'click', key: null, selected: [], hasApi: true
            },
            {
                name: 'after:row', tag: 'TR', rowIndex: 3, cellIndex: null,
                event: 'click', key: null,
                selected: [['North', 'Gadget', '3', '240.25']],
                hasApi: true
            }
        ]);

        await page.keyboard.press('ArrowDown');
        const moved = await read();
        expect(moved.rows).toEqual([
            'false', 'false', 'true', 'false', 'false', 'false'
        ]);
        expect(moved.selected).toEqual([
            ['South', 'Widget', '4', '410.00']
        ]);
        expect(moved.active).toEqual({
            text: 'South', rowIndex: 4, cellIndex: 0
        });
        expect(moved.focused).toBe(true);
        const moveEvents = moved.events.slice(2);
        expect(moveEvents).toEqual([
            {
                name: 'before:row', tag: 'TR', rowIndex: 4, cellIndex: null,
                event: 'keydown', key: 'ArrowDown',
                selected: [['North', 'Gadget', '3', '240.25']],
                hasApi: true
            },
            {
                name: 'after:row', tag: 'TR', rowIndex: 4, cellIndex: null,
                event: 'keydown', key: 'ArrowDown',
                selected: [['South', 'Widget', '4', '410.00']],
                hasApi: true
            }
        ]);

        await page.evaluate(() => {
            window.__gridEvents.length = 0;
        });
        await page.keyboard.press('Enter');
        const enter = await read();
        expect(enter.events).toEqual([{
            name: 'validate', tag: 'TR', rowIndex: 4, cellIndex: null,
            event: 'keydown', key: 'Enter',
            selected: [['South', 'Widget', '4', '410.00']],
            hasApi: true
        }]);

        await page.evaluate(() => {
            window.__gridEvents.length = 0;
        });
        await page.keyboard.press('Space');
        expect((await read()).events).toEqual([]);

        await page.evaluate(() => {
            window.__gridEvents.length = 0;
        });
        await page.locator('#grid-engine tbody tr').first()
            .locator('td').first().dblclick();
        const doubleClick = await read();
        const validations = doubleClick.events.filter(
            (entry) => entry.name === 'validate');
        expect(validations).toEqual([{
            name: 'validate', tag: 'TR', rowIndex: 2, cellIndex: null,
            event: 'dblclick', key: null,
            selected: [['North', 'Widget', '2', '125.50']],
            hasApi: true
        }]);
        expect(doubleClick.events.map((entry) => entry.name)).toEqual([
            'before:row', 'after:row', 'validate'
        ]);

        const cleared = await page.evaluate(() => {
            const ext = window.__tf.extension('advancedGrid');
            ext.clearSelections();
            const rows = Array.from(
                window.__tf.dom().tBodies[0].rows);
            return {
                rows: rows.map((r) => r.getAttribute('aria-selected')),
                selected: ext.getSelectedValues(),
                selectedRows: ext.getSelectedRows().length
            };
        });
        expect(cleared.rows).toEqual(Array(6).fill('false'));
        expect(cleared.selected).toEqual([]);
        expect(cleared.selectedRows).toBe(0);
    });

test('cell selection tracks aria-selected and fires cell callbacks',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'cell' },
            record: true
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const rows = Array.from(tf.dom().tBodies[0].rows);
            const active = ext.getActiveCell();
            return {
                rows: rows.map((r) => r.getAttribute('aria-selected')),
                cells: rows.map((r) => Array.from(r.cells)
                    .map((c) => c.getAttribute('aria-selected'))),
                selected: ext.getSelectedValues(),
                active: active && {
                    text: active.textContent,
                    rowIndex: active.parentNode.rowIndex,
                    cellIndex: active.cellIndex
                },
                focused: Boolean(active &&
                    document.activeElement === active),
                events: window.__gridEvents.slice()
            };
        });

        const initial = await read();
        expect(initial.rows).toEqual(Array(6).fill(null));
        expect(initial.cells).toEqual(Array(6).fill(null)
            .map(() => Array(4).fill('false')));
        expect(initial.selected).toEqual([]);
        expect(initial.events).toEqual([]);

        await page.locator('#grid-engine tbody tr').first()
            .locator('td').first().click();
        const clicked = await read();
        expect(clicked.rows).toEqual(Array(6).fill(null));
        expect(clicked.cells[0][0]).toBe('true');
        expect(clicked.cells[0].slice(1)).toEqual(['false', 'false', 'false']);
        expect(clicked.cells.slice(1).flat())
            .toEqual(Array(20).fill('false'));
        expect(clicked.selected).toEqual([
            ['North', 'Widget', '2', '125.50']
        ]);
        expect(clicked.active).toEqual({
            text: 'North', rowIndex: 2, cellIndex: 0
        });
        expect(clicked.events).toEqual([
            {
                name: 'before:cell', tag: 'TD', rowIndex: 2, cellIndex: 0,
                event: 'click', key: null, selected: [], hasApi: true
            },
            {
                name: 'after:cell', tag: 'TD', rowIndex: 2, cellIndex: 0,
                event: 'click', key: null,
                selected: [['North', 'Widget', '2', '125.50']],
                hasApi: true
            }
        ]);

        await page.keyboard.press('ArrowRight');
        const moved = await read();
        expect(moved.cells[0]).toEqual(['false', 'true', 'false', 'false']);
        expect(moved.selected).toEqual([
            ['North', 'Widget', '2', '125.50']
        ]);
        expect(moved.active).toEqual({
            text: 'Widget', rowIndex: 2, cellIndex: 1
        });
        expect(moved.focused).toBe(true);
        const moveEvents = moved.events.slice(2);
        expect(moveEvents.map((entry) => entry.name))
            .toEqual(['before:cell', 'after:cell']);
        expect(moveEvents[0]).toMatchObject({
            event: 'keydown', key: 'ArrowRight',
            rowIndex: 2, cellIndex: 1,
            selected: [['North', 'Widget', '2', '125.50']]
        });
        expect(moveEvents[1]).toMatchObject({
            event: 'keydown', key: 'ArrowRight',
            rowIndex: 2, cellIndex: 1,
            selected: [['North', 'Widget', '2', '125.50']]
        });

        const cleared = await page.evaluate(() => {
            const ext = window.__tf.extension('advancedGrid');
            ext.clearSelections();
            const rows = Array.from(
                window.__tf.dom().tBodies[0].rows);
            return {
                cells: rows.map((r) => Array.from(r.cells)
                    .map((c) => c.getAttribute('aria-selected'))),
                selected: ext.getSelectedValues(),
                selectedRows: ext.getSelectedRows().length
            };
        });
        expect(cleared.cells).toEqual(Array(6).fill(null)
            .map(() => Array(4).fill('false')));
        expect(cleared.selected).toEqual([]);
        expect(cleared.selectedRows).toBe(0);
    });

test('callbacks receive ezEditTable-compatible Selection facade',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'both' },
            record: true
        });

        await page.locator('#grid-engine tbody tr').nth(1)
            .locator('td').nth(1).click();
        await page.keyboard.press('Enter');
        await page.locator('#grid-engine tbody tr').nth(2)
            .locator('td').nth(1).dblclick();

        const args = await page.evaluate(() =>
            window.__callbackArgs.slice());
        const firstRow = ['North', 'Gadget', '3', '240.25'];
        const secondRow = ['South', 'Widget', '4', '410.00'];
        expect(args).toEqual([
            {
                name: 'before:cell',
                activeRowValues: firstRow,
                selectedValues: [],
                defaultSelection: 'both'
            },
            {
                name: 'after:cell',
                activeRowValues: firstRow,
                selectedValues: [firstRow],
                defaultSelection: 'both'
            },
            {
                name: 'validate',
                activeRowValues: firstRow,
                selectedValues: [firstRow],
                defaultSelection: 'both'
            },
            {
                name: 'before:cell',
                activeRowValues: secondRow,
                selectedValues: [firstRow],
                defaultSelection: 'both'
            },
            {
                name: 'after:cell',
                activeRowValues: secondRow,
                selectedValues: [secondRow],
                defaultSelection: 'both'
            },
            {
                name: 'validate',
                activeRowValues: secondRow,
                selectedValues: [secondRow],
                defaultSelection: 'both'
            }
        ]);
    });

test('native Selection facade exposes legacy row and cell helpers',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'both' }
        });

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const grid = tf.extension('advancedGrid')._impl;
            const selection = grid.Selection;
            const {
                GetRowValues: getRowValues,
                IsRowSelected: isRowSelected,
                IsCellSelected: isCellSelected,
                SelectRow: selectRow,
                SelectCell: selectCell,
                DeselectRow: deselectRow,
                DeselectCell: deselectCell,
                SelectRowsByIndexes: selectRowsByIndexes,
                ClearSelections: clearSelections,
                GetSelectedValues: getSelectedValues,
                GetActiveRowValues: getActiveRowValues
            } = selection;
            const table = tf.dom();
            const rows = table.tBodies[0].rows;
            const row = rows[0];
            const cell = row.cells[1];

            const initial = {
                rowValues: getRowValues(row),
                nullValues: getRowValues(null),
                rowSelected: isRowSelected(row),
                cellSelected: isCellSelected(cell),
                selectedRows: selection.selectedRows.length
            };

            const legacyEvt = { type: 'legacy' };
            selectRow(row, legacyEvt);
            const selectedRow = {
                activeRow: selection.activeRow === row,
                activeCell: selection.activeCell === row.cells[0],
                rowSelected: isRowSelected(row),
                cellSelected: isCellSelected(row.cells[0]),
                selectedRows: selection.selectedRows
                    .map((item) => item === row),
                selectedValues: getSelectedValues(),
                activeRowValues: getActiveRowValues()
            };

            deselectRow(row);
            const rowDeselected = {
                rowSelected: isRowSelected(row),
                cellSelected: isCellSelected(row.cells[0]),
                rowAria: row.getAttribute('aria-selected'),
                cellAria: row.cells[0].getAttribute('aria-selected'),
                rowSelectedClass: row.classList.contains(
                    'ezSelectedRow'),
                cellSelectedClass: row.cells[0].classList.contains(
                    'ezETSelectedCell')
            };

            // Single selection keeps the last row in the list.
            selectRowsByIndexes([rows[1].rowIndex, rows[2].rowIndex]);
            const multipleRows = {
                firstSelected: isRowSelected(rows[1]),
                secondSelected: isRowSelected(rows[2]),
                activeRow: selection.activeRow === rows[2],
                activeCell: selection.activeCell === rows[2].cells[0],
                selectedValues: getSelectedValues()
            };

            const targetCell = rows[3].cells[2];
            selectCell(targetCell, legacyEvt);
            const selectedCell = {
                cellSelected: isCellSelected(targetCell),
                rowSelected: isRowSelected(rows[3]),
                activeCell: selection.activeCell === targetCell,
                rowValues: getRowValues(rows[3])
            };

            deselectCell(targetCell);
            const cellDeselected = {
                cellSelected: isCellSelected(targetCell),
                rowSelected: isRowSelected(rows[3]),
                rowAria: rows[3].getAttribute('aria-selected'),
                cellAria: targetCell.getAttribute('aria-selected'),
                rowSelectedClass: rows[3].classList.contains(
                    'ezSelectedRow'),
                cellSelectedClass: targetCell.classList.contains(
                    'ezETSelectedCell')
            };

            clearSelections();
            const cleared = {
                rowSelected: isRowSelected(rows[2]),
                cellSelected: isCellSelected(rows[2].cells[0]),
                selectedRows: selection.selectedRows.length
            };

            return {
                initial, selectedRow, rowDeselected, multipleRows,
                selectedCell, cellDeselected, cleared
            };
        });

        expect(result.initial).toEqual({
            rowValues: ['North', 'Widget', '2', '125.50'],
            nullValues: [],
            rowSelected: false,
            cellSelected: false,
            selectedRows: 0
        });
        expect(result.selectedRow).toEqual({
            activeRow: true,
            activeCell: true,
            rowSelected: true,
            cellSelected: true,
            selectedRows: [true],
            selectedValues: [
                ['North', 'Widget', '2', '125.50']
            ],
            activeRowValues: ['North', 'Widget', '2', '125.50']
        });
        expect(result.rowDeselected).toEqual({
            rowSelected: false,
            cellSelected: false,
            rowAria: 'false',
            cellAria: 'false',
            rowSelectedClass: false,
            cellSelectedClass: false
        });
        expect(result.multipleRows).toEqual({
            firstSelected: false,
            secondSelected: true,
            activeRow: true,
            activeCell: true,
            selectedValues: [
                ['South', 'Widget', '4', '410.00']
            ]
        });
        expect(result.selectedCell).toEqual({
            cellSelected: true,
            rowSelected: true,
            activeCell: true,
            rowValues: ['South', 'Gadget', '5', '625.10']
        });
        expect(result.cellDeselected).toEqual({
            cellSelected: false,
            rowSelected: false,
            rowAria: 'false',
            cellAria: 'false',
            rowSelectedClass: false,
            cellSelectedClass: false
        });
        expect(result.cleared).toEqual({
            rowSelected: false,
            cellSelected: false,
            selectedRows: 0
        });
    });

test('native Selection facade pairs row and cell state in cell mode',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'cell' }
        });

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const grid = tf.extension('advancedGrid')._impl;
            const selection = grid.Selection;
            const {
                SelectRow: selectRow,
                SelectCell: selectCell,
                DeselectRow: deselectRow,
                DeselectCell: deselectCell,
                IsRowSelected: isRowSelected,
                IsCellSelected: isCellSelected
            } = selection;
            const row = tf.dom().tBodies[0].rows[0];
            const cell = row.cells[1];

            selectRow(row);
            const selectedByRow = {
                rowSelected: isRowSelected(row),
                cellSelected: isCellSelected(row.cells[0]),
                selectedRows: selection.selectedRows.length,
                rowAria: row.getAttribute('aria-selected'),
                cellAria: row.cells[0].getAttribute('aria-selected'),
                cellSelectedClass: row.cells[0].classList.contains(
                    'ezETSelectedCell')
            };

            deselectRow(row);
            const rowDeselected = {
                rowSelected: isRowSelected(row),
                cellSelected: isCellSelected(row.cells[0]),
                selectedRows: selection.selectedRows.length,
                cellAria: row.cells[0].getAttribute('aria-selected'),
                cellSelectedClass: row.cells[0].classList.contains(
                    'ezETSelectedCell')
            };

            selectCell(cell);
            deselectCell(cell);
            const cellDeselected = {
                rowSelected: isRowSelected(row),
                cellSelected: isCellSelected(cell),
                selectedRows: selection.selectedRows.length
            };

            return { selectedByRow, rowDeselected, cellDeselected };
        });

        expect(result.selectedByRow).toEqual({
            rowSelected: true,
            cellSelected: true,
            selectedRows: 1,
            rowAria: null,
            cellAria: 'true',
            cellSelectedClass: true
        });
        expect(result.rowDeselected).toEqual({
            rowSelected: false,
            cellSelected: false,
            selectedRows: 0,
            cellAria: 'false',
            cellSelectedClass: false
        });
        expect(result.cellDeselected).toEqual({
            rowSelected: false,
            cellSelected: false,
            selectedRows: 0
        });
    });

test('both selection marks row and cell aria-selected together',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'both' },
            record: true
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const rows = Array.from(tf.dom().tBodies[0].rows);
            const active = ext.getActiveCell();
            return {
                rows: rows.map((r) => r.getAttribute('aria-selected')),
                cells: rows.map((r) => Array.from(r.cells)
                    .map((c) => c.getAttribute('aria-selected'))),
                selected: ext.getSelectedValues(),
                active: active && {
                    text: active.textContent,
                    rowIndex: active.parentNode.rowIndex,
                    cellIndex: active.cellIndex
                },
                events: window.__gridEvents.slice()
            };
        });

        const initial = await read();
        expect(initial.rows).toEqual(Array(6).fill('false'));
        expect(initial.cells).toEqual(Array(6).fill(null)
            .map(() => Array(4).fill('false')));
        expect(initial.events).toEqual([]);

        await page.locator('#grid-engine tbody tr').nth(1)
            .locator('td').nth(1).click();
        const clicked = await read();
        expect(clicked.rows).toEqual([
            'false', 'true', 'false', 'false', 'false', 'false'
        ]);
        expect(clicked.cells[1]).toEqual(
            ['false', 'true', 'false', 'false']);
        expect(clicked.selected).toEqual([
            ['North', 'Gadget', '3', '240.25']
        ]);
        expect(clicked.active).toEqual({
            text: 'Gadget', rowIndex: 3, cellIndex: 1
        });
        expect(clicked.events.map((entry) => entry.name)).toEqual([
            'before:cell', 'after:cell'
        ]);
        expect(clicked.events[0]).toMatchObject({
            name: 'before:cell', tag: 'TD', event: 'click',
            rowIndex: 3, cellIndex: 1, selected: []
        });
        expect(clicked.events[1]).toMatchObject({
            name: 'after:cell', tag: 'TD', event: 'click',
            rowIndex: 3, cellIndex: 1,
            selected: [['North', 'Gadget', '3', '240.25']]
        });

        await page.keyboard.press('ArrowDown');
        const moved = await read();
        expect(moved.rows).toEqual([
            'false', 'false', 'true', 'false', 'false', 'false'
        ]);
        expect(moved.cells[1]).toEqual(
            ['false', 'false', 'false', 'false']);
        expect(moved.cells[2]).toEqual(
            ['false', 'true', 'false', 'false']);
        expect(moved.selected).toEqual([
            ['South', 'Widget', '4', '410.00']
        ]);
        expect(moved.active).toEqual({
            text: 'Widget', rowIndex: 4, cellIndex: 1
        });

        const cleared = await page.evaluate(() => {
            const ext = window.__tf.extension('advancedGrid');
            ext.clearSelections();
            const rows = Array.from(
                window.__tf.dom().tBodies[0].rows);
            return {
                rows: rows.map((r) => r.getAttribute('aria-selected')),
                cells: rows.map((r) => Array.from(r.cells)
                    .map((c) => c.getAttribute('aria-selected'))),
                selected: ext.getSelectedValues()
            };
        });
        expect(cleared.rows).toEqual(Array(6).fill('false'));
        expect(cleared.cells).toEqual(Array(6).fill(null)
            .map(() => Array(4).fill('false')));
        expect(cleared.selected).toEqual([]);
    });

test('multiple selection model toggles rows with Ctrl and ranges with Shift',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'row',
                selection_model: 'multiple'
            }
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            return {
                model: ext.selectionModel,
                multiselectable: table.getAttribute('aria-multiselectable'),
                rows: Array.from(table.tBodies[0].rows).map(
                    (row) => row.getAttribute('aria-selected')),
                selected: ext.getSelectedValues(),
                selectedCount: ext.getSelectedRows().length,
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length
            };
        });
        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();

        expect(await read()).toMatchObject({
            model: 'multiple',
            multiselectable: 'true',
            selected: [],
            selectedCount: 0
        });

        await row(0).click();
        expect(await read()).toMatchObject({
            selected: [['North', 'Widget', '2', '125.50']],
            selectedCount: 1
        });

        await row(2).click({ modifiers: ['Control'] });
        expect(await read()).toMatchObject({
            rows: ['true', 'false', 'true', 'false', 'false', 'false'],
            selectedCount: 2,
            trueRows: 2,
            rowClasses: 2
        });

        await row(0).click({ modifiers: ['Control'] });
        expect(await read()).toMatchObject({
            rows: ['false', 'false', 'true', 'false', 'false', 'false'],
            selected: [['South', 'Widget', '4', '410.00']],
            selectedCount: 1,
            trueRows: 1
        });

        await row(1).click();
        await row(3).click({ modifiers: ['Shift'] });
        expect(await read()).toMatchObject({
            rows: ['false', 'true', 'true', 'true', 'false', 'false'],
            selected: [
                ['North', 'Gadget', '3', '240.25'],
                ['South', 'Widget', '4', '410.00'],
                ['South', 'Gadget', '5', '625.10']
            ],
            selectedCount: 3,
            trueRows: 3,
            rowClasses: 3
        });

        const trimmed = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            ext.selectionModel = 'single';
            return {
                model: ext.selectionModel,
                multiselectable: table.getAttribute('aria-multiselectable'),
                rows: Array.from(table.tBodies[0].rows).map(
                    (row) => row.getAttribute('aria-selected')),
                selected: ext.getSelectedValues(),
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length
            };
        });
        expect(trimmed).toEqual({
            model: 'single',
            multiselectable: null,
            rows: ['false', 'false', 'false', 'true', 'false', 'false'],
            selected: [['South', 'Gadget', '5', '625.10']],
            trueRows: 1,
            rowClasses: 1
        });
    });

test('multiple selection range skips filtered rows in both mode',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'both',
                selection_model: 'multiple'
            }
        });
        await page.evaluate(() => {
            const tf = window.__tf;
            tf.setFilterValue(1, 'Widget');
            tf.filter();
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const rows = Array.from(tf.dom().tBodies[0].rows);
            return {
                visible: rows.filter(
                    (row) => row.style.display !== 'none')
                    .map((row) => row.cells[1].textContent),
                selectedRows: ext.getSelectedRows().map((row) => [
                    rows.indexOf(row), row.cells[1].textContent
                ]),
                selectedValues: ext.getSelectedValues(),
                rowAria: rows.map(
                    (row) => row.getAttribute('aria-selected')),
                cellAria: rows.map(
                    (row) => row.cells[0].getAttribute('aria-selected')),
                trueRows: tf.dom().querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                trueCells: tf.dom().querySelectorAll(
                    'tbody td[aria-selected="true"]').length
            };
        });
        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();

        expect((await read()).visible).toEqual(
            ['Widget', 'Widget', 'Widget']);

        await row(0).click();
        await row(4).click({ modifiers: ['Shift'] });

        expect(await read()).toEqual({
            visible: ['Widget', 'Widget', 'Widget'],
            selectedRows: [
                [0, 'Widget'], [2, 'Widget'], [4, 'Widget']
            ],
            selectedValues: [
                ['North', 'Widget', '2', '125.50'],
                ['South', 'Widget', '4', '410.00'],
                ['West', 'Widget', '6', '730.20']
            ],
            rowAria: ['true', 'false', 'true', 'false', 'true', 'false'],
            cellAria: ['false', 'false', 'false', 'false', 'true', 'false'],
            trueRows: 3,
            trueCells: 1
        });
    });

test('multiple selection persists across pages and prunes filtered rows',
    async ({ page }) => {
        await mountEngine(page, {
            paging: true,
            grid: {
                selection: true,
                default_selection: 'both',
                selection_model: 'multiple'
            }
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            return {
                page: tf.feature('paging').currentPageNb,
                rowAria: rows.map(
                    (row) => row.getAttribute('aria-selected')),
                cellAria: rows.map(
                    (row) => row.cells[0].getAttribute('aria-selected')),
                selected: ext.getSelectedValues(),
                selectedCount: ext.getSelectedRows().length,
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length,
                trueCells: table.querySelectorAll(
                    'tbody td[aria-selected="true"]').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length
            };
        });
        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();
        const changePage = (index) => page.evaluate((pageIndex) => {
            window.__tf.feature('paging').changePage(pageIndex);
        }, index);

        await row(0).click();
        await changePage(1);
        expect(await read()).toEqual({
            page: 2,
            rowAria: ['true', 'false', 'false', 'false', 'false', 'false'],
            cellAria: ['true', 'false', 'false', 'false', 'false', 'false'],
            selected: [['North', 'Widget', '2', '125.50']],
            selectedCount: 1,
            trueRows: 1,
            rowClasses: 1,
            trueCells: 1,
            cellClasses: 1
        });

        await row(3).click({ modifiers: ['Control'] });
        await changePage(0);
        expect(await read()).toEqual({
            page: 1,
            rowAria: ['true', 'false', 'false', 'true', 'false', 'false'],
            cellAria: ['false', 'false', 'false', 'true', 'false', 'false'],
            selected: [
                ['North', 'Widget', '2', '125.50'],
                ['South', 'Gadget', '5', '625.10']
            ],
            selectedCount: 2,
            trueRows: 2,
            rowClasses: 2,
            trueCells: 1,
            cellClasses: 1
        });

        await page.evaluate(() => {
            const tf = window.__tf;
            tf.setFilterValue(1, 'Widget');
            tf.filter();
        });
        expect(await read()).toEqual({
            page: 1,
            rowAria: ['true', 'false', 'false', 'false', 'false', 'false'],
            cellAria: ['false', 'false', 'false', 'false', 'false', 'false'],
            selected: [['North', 'Widget', '2', '125.50']],
            selectedCount: 1,
            trueRows: 1,
            rowClasses: 1,
            trueCells: 0,
            cellClasses: 0
        });
    });

test('multiple selection in both mode keeps one selected cell',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'both',
                selection_model: 'multiple'
            }
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            return {
                selectedRows: ext.getSelectedRows().map(
                    (row) => rows.indexOf(row)),
                selectedCells: ext._impl.selectedCells.map((cell) => [
                    rows.indexOf(cell.parentNode), cell.cellIndex
                ]),
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                trueCells: table.querySelectorAll(
                    'tbody td[aria-selected="true"]').length,
                activeRows: table.querySelectorAll('.ezActiveRow').length,
                activeCells: table.querySelectorAll('.ezActiveCell').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length
            };
        });
        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();

        await row(0).click();
        expect(await read()).toEqual({
            selectedRows: [0],
            selectedCells: [[0, 0]],
            trueRows: 1,
            trueCells: 1,
            activeRows: 1,
            activeCells: 1,
            rowClasses: 1,
            cellClasses: 1
        });

        await row(2).click({ modifiers: ['Control'] });
        await row(4).click({ modifiers: ['Control'] });
        expect(await read()).toEqual({
            selectedRows: [0, 2, 4],
            selectedCells: [[4, 0]],
            trueRows: 3,
            trueCells: 1,
            activeRows: 1,
            activeCells: 1,
            rowClasses: 3,
            cellClasses: 1
        });

        await row(1).click();
        await row(3).click({ modifiers: ['Shift'] });
        expect(await read()).toEqual({
            selectedRows: [1, 2, 3],
            selectedCells: [[3, 0]],
            trueRows: 3,
            trueCells: 1,
            activeRows: 1,
            activeCells: 1,
            rowClasses: 3,
            cellClasses: 1
        });

        await row(3).click();
        await row(0).click({ modifiers: ['Shift'] });
        expect(await read()).toEqual({
            selectedRows: [0, 1, 2, 3],
            selectedCells: [[0, 0]],
            trueRows: 4,
            trueCells: 1,
            activeRows: 1,
            activeCells: 1,
            rowClasses: 4,
            cellClasses: 1
        });

        const trimmed = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            ext.selectionModel = 'single';
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            return {
                selectedRows: ext.getSelectedRows().map(
                    (row) => rows.indexOf(row)),
                selectedCells: ext._impl.selectedCells.map((cell) => [
                    rows.indexOf(cell.parentNode), cell.cellIndex
                ]),
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                trueCells: table.querySelectorAll(
                    'tbody td[aria-selected="true"]').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length
            };
        });
        expect(trimmed).toEqual({
            selectedRows: [0],
            selectedCells: [[0, 0]],
            trueRows: 1,
            trueCells: 1,
            rowClasses: 1,
            cellClasses: 1
        });
    });

test('switching to single drops hidden-by-paging selection',
    async ({ page }) => {
        await mountEngine(page, {
            paging: true,
            grid: {
                selection: true,
                default_selection: 'both',
                selection_model: 'multiple'
            }
        });

        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();
        const changePage = (index) => page.evaluate((pageIndex) => {
            window.__tf.feature('paging').changePage(pageIndex);
        }, index);

        await row(0).click();
        await changePage(1);
        await row(3).click({ modifiers: ['Control'] });
        await changePage(0);

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            const before = {
                selectedRows: ext.getSelectedRows().map(
                    (row) => rows.indexOf(row))
            };
            ext.selectionModel = 'single';
            const active = ext.getActiveCell();
            return {
                before,
                model: ext.selectionModel,
                multiselectable: table.getAttribute('aria-multiselectable'),
                selectedRows: ext.getSelectedRows().map(
                    (row) => rows.indexOf(row)),
                selectedCells: ext._impl.selectedCells.length,
                active: active ? [
                    rows.indexOf(active.parentNode), active.cellIndex
                ] : null,
                rowAria: rows.map(
                    (row) => row.getAttribute('aria-selected')),
                cellAria: rows.map(
                    (row) => row.cells[0].getAttribute('aria-selected')),
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length,
                trueCells: table.querySelectorAll(
                    'tbody td[aria-selected="true"]').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length
            };
        });

        expect(result).toEqual({
            before: { selectedRows: [0, 3] },
            model: 'single',
            multiselectable: null,
            selectedRows: [0],
            selectedCells: 1,
            active: [0, 0],
            rowAria: ['true', 'false', 'false', 'false', 'false', 'false'],
            cellAria: ['true', 'false', 'false', 'false', 'false', 'false'],
            trueRows: 1,
            rowClasses: 1,
            trueCells: 1,
            cellClasses: 1
        });
    });

test('multiple selection supports cell Ctrl toggle and Shift rectangle',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'cell',
                selection_model: 'multiple'
            }
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            return {
                cells: Array.from(table.tBodies[0].rows).map((row) =>
                    Array.from(row.cells).map(
                        (cell) => cell.getAttribute('aria-selected'))),
                selected: ext.getSelectedValues(),
                selectedCount: ext.getSelectedRows().length
            };
        });
        const cell = (row, col) => page.locator('#grid-engine tbody tr')
            .nth(row).locator('td').nth(col);

        await cell(0, 1).click();
        await cell(1, 2).click({ modifiers: ['Control'] });
        expect(await read()).toMatchObject({
            selected: [
                ['North', 'Widget', '2', '125.50'],
                ['North', 'Gadget', '3', '240.25']
            ],
            selectedCount: 2
        });
        expect((await read()).cells[0]).toEqual(
            ['false', 'true', 'false', 'false']);
        expect((await read()).cells[1]).toEqual(
            ['false', 'false', 'true', 'false']);

        await cell(0, 1).click({ modifiers: ['Control'] });
        expect(await read()).toMatchObject({
            selected: [['North', 'Gadget', '3', '240.25']],
            selectedCount: 1
        });
        expect((await read()).cells[0]).toEqual(
            ['false', 'false', 'false', 'false']);

        await cell(0, 1).click();
        await cell(1, 2).click({ modifiers: ['Shift'] });
        const ranged = await read();
        expect(ranged.cells[0]).toEqual(
            ['false', 'true', 'true', 'false']);
        expect(ranged.cells[1]).toEqual(
            ['false', 'true', 'true', 'false']);
        expect(ranged.cells[2]).toEqual(
            ['false', 'false', 'false', 'false']);
        expect(ranged.selected).toEqual([
            ['North', 'Widget', '2', '125.50'],
            ['North', 'Gadget', '3', '240.25']
        ]);
        expect(ranged.selectedCount).toBe(2);
    });

test('Enter, Space and arrows keep multiple selection intact',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'row',
                selection_model: 'multiple',
                editable: true,
                editor_model: 'cell',
                cell_editors: [{ type: 'input' }]
            },
            record: true
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const active = ext.getActiveCell();
            return {
                activeText: active ? active.textContent : null,
                activeValues: active ?
                    ext.getActiveRowValues() : null,
                editing: Boolean(ext._impl.editing),
                selected: ext.getSelectedValues(),
                selectedCount: ext.getSelectedRows().length,
                events: window.__gridEvents.map((entry) => entry.name)
            };
        });
        const row = (index) => page.locator('#grid-engine tbody tr')
            .nth(index).locator('td').first();

        await row(0).click();
        await row(2).click({ modifiers: ['Control'] });
        expect(await read()).toMatchObject({
            selectedCount: 2,
            selected: [
                ['North', 'Widget', '2', '125.50'],
                ['South', 'Widget', '4', '410.00']
            ]
        });

        await page.evaluate(() => {
            window.__gridEvents.length = 0;
        });
        await page.keyboard.press('Enter');
        expect(await read()).toMatchObject({
            editing: true,
            selectedCount: 2,
            events: ['validate']
        });
        await page.keyboard.press('Escape');

        await page.keyboard.press('Space');
        expect(await read()).toMatchObject({
            editing: true,
            selectedCount: 2
        });
        await page.keyboard.press('Escape');

        const beforeArrow = await read();
        expect(beforeArrow.activeValues[1]).toBe('Widget');
        await page.keyboard.press('ArrowDown');
        const afterArrow = await read();
        expect(afterArrow.activeValues[1]).toBe('Gadget');
        expect(afterArrow.selected).toEqual(beforeArrow.selected);
        expect(afterArrow.selectedCount).toBe(2);
    });

test('programmatic selectRow and selectCell fire callbacks in multiple mode',
    async ({ page }) => {
        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'row',
                selection_model: 'multiple'
            },
            record: true
        });
        const rowsResult = await page.evaluate(() => {
            const ext = window.__tf.extension('advancedGrid');
            const rows = Array.from(
                window.__tf.dom().tBodies[0].rows);
            ext.selectRow(rows[0]);
            ext.selectRow(rows[2]);
            const selectRow = ext._impl.Selection.SelectRow;
            selectRow(rows[4]);
            window.__gridEvents = window.__gridEvents.filter(
                (entry) => entry.name.indexOf(':row') !== -1);
            const selected = ext.getSelectedRows();
            return {
                selectedIndexes: selected.map(
                    (row) => rows.indexOf(row)),
                events: window.__gridEvents.map((entry) => entry.name)
            };
        });
        expect(rowsResult.selectedIndexes).toEqual([0, 2, 4]);
        expect(rowsResult.events).toEqual([
            'before:row', 'after:row',
            'before:row', 'after:row',
            'before:row', 'after:row'
        ]);

        await mountEngine(page, {
            grid: {
                selection: true,
                default_selection: 'cell',
                selection_model: 'multiple'
            },
            record: true
        });
        const cellsResult = await page.evaluate(() => {
            const ext = window.__tf.extension('advancedGrid');
            const rows = Array.from(
                window.__tf.dom().tBodies[0].rows);
            ext.selectCell(rows[0].cells[1]);
            ext.selectCell(rows[1].cells[2]);
            const selectCell = ext._impl.Selection.SelectCell;
            selectCell(rows[3].cells[3]);
            window.__gridEvents = window.__gridEvents.filter(
                (entry) => entry.name.indexOf(':cell') !== -1);
            const active = ext.getActiveCell();
            return {
                selectedCount: ext.getSelectedRows().length,
                selectedCells: [
                    rows[0].cells[1], rows[1].cells[2], rows[3].cells[3]
                ].map((cell) => ext._impl.isCellSelected(cell)),
                activeText: active.textContent,
                events: window.__gridEvents.map((entry) => entry.name)
            };
        });
        expect(cellsResult.selectedCount).toBe(3);
        expect(cellsResult.selectedCells).toEqual([true, true, true]);
        expect(cellsResult.activeText).toBe('625.10');
        expect(cellsResult.events).toEqual([
            'before:cell', 'after:cell',
            'before:cell', 'after:cell',
            'before:cell', 'after:cell'
        ]);
    });

test('toggle off clears selection state and toggle on selects again',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'both' },
            record: true
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            return {
                selection: ext.selection,
                editable: ext.editable,
                selected: ext.getSelectedValues(),
                selectedRows: ext.getSelectedRows().length,
                trueAttrs: table.querySelectorAll(
                    'tbody [aria-selected="true"]').length,
                falseRows: table.querySelectorAll(
                    'tbody tr[aria-selected="false"]').length,
                falseCells: table.querySelectorAll(
                    'tbody td[aria-selected="false"]').length,
                rowClasses: table.querySelectorAll('.ezSelectedRow').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length,
                activeClasses: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell').length,
                events: window.__gridEvents.slice()
            };
        });
        const clickSelectedCell = () => page.locator(
            '#grid-engine tbody tr').nth(1).locator('td').nth(1).click();

        await clickSelectedCell();
        expect(await read()).toMatchObject({
            selection: true,
            editable: false,
            selected: [['North', 'Gadget', '3', '240.25']],
            selectedRows: 1,
            trueAttrs: 2,
            rowClasses: 1,
            cellClasses: 1
        });

        const disabled = await page.evaluate(() => {
            window.__gridEvents.length = 0;
            window.__tf.extension('advancedGrid').toggle();
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            return {
                selection: ext.selection,
                editable: ext.editable,
                selected: ext.getSelectedValues(),
                selectedRows: ext.getSelectedRows().length,
                selectedAttrs: table.querySelectorAll(
                    'tbody [aria-selected]').length,
                rowClasses: table.querySelectorAll(
                    '.ezSelectedRow').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length,
                activeClasses: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell').length
            };
        });
        expect(disabled).toEqual({
            selection: false,
            editable: true,
            selected: [],
            selectedRows: 0,
            selectedAttrs: 0,
            rowClasses: 0,
            cellClasses: 0,
            activeClasses: 0
        });
        expect(await read()).toMatchObject({ events: [] });

        await clickSelectedCell();
        expect(await read()).toMatchObject({
            selection: false,
            selected: [],
            selectedRows: 0,
            trueAttrs: 0,
            rowClasses: 0,
            cellClasses: 0,
            activeClasses: 0,
            events: []
        });

        const enabled = await page.evaluate(() => {
            const ext = window.__tf.extension('advancedGrid');
            ext.toggle();
            const table = window.__tf.dom();
            return {
                selection: ext.selection,
                editable: ext.editable,
                selected: ext.getSelectedValues(),
                selectedRows: ext.getSelectedRows().length,
                falseRows: table.querySelectorAll(
                    'tbody tr[aria-selected="false"]').length,
                falseCells: table.querySelectorAll(
                    'tbody td[aria-selected="false"]').length,
                rowClasses: table.querySelectorAll(
                    '.ezSelectedRow').length,
                cellClasses: table.querySelectorAll(
                    '.ezETSelectedCell').length,
                activeClasses: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell').length
            };
        });
        expect(enabled).toEqual({
            selection: true,
            editable: false,
            selected: [],
            selectedRows: 0,
            falseRows: 6,
            falseCells: 24,
            rowClasses: 0,
            cellClasses: 0,
            activeClasses: 2
        });

        await page.evaluate(() => {
            window.__gridEvents.length = 0;
        });
        await clickSelectedCell();
        const reselected = await read();
        expect(reselected).toMatchObject({
            selection: true,
            selected: [['North', 'Gadget', '3', '240.25']],
            selectedRows: 1,
            trueAttrs: 2,
            rowClasses: 1,
            cellClasses: 1
        });
        expect(reselected.events.map((entry) => entry.name)).toEqual([
            'before:cell', 'after:cell'
        ]);
    });

test('reset restores configured selection and editable flags',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'row' }
        });
        await page.locator('#grid-engine tbody tr').nth(1)
            .locator('td').nth(1).click();

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const snapshot = () => ({
                selection: ext.selection,
                editable: ext.editable,
                selected: ext.getSelectedValues(),
                selectedRows: ext.getSelectedRows().length,
                falseRows: table.querySelectorAll(
                    'tbody tr[aria-selected="false"]').length,
                selectedAttrs: table.querySelectorAll(
                    'tbody tr[aria-selected]').length
            });
            const initial = snapshot();
            ext.toggle();
            const toggled = snapshot();
            ext.reset();
            const reset = snapshot();
            ext.toggle();
            const editToggled = snapshot();
            ext.reset();
            return { initial, toggled, reset, editToggled };
        });

        expect(result.initial).toEqual({
            selection: true,
            editable: false,
            selected: [['North', 'Gadget', '3', '240.25']],
            selectedRows: 1,
            falseRows: 5,
            selectedAttrs: 6
        });
        expect(result.toggled).toEqual({
            selection: false,
            editable: true,
            selected: [],
            selectedRows: 0,
            falseRows: 0,
            selectedAttrs: 0
        });
        expect(result.reset).toEqual({
            selection: true,
            editable: false,
            selected: [],
            selectedRows: 0,
            falseRows: 6,
            selectedAttrs: 6
        });
        expect(result.editToggled).toEqual({
            selection: false,
            editable: true,
            selected: [],
            selectedRows: 0,
            falseRows: 0,
            selectedAttrs: 0
        });
    });

test('inline editors commit, cancel and move with Tab', async ({ page }) => {
    await mountEngine(page, {
        grid: {
            selection: true,
            default_selection: 'cell',
            editable: true,
            editor_model: 'cell',
            cell_editors: [
                { type: 'input', attributes: [['title', 'Edit Region']] },
                { type: 'textarea', attributes: { title: 'Edit Product' } },
                { type: 'select', attributes: [['title', 'Edit Units']] },
                { type: 'input', attributes: [['title', 'Edit Revenue']] }
            ]
        },
        selectCol: 2,
        record: true
    });

    const read = () => page.evaluate(() => {
        const tf = window.__tf;
        const ext = tf.extension('advancedGrid');
        const cell = ext.getActiveCell();
        const editor = cell &&
            cell.querySelector('input, textarea, select');
        const firstCell = tf.dom().tBodies[0].rows[0].cells[0];
        return {
            cellText: cell ? cell.textContent : null,
            firstText: firstCell.textContent,
            rowIndex: cell ? cell.parentNode.rowIndex : null,
            colIndex: cell ? cell.cellIndex : null,
            focusedCell: Boolean(cell && document.activeElement === cell),
            selected: cell ? cell.getAttribute('aria-selected') : null,
            modified: Boolean(cell &&
                cell.classList.contains('ezModifiedCell')),
            editor: editor && {
                tag: editor.tagName,
                type: editor.getAttribute('type'),
                value: editor.value,
                label: editor.getAttribute('aria-label'),
                title: editor.getAttribute('title'),
                className: editor.className,
                focused: document.activeElement === editor,
                options: editor.options ? Array.from(editor.options)
                    .map((option) => option.value) : null
            },
            edits: window.__cellEdits.slice()
        };
    });

    await page.locator('#grid-engine tbody td').first().click();
    await page.keyboard.press('Enter');
    expect(await read()).toMatchObject({
        rowIndex: 2,
        colIndex: 0,
        editor: {
            tag: 'INPUT',
            type: 'text',
            value: 'North',
            label: 'Edit Region',
            title: 'Edit Region',
            className: 'ezInputEditor',
            focused: true
        }
    });

    await page.locator('#grid-engine input.ezInputEditor').fill('Northeast');
    await page.keyboard.press('Enter');
    expect(await read()).toEqual({
        cellText: 'Northeast',
        firstText: 'Northeast',
        rowIndex: 2,
        colIndex: 0,
        focusedCell: true,
        selected: 'true',
        modified: true,
        editor: null,
        edits: [{
            text: 'Northeast',
            oldValue: 'North',
            newValue: 'Northeast',
            sameTf: true,
            hasGrid: true
        }]
    });

    await page.keyboard.press('Enter');
    await page.locator('#grid-engine input.ezInputEditor').fill('Discard');
    await page.keyboard.press('Escape');
    const cancelled = await read();
    expect(cancelled).toMatchObject({
        cellText: 'Northeast',
        firstText: 'Northeast',
        focusedCell: true,
        editor: null
    });
    expect(cancelled.edits).toHaveLength(1);

    await page.keyboard.press('Enter');
    await page.locator('#grid-engine input.ezInputEditor').fill('East');
    await page.keyboard.press('Tab');
    const tabbed = await read();
    expect(tabbed).toMatchObject({
        cellText: 'Widget',
        firstText: 'East',
        rowIndex: 2,
        colIndex: 1,
        focusedCell: true,
        editor: null
    });
    expect(tabbed.edits).toHaveLength(2);
    expect(tabbed.edits[1]).toMatchObject({
        oldValue: 'Northeast',
        newValue: 'East'
    });

    await page.keyboard.press('Enter');
    expect(await read()).toMatchObject({
        rowIndex: 2,
        colIndex: 1,
        editor: {
            tag: 'TEXTAREA',
            value: 'Widget',
            label: 'Edit Product',
            title: 'Edit Product',
            className: 'ezTextareaEditor',
            focused: true
        }
    });
    await page.locator('#grid-engine textarea.ezTextareaEditor').fill('Gizmo');
    await page.keyboard.press('Enter');
    const multiline = await read();
    expect(multiline.editor).toMatchObject({ tag: 'TEXTAREA' });
    expect(multiline.editor.value).toBe('Gizmo\n');
    await page.locator('#grid-engine textarea.ezTextareaEditor').fill('Gizmo');
    await page.keyboard.press('Control+Enter');
    const committedTextarea = await read();
    expect(committedTextarea).toMatchObject({
        cellText: 'Gizmo',
        rowIndex: 2,
        colIndex: 1,
        focusedCell: true,
        editor: null
    });
    expect(committedTextarea.edits).toHaveLength(3);
    expect(committedTextarea.edits[2]).toMatchObject({
        oldValue: 'Widget',
        newValue: 'Gizmo'
    });

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    expect(await read()).toMatchObject({
        rowIndex: 2,
        colIndex: 2,
        editor: {
            tag: 'SELECT',
            value: '2',
            label: 'Edit Units',
            title: 'Edit Units',
            className: 'ezSelectEditor',
            focused: true,
            options: ['2', '3', '4', '5', '6', '7']
        }
    });
    await page.locator('#grid-engine select.ezSelectEditor').selectOption('4');
    await page.keyboard.press('Enter');
    const committedSelect = await read();
    expect(committedSelect).toMatchObject({
        cellText: '4',
        rowIndex: 2,
        colIndex: 2,
        focusedCell: true,
        editor: null
    });
    expect(committedSelect.edits).toHaveLength(4);
    expect(committedSelect.edits[3]).toMatchObject({
        oldValue: '2',
        newValue: '4'
    });

    const apiResult = await page.evaluate(() => {
        const grid = window.__tf.extension('advancedGrid');
        const only = window.__cellEdits.length;
        const cell = window.__tf.dom().tBodies[0].rows[0].cells[3];
        const readCell = () => ({
            text: cell.textContent,
            editor: Boolean(cell.querySelector('input')),
            active: grid.getActiveCell() === cell
        });
        grid.editCell(cell);
        const opened = readCell();
        cell.querySelector('input').value = '200';
        grid.commitEdit();
        const committed = readCell();
        grid.editCell(cell);
        cell.querySelector('input').value = '999';
        grid.cancelEdit();
        return {
            opened,
            committed,
            cancelled: readCell(),
            edits: window.__cellEdits.length - only,
            lastEdit: window.__cellEdits[window.__cellEdits.length - 1]
        };
    });
    expect(apiResult).toEqual({
        opened: { text: '', editor: true, active: true },
        committed: { text: '200', editor: false, active: true },
        cancelled: { text: '200', editor: false, active: true },
        edits: 1,
        lastEdit: {
            text: '200',
            oldValue: '125.50',
            newValue: '200',
            sameTf: true,
            hasGrid: true
        }
    });
});

test('reconciles active cell and selection after filtering and sorting',
    async ({ page }) => {
        await mountEngine(page, {
            grid: { selection: true, default_selection: 'row' },
            sort: true
        });

        const read = () => page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const cell = ext.getActiveCell();
            const rows = Array.from(tf.dom().tBodies[0].rows);
            return {
                active: cell && {
                    region: cell.parentNode.cells[0].textContent,
                    product: cell.parentNode.cells[1].textContent,
                    rowIndex: cell.parentNode.rowIndex,
                    colIndex: cell.cellIndex,
                    focused: document.activeElement === cell,
                    tabindex: cell.getAttribute('tabindex')
                },
                tabbable: tf.dom().querySelectorAll(
                    'tbody td[tabindex="0"]').length,
                selectedRows: rows.filter(
                    (row) => row.getAttribute('aria-selected') === 'true')
                    .map((row) => row.cells[1].textContent),
                visibleProducts: rows
                    .filter((row) => row.style.display !== 'none')
                    .map((row) => row.cells[1].textContent)
            };
        });

        await page.locator('#grid-engine tbody td').first().click();
        expect(await read()).toMatchObject({
            active: {
                region: 'North', product: 'Widget', rowIndex: 2,
                colIndex: 0, focused: true, tabindex: '0'
            },
            tabbable: 1,
            selectedRows: ['Widget']
        });

        await page.evaluate(() => {
            const tf = window.__tf;
            tf.setFilterValue(1, 'Widget');
            tf.filter();
        });
        const stillVisible = await read();
        expect(stillVisible.active).toMatchObject({
            region: 'North', product: 'Widget', rowIndex: 2,
            colIndex: 0, tabindex: '0'
        });
        expect(stillVisible.selectedRows).toEqual(['Widget']);
        expect(stillVisible.visibleProducts).toEqual(
            ['Widget', 'Widget', 'Widget']);

        await page.evaluate(() => {
            const tf = window.__tf;
            tf.setFilterValue(1, 'Gadget');
            tf.filter();
        });
        const filtered = await read();
        expect(filtered.active).toMatchObject({
            region: 'North', product: 'Gadget', rowIndex: 3,
            colIndex: 0, focused: true, tabindex: '0'
        });
        expect(filtered.selectedRows).toEqual([]);
        expect(filtered.visibleProducts).toEqual(
            ['Gadget', 'Gadget', 'Gadget']);
        expect(filtered.tabbable).toBe(1);

        await page.evaluate(() => {
            window.__tf.clearFilters();
        });
        const cleared = await read();
        expect(cleared.active).toMatchObject({
            region: 'North', product: 'Gadget', rowIndex: 3,
            colIndex: 0, focused: true, tabindex: '0'
        });
        expect(cleared.selectedRows).toEqual([]);

        await page.evaluate(() => {
            const tf = window.__tf;
            const cell = tf.extension('advancedGrid').getActiveCell();
            cell.setAttribute('data-active-probe', '1');
            cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            tf.extension('sort').sortByColumnIndex(2, true);
        });
        const sorted = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const cell = ext.getActiveCell();
            const rows = Array.from(tf.dom().tBodies[0].rows);
            const headTbl = tf.dom();
            return {
                sameCell: cell.hasAttribute('data-active-probe'),
                region: cell.parentNode.cells[0].textContent,
                product: cell.parentNode.cells[1].textContent,
                units: cell.parentNode.cells[2].textContent,
                rowIndex: cell.parentNode.rowIndex,
                focused: document.activeElement === cell,
                tabindex: cell.getAttribute('tabindex'),
                tabbable: headTbl.querySelectorAll(
                    'tbody td[tabindex="0"]').length,
                selectedRows: rows.filter(
                    (row) => row.getAttribute('aria-selected') === 'true')
                    .map((row) => row.cells[1].textContent),
                order: rows.map((row) => row.cells[2].textContent),
                roles: rows.slice(0, 2).map((row) => [
                    row.getAttribute('role'),
                    Array.from(row.cells).map(
                        (cell) => cell.getAttribute('role'))
                ])
            };
        });
        expect(sorted).toEqual({
            sameCell: true,
            region: 'North',
            product: 'Gadget',
            units: '3',
            rowIndex: 6,
            focused: false,
            tabindex: '0',
            tabbable: 1,
            selectedRows: ['Gadget'],
            order: ['7', '6', '5', '4', '3', '2'],
            roles: [
                ['row', ['gridcell', 'gridcell', 'gridcell', 'gridcell']],
                ['row', ['gridcell', 'gridcell', 'gridcell', 'gridcell']]
            ]
        });
    });

test('keeps tf-sort-header and aria-sort working on plain and grid layouts',
    async ({ page }) => {
        await mountEngine(page, {
            sort: true,
            grid: { selection: true, default_selection: 'row' }
        });

        const plainInitial = await page.evaluate(() => {
            const tf = window.__tf;
            const headers = Array.from(
                tf.dom().querySelectorAll('thead tf-sort-header'));
            const cells = headers.map((header) => header.closest('th'));
            const active = tf.extension('advancedGrid').getActiveCell();
            active.setAttribute('data-active-probe', '1');
            return {
                count: headers.length,
                roles: cells.map((cell) => cell.getAttribute('role')),
                ariaSorts: cells.map((cell) => cell.getAttribute('aria-sort')),
                activeText: active.textContent
            };
        });
        expect(plainInitial).toEqual({
            count: 4,
            roles: [
                'columnheader', 'columnheader', 'columnheader',
                'columnheader'
            ],
            ariaSorts: ['none', 'none', 'none', 'none'],
            activeText: 'North'
        });

        const plainUnits = page.locator('#grid-engine thead th').nth(2);
        await plainUnits.locator('tf-sort-header [part="trigger"]').click();
        const plainAsc = await page.evaluate(() => {
            const tf = window.__tf;
            const headers = Array.from(
                tf.dom().querySelectorAll('thead tf-sort-header'));
            const cells = headers.map((header) => header.closest('th'));
            const active = tf.extension('advancedGrid').getActiveCell();
            return {
                ariaSorts: cells.map((cell) => cell.getAttribute('aria-sort')),
                roles: cells.map((cell) => cell.getAttribute('role')),
                order: Array.from(tf.dom().tBodies[0].rows)
                    .map((row) => row.cells[2].textContent),
                sameActive: active.hasAttribute('data-active-probe'),
                activeRowRole: active.parentNode.getAttribute('role'),
                activeCellRole: active.getAttribute('role'),
                tabbable: tf.dom().querySelectorAll(
                    'tbody td[tabindex="0"]').length
            };
        });
        expect(plainAsc).toEqual({
            ariaSorts: ['none', 'none', 'ascending', 'none'],
            roles: [
                'columnheader', 'columnheader', 'columnheader',
                'columnheader'
            ],
            order: ['2', '3', '4', '5', '6', '7'],
            sameActive: true,
            activeRowRole: 'row',
            activeCellRole: 'gridcell',
            tabbable: 1
        });

        await plainUnits.locator('tf-sort-header [part="trigger"]').click();
        const plainDesc = await page.evaluate(() => {
            const tf = window.__tf;
            const headers = Array.from(
                tf.dom().querySelectorAll('thead tf-sort-header'));
            const cells = headers.map((header) => header.closest('th'));
            const active = tf.extension('advancedGrid').getActiveCell();
            return {
                ariaSorts: cells.map((cell) => cell.getAttribute('aria-sort')),
                order: Array.from(tf.dom().tBodies[0].rows)
                    .map((row) => row.cells[2].textContent),
                sameActive: active.hasAttribute('data-active-probe'),
                activeRowIndex: active.parentNode.rowIndex,
                tabbable: tf.dom().querySelectorAll(
                    'tbody td[tabindex="0"]').length
            };
        });
        expect(plainDesc).toEqual({
            ariaSorts: ['none', 'none', 'descending', 'none'],
            order: ['7', '6', '5', '4', '3', '2'],
            sameActive: true,
            activeRowIndex: 7,
            tabbable: 1
        });

        await page.locator('#grid-engine thead th').first()
            .locator('tf-sort-header [part="trigger"]').click();
        const plainRegion = await page.evaluate(() => {
            const tf = window.__tf;
            const headers = Array.from(
                tf.dom().querySelectorAll('thead tf-sort-header'));
            return headers.map((header) =>
                header.closest('th').getAttribute('aria-sort'));
        });
        expect(plainRegion).toEqual([
            'ascending', 'none', 'none', 'none'
        ]);

        await mountEngine(page, {
            gridLayout: true,
            sort: true,
            grid: { selection: true, default_selection: 'row' }
        });

        const gridInitial = await page.evaluate(() => {
            const tf = window.__tf;
            const grid = tf.feature('gridLayout');
            const head = grid.headTbl;
            const body = tf.dom();
            const headers = Array.from(
                head.querySelectorAll('tf-sort-header'));
            const headerCells = headers.map((header) => header.closest('th'));
            const active = tf.extension('advancedGrid').getActiveCell();
            active.setAttribute('data-active-probe', '1');
            const bodyRows = Array.from(body.tBodies[0].rows);
            return {
                gridLayout: tf.gridLayout,
                bodyRole: body.getAttribute('role'),
                bodyLabel: body.getAttribute('aria-label'),
                headRole: head.getAttribute('role'),
                headLabel: head.getAttribute('aria-label'),
                headRowRoles: Array.from(head.rows)
                    .map((row) => row.getAttribute('role')),
                filterRoles: [0, 1, 2, 3].map((idx) =>
                    tf.getFilterElement(idx).parentNode
                        .getAttribute('role')),
                sortCount: headers.length,
                headerRoles: headerCells.map(
                    (cell) => cell.getAttribute('role')),
                ariaSorts: headerCells.map(
                    (cell) => cell.getAttribute('aria-sort')),
                bodyRowRoles: bodyRows.map(
                    (row) => row.getAttribute('role')),
                bodyCellRoles: bodyRows.slice(0, 2).map((row) =>
                    Array.from(row.cells)
                        .map((cell) => cell.getAttribute('role'))),
                active: {
                    text: active.textContent,
                    rowIndex: active.parentNode.rowIndex,
                    role: active.getAttribute('role'),
                    tabindex: active.getAttribute('tabindex'),
                    probe: active.hasAttribute('data-active-probe')
                },
                tabbable: body.querySelectorAll(
                    'tbody td[tabindex="0"]').length
            };
        });
        expect(gridInitial).toEqual({
            gridLayout: true,
            bodyRole: 'grid',
            bodyLabel: 'Data grid',
            headRole: 'grid',
            headLabel: 'Data grid',
            headRowRoles: ['row', 'row'],
            filterRoles: ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
            sortCount: 4,
            headerRoles: [
                'columnheader', 'columnheader', 'columnheader',
                'columnheader'
            ],
            ariaSorts: ['none', 'none', 'none', 'none'],
            bodyRowRoles: ['row', 'row', 'row', 'row', 'row', 'row'],
            bodyCellRoles: [
                ['gridcell', 'gridcell', 'gridcell', 'gridcell'],
                ['gridcell', 'gridcell', 'gridcell', 'gridcell']
            ],
            active: {
                text: 'North',
                rowIndex: 0,
                role: 'gridcell',
                tabindex: '0',
                probe: true
            },
            tabbable: 1
        });

        await page.evaluate(() => {
            const tf = window.__tf;
            tf.setFilterValue(1, 'Gadget');
            tf.filter();
        });
        const gridFiltered = await page.evaluate(() => {
            const tf = window.__tf;
            const grid = tf.extension('advancedGrid');
            const active = grid.getActiveCell();
            const rows = Array.from(tf.dom().tBodies[0].rows);
            return {
                active: {
                    text: active.parentNode.cells[1].textContent,
                    rowIndex: active.parentNode.rowIndex,
                    hasProbe: active.hasAttribute('data-active-probe')
                },
                visibleProducts: rows
                    .filter((row) => row.style.display !== 'none')
                    .map((row) => row.cells[1].textContent),
                tabbable: tf.dom().querySelectorAll(
                    'tbody td[tabindex="0"]').length
            };
        });
        expect(gridFiltered).toEqual({
            active: {
                text: 'Gadget',
                rowIndex: 1,
                hasProbe: false
            },
            visibleProducts: ['Gadget', 'Gadget', 'Gadget'],
            tabbable: 1
        });
        await page.evaluate(() => {
            window.__tf.clearFilters();
            const tf = window.__tf;
            const active = tf.extension('advancedGrid').getActiveCell();
            active.setAttribute('data-active-probe', '1');
        });

        const gridUnits = page.locator('.grd_headTblCont th').nth(2);
        await gridUnits.locator('tf-sort-header [part="trigger"]').click();
        const gridAsc = await page.evaluate(() => {
            const tf = window.__tf;
            const head = tf.feature('gridLayout').headTbl;
            const headers = Array.from(
                head.querySelectorAll('tf-sort-header'));
            const active = tf.extension('advancedGrid').getActiveCell();
            return {
                ariaSorts: headers.map((header) =>
                    header.closest('th').getAttribute('aria-sort')),
                roles: headers.map((header) =>
                    header.closest('th').getAttribute('role')),
                order: Array.from(tf.dom().tBodies[0].rows)
                    .map((row) => row.cells[2].textContent),
                sameActive: active.hasAttribute('data-active-probe'),
                tabbable: tf.dom().querySelectorAll(
                    'tbody td[tabindex="0"]').length
            };
        });
        expect(gridAsc).toEqual({
            ariaSorts: ['none', 'none', 'ascending', 'none'],
            roles: [
                'columnheader', 'columnheader', 'columnheader',
                'columnheader'
            ],
            order: ['2', '3', '4', '5', '6', '7'],
            sameActive: true,
            tabbable: 1
        });

        await gridUnits.locator('tf-sort-header [part="trigger"]').click();
        const gridDesc = await page.evaluate(() => {
            const tf = window.__tf;
            const head = tf.feature('gridLayout').headTbl;
            const headers = Array.from(
                head.querySelectorAll('tf-sort-header'));
            const active = tf.extension('advancedGrid').getActiveCell();
            return {
                ariaSorts: headers.map((header) =>
                    header.closest('th').getAttribute('aria-sort')),
                order: Array.from(tf.dom().tBodies[0].rows)
                    .map((row) => row.cells[2].textContent),
                sameActive: active.hasAttribute('data-active-probe'),
                activeProduct: active.parentNode.cells[1].textContent,
                activeRowIndex: active.parentNode.rowIndex,
                tabbable: tf.dom().querySelectorAll(
                    'tbody td[tabindex="0"]').length
            };
        });
        expect(gridDesc).toEqual({
            ariaSorts: ['none', 'none', 'descending', 'none'],
            order: ['7', '6', '5', '4', '3', '2'],
            sameActive: true,
            activeProduct: 'Gadget',
            activeRowIndex: 4,
            tabbable: 1
        });
    });

test('legacy config routes to ezEditTable and preserves its option surface',
    async ({ page }) => {
        await mountLegacy(page);

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const et = window.__editTable;
            const cfg = et.cfg;
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            const cells = rows[0].cells;
            const calls = window.__editTableCalls;
            const initCalls = calls.slice();
            const options = {
                filename: ext._impl.filename,
                startRowUndefined: et.startRow === undefined,
                editorModel: cfg.editor_model,
                cellEditors: cfg.cell_editors.length,
                beforeRowWrapped:
                    cfg.on_before_selected_row !==
                    window.__legacyFns.beforeRow,
                afterRowWrapped:
                    cfg.on_after_selected_row !==
                    window.__legacyFns.afterRow,
                beforeCellOriginal:
                    cfg.on_before_selected_cell ===
                    window.__legacyFns.beforeCell,
                afterCellOriginal:
                    cfg.on_after_selected_cell ===
                    window.__legacyFns.afterCell,
                validateOriginal:
                    cfg.on_validate_row === window.__legacyFns.validate,
                actionWrapped:
                    cfg.actions.delete.on_after_submit !==
                    window.__legacyFns.deleteAction,
                actionCustom: cfg.actions.delete.custom
            };
            const state = {
                initialized: ext.initialized,
                legacyInstance: ext._ezEditTable === et,
                tableRole: table.getAttribute('role'),
                selection: ext.selection,
                editable: ext.editable,
                defaultSelection: ext.defaultSelection
            };

            window.__legacyActiveCell = cells[1];
            window.__legacyActiveRow = rows[1];
            window.__legacyActiveRowValues = ['South', 'Widget'];
            window.__legacySelectedRows = [rows[2]];
            window.__legacySelectedValues = [['West', 'Widget']];
            const delegated = {
                activeCell: ext.getActiveCell() === cells[1],
                activeRow: ext.getActiveRow() === rows[1],
                activeRowValues: ext.getActiveRowValues(),
                selectedRows: ext.getSelectedRows().length === 1 &&
                    ext.getSelectedRows()[0] === rows[2],
                selectedValues: ext.getSelectedValues()
            };

            const selectionStart = calls.length;
            ext.selectRow(1);
            ext.selectRow(rows[2]);
            ext.selectCell(cells[3]);
            ext.selectCell(2);
            ext.clearSelections();
            const selectionCalls = calls.slice(selectionStart);

            const editStart = calls.length;
            ext.editCell(cells[0]);
            ext.commitEdit();
            ext.cancelEdit();
            const editCalls = calls.length - editStart;

            const propertyOffStart = calls.length;
            ext.selection = false;
            ext.editable = false;
            const propertyOffCalls = calls.slice(propertyOffStart);
            const propertyOff = {
                selection: ext.selection,
                editable: ext.editable
            };
            const propertyOnStart = calls.length;
            ext.selection = true;
            ext.editable = true;
            const propertyOnCalls = calls.slice(propertyOnStart);
            const propertyOn = {
                selection: ext.selection,
                editable: ext.editable
            };

            const toggleOffStart = calls.length;
            ext.toggle();
            const toggleOff = calls.slice(toggleOffStart);
            const toggleOffState = {
                selection: ext.selection,
                editable: ext.editable
            };
            const toggleOnStart = calls.length;
            ext.toggle();
            const toggleOn = calls.slice(toggleOnStart);
            const toggleOnState = {
                selection: ext.selection,
                editable: ext.editable
            };
            const resetStart = calls.length;
            ext.reset();
            const resetCalls = calls.slice(resetStart);
            const resetState = {
                selection: ext.selection,
                editable: ext.editable
            };

            const evt = { type: 'keydown' };
            cfg.on_before_selected_row.call(et, et, rows[1], evt);
            cfg.on_after_selected_row.call(et, et, rows[1], evt);
            const callbacks = window.__legacyCallbackRecords.slice();

            const beforeRows = tf.nbFilterableRows;
            cfg.actions.delete.on_after_submit('payload', 'id');
            const action = {
                args: window.__legacyAction,
                rowsDelta: tf.nbFilterableRows - beforeRows,
                custom: cfg.actions.delete.custom
            };

            return {
                initCalls, options, state, delegated, selectionCalls,
                editCalls, propertyOffCalls, propertyOff, propertyOnCalls,
                propertyOn, toggleOn, toggleOff, toggleOffState, toggleOnState,
                resetCalls, resetState, callbacks, action
            };
        });

        expect(result.initCalls).toEqual(['Init']);
        expect(result.options).toEqual({
            filename: 'ezEditTable.js',
            startRowUndefined: true,
            editorModel: 'cell',
            cellEditors: 2,
            beforeRowWrapped: true,
            afterRowWrapped: true,
            beforeCellOriginal: true,
            afterCellOriginal: true,
            validateOriginal: true,
            actionWrapped: true,
            actionCustom: 'kept'
        });
        expect(result.state).toEqual({
            initialized: true,
            legacyInstance: true,
            tableRole: null,
            selection: true,
            editable: true,
            defaultSelection: 'row'
        });
        expect(result.delegated).toEqual({
            activeCell: true,
            activeRow: true,
            activeRowValues: ['South', 'Widget'],
            selectedRows: true,
            selectedValues: [['West', 'Widget']]
        });
        expect(result.selectionCalls).toEqual([
            ['SelectRowByIndex', 1],
            ['SelectRowByIndex', 4],
            ['SelectCell', 3],
            ['SelectCell', 2],
            'Selection.ClearSelections'
        ]);
        expect(result.editCalls).toBe(0);
        expect(result.propertyOffCalls).toEqual([
            'Selection.Remove', 'Editable.Remove'
        ]);
        expect(result.propertyOff).toEqual({
            selection: false,
            editable: false
        });
        expect(result.propertyOnCalls).toEqual([
            'Selection.Set', 'Editable.Set'
        ]);
        expect(result.propertyOn).toEqual({
            selection: true,
            editable: true
        });
        expect(result.toggleOff).toEqual([
            'Editable.Remove', 'Selection.Remove'
        ]);
        expect(result.toggleOffState).toEqual({
            selection: false,
            editable: false
        });
        expect(result.toggleOn).toEqual([
            'Editable.Set', 'Selection.Set'
        ]);
        expect(result.toggleOnState).toEqual({
            selection: true,
            editable: true
        });
        expect(result.resetCalls).toEqual([
            'Selection.Set', 'Editable.Set'
        ]);
        expect(result.resetState).toEqual({
            selection: true,
            editable: true
        });
        expect(result.callbacks).toEqual([
            {
                name: 'beforeRow',
                receiver: true,
                tag: 'TR',
                event: 'keydown'
            },
            {
                name: 'afterRow',
                receiver: true,
                tag: 'TR',
                event: 'keydown'
            }
        ]);
        expect(result.action).toEqual({
            args: ['payload', 'id'],
            rowsDelta: -1,
            custom: 'kept'
        });
    });

test('ezEditTable dependency config routes to legacy and retains options',
    async ({ page }) => {
        await mountLegacy(page, {
            filename: 'custom-et.js',
            vendor_path: '/vendor/',
            stylesheet: '/vendor/et.css',
            stylesheet_name: 'CustomEtCss',
            startRow: 1
        });

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const et = window.__editTable;
            return {
                legacyInstance: ext._ezEditTable === et,
                tableRole: tf.dom().getAttribute('role'),
                startRow: et.startRow,
                filename: et.cfg.filename,
                vendorPath: et.cfg.vendor_path,
                stylesheet: et.cfg.stylesheet,
                stylesheetName: et.cfg.stylesheet_name,
                selection: ext.selection,
                editable: ext.editable,
                defaultSelection: ext.defaultSelection,
                stylesheetLinks: Array.from(
                    document.querySelectorAll('link[rel="stylesheet"]'))
                    .filter((link) => link.getAttribute('href') ===
                        '/vendor/et.css').length
            };
        });

        expect(result).toEqual({
            legacyInstance: true,
            tableRole: null,
            startRow: 1,
            filename: 'custom-et.js',
            vendorPath: '/vendor/',
            stylesheet: '/vendor/et.css',
            stylesheetName: 'CustomEtCss',
            selection: true,
            editable: true,
            defaultSelection: 'row',
            stylesheetLinks: 0
        });
    });

test('legacy reset clears toggled selection and editing when configured off',
    async ({ page }) => {
        await mountLegacy(page, { selection: false, editable: false });

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const et = window.__editTable;
            const calls = window.__editTableCalls;
            const read = () => ({
                selection: ext.selection,
                editable: ext.editable
            });
            const initial = read();
            const toggleStart = calls.length;
            ext.toggle();
            const toggleCalls = calls.slice(toggleStart);
            const toggled = read();
            const resetStart = calls.length;
            ext.reset();
            const resetCalls = calls.slice(resetStart);
            const reset = read();
            return {
                legacyInstance: ext._ezEditTable === et,
                initial, toggleCalls, toggled, resetCalls, reset
            };
        });

        expect(result).toEqual({
            legacyInstance: true,
            initial: { selection: false, editable: false },
            toggleCalls: ['Editable.Set', 'Selection.Set'],
            toggled: { selection: true, editable: true },
            resetCalls: ['Selection.Remove', 'Editable.Remove'],
            reset: { selection: false, editable: false }
        });
    });

test('startRow: 0 selects legacy mode and reaches ezEditTable',
    async ({ page }) => {
        await mountLegacy(page, { startRow: 0, actions: undefined });

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const et = window.__editTable;
            return {
                legacyInstance: ext._ezEditTable === et,
                startRow: et.startRow,
                tableRole: tf.dom().getAttribute('role')
            };
        });

        expect(result).toEqual({
            legacyInstance: true,
            startRow: 0,
            tableRole: null
        });
    });

test('every ezEditTable dependency option selects legacy mode',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await page.evaluate(async () => {
            const { default: AdvancedGrid } = await import(
                '/src/extensions/advancedGrid/advancedGrid.js');
            const { default: Adapter } = await import(
                '/src/extensions/advancedGrid/adapterEzEditTable.js');
            const makeTf = () => ({
                advancedGrid: false,
                config: () => ({}),
                emitter: { on: () => {} }
            });
            const cases = {
                filename: { filename: 'ezEditTable.js' },
                vendor_path: { vendor_path: '/vendor/' },
                load_stylesheet: { load_stylesheet: true },
                stylesheet: { stylesheet: '/vendor/et.css' },
                stylesheet_name: { stylesheet_name: 'EtCss' },
                startRow: { startRow: 1 },
                startRowZero: { startRow: 0 },
                actions: { actions: { delete: {} } },
                native: { selection: true }
            };
            const out = {};
            Object.keys(cases).forEach((name) => {
                out[name] = new AdvancedGrid(makeTf(), cases[name])
                    ._impl instanceof Adapter;
            });
            return out;
        });

        expect(result).toEqual({
            filename: true,
            vendor_path: true,
            load_stylesheet: true,
            stylesheet: true,
            stylesheet_name: true,
            startRow: true,
            startRowZero: true,
            actions: true,
            native: false
        });
    });

test('destroy restores grid semantics, toolbar caption and listeners',
    async ({ page }) => {
        await mountEngine(page, {
            paging: true,
            sort: true,
            grid: {
                selection: true,
                default_selection: 'both',
                editable: true
            },
            record: true
        });
        await page.locator('#grid-engine tbody td').first().click();
        await page.keyboard.press('Enter');
        await page.locator('#grid-engine input.ezInputEditor')
            .fill('Northeast');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await page.locator('#grid-engine input.ezInputEditor')
            .fill('Temporary');

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const wrapper = table.previousElementSibling;
            const events = [
                'after-filtering',
                'after-clearing-filters',
                'column-sorted',
                'rows-changed',
                'after-page-change',
                'after-page-length-change',
                'after-reset-page'
            ];
            const countEvents = () => events.map(
                (name) => (tf.emitter.events[name] || []).length);
            const before = {
                events: countEvents(),
                role: table.getAttribute('role'),
                label: table.getAttribute('aria-label'),
                selected: table.querySelectorAll(
                    'tbody [aria-selected="true"]').length,
                active: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell').length,
                modified: table.querySelectorAll('.ezModifiedCell').length,
                editor: Boolean(table.querySelector('input.ezInputEditor')),
                caption: Boolean(table.caption),
                wrapperConnected: Boolean(wrapper && wrapper.isConnected),
                toolbarInWrapper: Boolean(wrapper &&
                    wrapper.querySelector('.inf'))
            };

            ext.destroy();
            const cell = table.tBodies[0].rows[0].cells[0];
            const after = {
                events: countEvents(),
                initialized: ext.initialized,
                role: table.getAttribute('role'),
                label: table.getAttribute('aria-label'),
                tabindex: table.querySelectorAll('tbody td[tabindex]').length,
                selected: table.querySelectorAll(
                    'tbody [aria-selected]').length,
                classes: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell, .ezSelectedRow,' +
                    ' .ezETSelectedCell, .ezModifiedCell').length,
                editor: Boolean(table.querySelector('input.ezInputEditor')),
                cellText: cell.textContent,
                wrapperConnected: Boolean(wrapper && wrapper.isConnected),
                wrapperHasToolbar: Boolean(wrapper &&
                    wrapper.querySelector('.inf')),
                captionInTable: Boolean(table.caption &&
                    table.caption.parentNode === table),
                captionFirst: table.firstElementChild === table.caption,
                toolbarInCaption: Boolean(table.caption &&
                    table.caption.querySelector('.inf')),
                activeCell: ext.getActiveCell(),
                selectedValues: ext.getSelectedValues()
            };
            cell.click();
            const afterClick = {
                selected: table.querySelectorAll(
                    'tbody [aria-selected]').length,
                classes: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell, .ezSelectedRow,' +
                    ' .ezETSelectedCell').length
            };
            return { before, after, afterClick };
        });

        expect(result.before).toMatchObject({
            role: 'grid',
            label: 'Data grid',
            selected: 2,
            active: 2,
            modified: 1,
            editor: true,
            caption: false,
            wrapperConnected: true,
            toolbarInWrapper: true
        });
        expect(result.before.events.every((n) => n > 0)).toBe(true);
        expect(result.after).toEqual({
            events: result.before.events.map((n) => n - 1),
            initialized: false,
            role: null,
            label: null,
            tabindex: 0,
            selected: 0,
            classes: 0,
            editor: false,
            cellText: 'Northeast',
            wrapperConnected: false,
            wrapperHasToolbar: false,
            captionInTable: true,
            captionFirst: true,
            toolbarInCaption: true,
            activeCell: null,
            selectedValues: []
        });
        expect(result.afterClick).toEqual({ selected: 0, classes: 0 });
    });

test('tf.destroy tears down the native grid and restores the table',
    async ({ page }) => {
        await mountEngine(page, {
            paging: true,
            sort: true,
            grid: { selection: true, default_selection: 'row' }
        });

        const result = await page.evaluate(() => {
            const tf = window.__tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const wrapper = table.previousElementSibling;
            const events = [
                'after-filtering',
                'after-clearing-filters',
                'column-sorted',
                'rows-changed',
                'after-page-change',
                'after-page-length-change',
                'after-reset-page'
            ];
            const countEvents = () => events.map(
                (name) => (tf.emitter.events[name] || []).length);
            const eventsBefore = countEvents();
            tf.destroy();
            return {
                eventsBefore,
                eventsAfter: countEvents(),
                extension: ext.initialized,
                initialized: tf.initialized,
                role: table.getAttribute('role'),
                label: table.getAttribute('aria-label'),
                tabindex: table.querySelectorAll('[tabindex]').length,
                selected: table.querySelectorAll('[aria-selected]').length,
                classes: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell, .ezSelectedRow,' +
                    ' .ezETSelectedCell, .ezModifiedCell').length,
                wrapperConnected: Boolean(wrapper && wrapper.isConnected),
                caption: Boolean(table.caption),
                toolbarInCaption: Boolean(table.caption &&
                    table.caption.querySelector('.inf')),
                tableInDocument: table.isConnected
            };
        });

        expect(result.eventsBefore.every((n) => n > 0)).toBe(true);
        expect(result.eventsAfter).toEqual(
            result.eventsBefore.map(() => 0));
        expect(result).toMatchObject({
            extension: false,
            initialized: false,
            role: null,
            label: null,
            tabindex: 0,
            selected: 0,
            classes: 0,
            wrapperConnected: false,
            caption: false,
            toolbarInCaption: false,
            tableInDocument: true
        });
    });

test('demo index lists advanced grid under the CE bridge entry',
    async ({ page }) => {
        await page.goto('/demos/index.html');
        const links = page.locator('ul li a');
        const labels = await links.allTextContents();
        const position = labels.indexOf('table-filter (CE bridge)');
        expect(position).toBeGreaterThan(-1);
        expect(labels[position + 1]).toBe(
            'table-filter - Advanced Grid (native APG role="grid")');
        expect(await links.nth(position + 1).getAttribute('href')).toBe(
            'tf-advanced-grid.html');
    });

test('native grid and demo page pass Axe scan', async ({ page }, testInfo) => {
    await page.goto(`/${DEMO_PAGE}`);
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        const ext = el && el.tf && el.tf.extension('advancedGrid');
        return Boolean(el && el.tf && el.tf.isInitialized() &&
            ext && ext.initialized);
    }, null, { timeout: 15000 });
    await page.locator('#sales-demo tbody td').first().click();
    await page.keyboard.press('ArrowRight');

    const violations = await scanAccessibility(
        page, testInfo, 'advanced-grid demo',
        { include: 'table-filter' }
    );

    expect(violations).toEqual([]);
});

test('advancedGrid demo renders with zero consumer CSS and interactions',
    async ({ page }) => {
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));

        await page.goto(`/${DEMO_PAGE}`);
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const ext = el && el.tf && el.tf.extension('advancedGrid');
            return Boolean(el && el.tf && el.tf.isInitialized() &&
                ext && ext.initialized);
        }, null, { timeout: 15000 });

        const initial = await page.evaluate(() => {
            const el = document.querySelector('table-filter');
            const tf = el.tf;
            const ext = tf.extension('advancedGrid');
            const table = el.querySelector('#sales-demo');
            const stylesheet = Array.from(document.querySelectorAll(
                'link[rel="stylesheet"]'))
                .map((link) => link.getAttribute('href'))
                .filter((href) => href && href.includes('tablefilter.css'));
            const inlineSelectors = Array.from(document.styleSheets)
                .filter((sheet) => sheet.ownerNode.tagName === 'STYLE')
                .flatMap((sheet) => Array.from(sheet.cssRules)
                    .filter((rule) => rule.selectorText)
                    .map((rule) => rule.selectorText));
            return {
                initialized: tf.isInitialized(),
                hasShadow: Boolean(el.shadowRoot),
                gridInHost: el.contains(table),
                role: table.getAttribute('role'),
                label: table.getAttribute('aria-label'),
                activeText: ext.getActiveCell().textContent,
                activeRowIndex: ext.getActiveCell().parentNode.rowIndex,
                tabbable: table.querySelectorAll(
                    'tbody td[tabindex="0"]').length,
                selection: ext.selection,
                editable: ext.editable,
                defaultSelection: ext.defaultSelection,
                filterLabels: [0, 1, 2, 3, 4].map((idx) =>
                    tf.getFilterElement(idx).getAttribute('aria-label')),
                sortHeaders: table.querySelectorAll(
                    'thead tf-sort-header').length,
                ariaSorts: Array.from(table.querySelectorAll('thead th'))
                    .map((th) => th.getAttribute('aria-sort')),
                helpHost: Boolean(el.querySelector('tf-help')),
                toolbarSibling: Boolean(table.previousElementSibling &&
                    table.previousElementSibling.querySelector('.inf')),
                toolbarInTable: Boolean(table.querySelector('.inf')),
                stylesheet,
                inlineSelectors
            };
        });

        expect(initial).toEqual({
            initialized: true,
            hasShadow: false,
            gridInHost: true,
            role: 'grid',
            label: 'Data grid',
            activeText: 'North',
            activeRowIndex: 2,
            tabbable: 1,
            selection: true,
            editable: false,
            defaultSelection: 'both',
            filterLabels: [
                'Filter by Region', 'Filter by Product',
                'Filter by Units', 'Filter by Revenue',
                'Filter by Year'
            ],
            sortHeaders: 5,
            ariaSorts: ['none', 'none', 'none', 'none', 'none'],
            helpHost: true,
            toolbarSibling: true,
            toolbarInTable: false,
            stylesheet: ['../dist/tablefilter/style/tablefilter.css'],
            inlineSelectors: [
                'body', 'pre', '.panel', '.panel label.flt', '.grid-container'
            ]
        });

        const gridLayout = await page.evaluate(() => {
            const table = document.querySelector('#sales-demo');
            const container = table.parentElement;
            const toolbar = container.querySelector('.inf');
            const tableWidth = table.getBoundingClientRect().width;
            const containerWidth = container.getBoundingClientRect().width;
            const toolbarWidth = toolbar.getBoundingClientRect().width;
            return {
                containerClass: container.className,
                containerDisplay: getComputedStyle(container).display,
                toolbarInContainer: container.contains(toolbar),
                widthsMatch: Math.abs(tableWidth - containerWidth) < 1 &&
                    Math.abs(tableWidth - toolbarWidth) < 1
            };
        });
        expect(gridLayout).toEqual({
            containerClass: 'grid-container',
            containerDisplay: 'inline-block',
            toolbarInContainer: true,
            widthsMatch: true
        });

        const panelControls = await page.evaluate(() => Array.from(
            document.querySelectorAll('.panel > button, .panel > label'))
            .map((control) => {
                const input = control.querySelector('input');
                return {
                    id: control.id || (input ? input.id : ''),
                    display: getComputedStyle(control).display
                };
            }));
        expect(panelControls).toEqual([
            { id: 'getActiveRow', display: 'block' },
            { id: 'getSelectedRows', display: 'block' },
            { id: 'clearSelection', display: 'block' },
            { id: 'editActiveCell', display: 'block' },
            { id: 'commitEdit', display: 'block' },
            { id: 'cancelEdit', display: 'block' },
            { id: 'toggleSelection', display: 'flex' },
            { id: 'toggleEditing', display: 'flex' },
            { id: 'toggleMultipleSelection', display: 'flex' }
        ]);

        await page.locator('#toggleEditing').click();
        await page.locator('#sales-demo tbody td').first().focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        const editor = page.locator('#sales-demo input.ezInputEditor');
        await editor.waitFor();
        expect(await editor.getAttribute('title')).toBe('Edit Product');
        await editor.fill('Gizmo');
        await page.keyboard.press('Enter');

        const edited = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const cell = tf.extension('advancedGrid').getActiveCell();
            const row = cell.parentNode;
            return {
                text: cell.textContent,
                rowText: row.cells[1].textContent,
                selectedRow: row.getAttribute('aria-selected'),
                selectedCell: cell.getAttribute('aria-selected'),
                focused: document.activeElement === cell,
                editor: Boolean(cell.querySelector('input'))
            };
        });
        expect(edited).toEqual({
            text: 'Gizmo',
            rowText: 'Gizmo',
            selectedRow: 'true',
            selectedCell: 'true',
            focused: true,
            editor: false
        });

        const filtered = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            tf.setFilterValue(0, 'South');
            tf.filter();
            const ext = tf.extension('advancedGrid');
            const rows = Array.from(tf.dom().tBodies[0].rows);
            return {
                visible: rows.filter((row) =>
                    row.style.display !== 'none')
                    .map((row) => row.cells[0].textContent),
                active: ext.getActiveCell().textContent,
                selected: ext.getSelectedValues(),
                page: tf.feature('paging').currentPageNb
            };
        });
        expect(filtered).toEqual({
            visible: ['South', 'South'],
            active: 'Widget',
            selected: [],
            page: 1
        });

        const restored = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            tf.clearFilters();
            const rows = Array.from(tf.dom().tBodies[0].rows);
            return {
                visible: rows.filter((row) =>
                    row.style.display !== 'none').length,
                edited: rows[0].cells[1].textContent
            };
        });
        expect(restored).toEqual({ visible: 3, edited: 'Gizmo' });

        await page.locator('#sales-demo tbody td').first().focus();
        await page.keyboard.press('PageDown');
        const paged = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const cell = tf.extension('advancedGrid').getActiveCell();
            return {
                page: tf.feature('paging').currentPageNb,
                text: cell.textContent,
                rowIndex: cell.parentNode.rowIndex,
                focused: document.activeElement === cell
            };
        });
        expect(paged).toEqual({
            page: 2,
            text: 'South',
            rowIndex: 5,
            focused: true
        });

        await page.keyboard.press('PageUp');
        const pagedBack = await page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const cell = tf.extension('advancedGrid').getActiveCell();
            return {
                page: tf.feature('paging').currentPageNb,
                text: cell.textContent,
                rowIndex: cell.parentNode.rowIndex,
                focused: document.activeElement === cell
            };
        });
        expect(pagedBack).toEqual({
            page: 1,
            text: 'North',
            rowIndex: 2,
            focused: true
        });
        expect(errors).toEqual([]);
    });

test('advancedGrid demo paging does not select first row on new page',
    async ({ page }) => {
        await page.goto(`/${DEMO_PAGE}`);
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const ext = el && el.tf && el.tf.extension('advancedGrid');
            return Boolean(el && el.tf && el.tf.isInitialized() &&
                ext && ext.initialized);
        }, null, { timeout: 15000 });

        const read = () => page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            const rows = Array.from(table.tBodies[0].rows);
            const active = ext.getActiveCell();
            const visible = (el) => el.style.display !== 'none';
            return {
                page: tf.feature('paging').currentPageNb,
                selectedRows: ext.getSelectedRows().map(
                    (row) => rows.indexOf(row)),
                selectedValues: ext.getSelectedValues(),
                active: active ? [
                    rows.indexOf(active.parentNode), active.cellIndex
                ] : null,
                visibleActiveRows: Array.from(
                    table.querySelectorAll('.ezActiveRow'))
                    .filter(visible)
                    .map((row) => rows.indexOf(row)),
                visibleSelectedRows: Array.from(
                    table.querySelectorAll('.ezSelectedRow'))
                    .filter(visible)
                    .map((row) => rows.indexOf(row)),
                firstCellSelected: rows[3].cells[0]
                    .getAttribute('aria-selected'),
                firstCellClasses: rows[3].cells[0].className,
                firstRowClasses: rows[3].className,
                tabStop: Array.from(table.querySelectorAll(
                    'tbody td[tabindex="0"]')).map((cell) => [
                    rows.indexOf(cell.parentNode), cell.cellIndex
                ])
            };
        });
        const row0 = page.locator('#sales-demo tbody tr').nth(0)
            .locator('td').first();
        const next = page.locator('tf-pager').getByRole('button',
            { name: /next/i });
        const prev = page.locator('tf-pager').getByRole('button',
            { name: /previous/i });

        await row0.click();
        expect(await read()).toMatchObject({
            page: 1,
            selectedRows: [0],
            active: [0, 0],
            visibleActiveRows: [0],
            visibleSelectedRows: [0]
        });

        await next.click();
        expect(await read()).toEqual({
            page: 2,
            selectedRows: [0],
            selectedValues: [['North', 'Widget', '2', '125.50', '2022']],
            active: [0, 0],
            visibleActiveRows: [],
            visibleSelectedRows: [],
            firstCellSelected: 'false',
            firstCellClasses: '',
            firstRowClasses: '',
            tabStop: [[3, 0]]
        });

        await prev.click();
        expect(await read()).toMatchObject({
            page: 1,
            selectedRows: [0],
            active: [0, 0],
            visibleActiveRows: [0],
            visibleSelectedRows: [0],
            tabStop: [[0, 0]]
        });
    });

test('advancedGrid demo multiple selection toggle enables Ctrl and Shift',
    async ({ page }) => {
        await page.goto(`/${DEMO_PAGE}`);
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const ext = el && el.tf && el.tf.extension('advancedGrid');
            return Boolean(el && el.tf && el.tf.isInitialized() &&
                ext && ext.initialized);
        }, null, { timeout: 15000 });

        const read = () => page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            return {
                model: ext.selectionModel,
                multiselectable: table.getAttribute('aria-multiselectable'),
                selectedCount: ext.getSelectedRows().length,
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length
            };
        });
        const row = (index) => page.locator('#sales-demo tbody tr')
            .nth(index).locator('td').first();

        expect(await read()).toEqual({
            model: 'single',
            multiselectable: null,
            selectedCount: 0,
            trueRows: 0
        });
        await expect(page.locator('#toggleSelection')).toBeChecked();
        await expect(page.locator('#toggleEditing')).not.toBeChecked();
        await expect(page.locator('#toggleMultipleSelection'))
            .not.toBeChecked();

        await page.locator('#toggleEditing').click();
        await page.locator('#toggleMultipleSelection').click();
        await page.reload();
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const ext = el && el.tf && el.tf.extension('advancedGrid');
            return Boolean(el && el.tf && el.tf.isInitialized() &&
                ext && ext.initialized);
        }, null, { timeout: 15000 });
        await expect(page.locator('#toggleSelection')).toBeChecked();
        await expect(page.locator('#toggleEditing')).not.toBeChecked();
        await expect(page.locator('#toggleMultipleSelection'))
            .not.toBeChecked();

        await page.locator('#toggleMultipleSelection').click();
        expect(await read()).toMatchObject({
            model: 'multiple',
            multiselectable: 'true'
        });
        await expect(page.locator('#toggleMultipleSelection')).toBeChecked();

        await row(0).click();
        await row(2).click({ modifiers: ['Control'] });
        expect(await read()).toEqual({
            model: 'multiple',
            multiselectable: 'true',
            selectedCount: 2,
            trueRows: 2
        });

        await row(0).click();
        await row(2).click({ modifiers: ['Shift'] });
        expect(await read()).toEqual({
            model: 'multiple',
            multiselectable: 'true',
            selectedCount: 3,
            trueRows: 3
        });

        await page.locator('#toggleMultipleSelection').click();
        expect(await read()).toEqual({
            model: 'single',
            multiselectable: null,
            selectedCount: 1,
            trueRows: 1
        });
        await expect(page.locator('#toggleMultipleSelection'))
            .not.toBeChecked();
    });

test('advancedGrid demo multiple selection works with editing off',
    async ({ page }) => {
        await page.goto(`/${DEMO_PAGE}`);
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const ext = el && el.tf && el.tf.extension('advancedGrid');
            return Boolean(el && el.tf && el.tf.isInitialized() &&
                ext && ext.initialized);
        }, null, { timeout: 15000 });

        const read = () => page.evaluate(() => {
            const tf = document.querySelector('table-filter').tf;
            const ext = tf.extension('advancedGrid');
            const table = tf.dom();
            return {
                selection: ext.selection,
                editable: ext.editable,
                model: ext.selectionModel,
                multiselectable: table.getAttribute('aria-multiselectable'),
                selectedCount: ext.getSelectedRows().length,
                trueRows: table.querySelectorAll(
                    'tbody tr[aria-selected="true"]').length,
                activeClasses: table.querySelectorAll(
                    '.ezActiveRow, .ezActiveCell').length,
                editor: Boolean(table.querySelector(
                    'input.ezInputEditor, select.ezInputEditor'))
            };
        });
        const row = (index) => page.locator('#sales-demo tbody tr')
            .nth(index).locator('td').first();

        await expect(page.locator('#toggleSelection')).toBeChecked();
        await expect(page.locator('#toggleEditing')).not.toBeChecked();
        await expect(page.locator('#toggleMultipleSelection'))
            .not.toBeChecked();

        await page.locator('#toggleMultipleSelection').click();
        expect(await read()).toEqual({
            selection: true,
            editable: false,
            model: 'multiple',
            multiselectable: 'true',
            selectedCount: 0,
            trueRows: 0,
            activeClasses: 2,
            editor: false
        });
        await expect(page.locator('#toggleSelection')).toBeChecked();
        await expect(page.locator('#toggleEditing')).not.toBeChecked();
        await expect(page.locator('#toggleMultipleSelection')).toBeChecked();

        await row(0).click();
        await row(2).click({ modifiers: ['Control'] });
        await page.keyboard.press('Enter');
        expect(await read()).toEqual({
            selection: true,
            editable: false,
            model: 'multiple',
            multiselectable: 'true',
            selectedCount: 2,
            trueRows: 2,
            activeClasses: 2,
            editor: false
        });

        await page.locator('#toggleSelection').click();
        expect(await read()).toEqual({
            selection: false,
            editable: false,
            model: 'multiple',
            multiselectable: null,
            selectedCount: 0,
            trueRows: 0,
            activeClasses: 0,
            editor: false
        });
        await expect(page.locator('#toggleSelection')).not.toBeChecked();

        await row(1).click();
        expect(await read()).toEqual({
            selection: false,
            editable: false,
            model: 'multiple',
            multiselectable: null,
            selectedCount: 0,
            trueRows: 0,
            activeClasses: 0,
            editor: false
        });

        await page.locator('#toggleSelection').click();
        expect(await read()).toEqual({
            selection: true,
            editable: false,
            model: 'multiple',
            multiselectable: 'true',
            selectedCount: 0,
            trueRows: 0,
            activeClasses: 2,
            editor: false
        });
        await row(0).click();
        await row(2).click({ modifiers: ['Control'] });
        await page.locator('#toggleEditing').click();
        expect(await read()).toEqual({
            selection: true,
            editable: true,
            model: 'multiple',
            multiselectable: 'true',
            selectedCount: 2,
            trueRows: 2,
            activeClasses: 2,
            editor: false
        });
        await expect(page.locator('#toggleSelection')).toBeChecked();
        await expect(page.locator('#toggleEditing')).toBeChecked();
        await expect(page.locator('#toggleMultipleSelection')).toBeChecked();
    });

test('advancedGrid demo year column uses a select filter and ' +
    'drop-down editor', async ({ page }) => {
    await page.goto(`/${DEMO_PAGE}`);
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        const ext = el && el.tf && el.tf.extension('advancedGrid');
        return Boolean(el && el.tf && el.tf.isInitialized() &&
            ext && ext.initialized);
    }, null, { timeout: 15000 });

    const filter = await page.evaluate(() => {
        const tf = document.querySelector('table-filter').tf;
        const filter = tf.getFilterElement(4);
        return {
            tag: filter.nodeName,
            label: filter.getAttribute('aria-label'),
            options: Array.from(filter.options)
                .filter((option) => option.value !== '')
                .map((option) => option.value)
        };
    });
    expect(filter).toEqual({
        tag: 'SELECT',
        label: 'Filter by Year',
        options: ['2022', '2023', '2024']
    });

    const readEditor = () => page.evaluate(() => {
        const tf = document.querySelector('table-filter').tf;
        const ext = tf.extension('advancedGrid');
        const cell = ext.getActiveCell();
        const editor = cell && cell.querySelector('select.ezSelectEditor');
        return {
            activeRow: cell && cell.parentNode.rowIndex,
            activeColumn: cell && cell.cellIndex,
            editing: Boolean(ext._impl.editing),
            editor: editor && {
                tag: editor.nodeName,
                title: editor.getAttribute('title'),
                label: editor.getAttribute('aria-label'),
                value: editor.value,
                options: Array.from(editor.options)
                    .map((option) => option.value),
                focused: document.activeElement === editor
            }
        };
    });

    await page.locator('#toggleEditing').click();
    await page.locator('#sales-demo tbody tr').first()
        .locator('td').nth(4).click();
    await page.keyboard.press('Enter');
    expect(await readEditor()).toEqual({
        activeRow: 2,
        activeColumn: 4,
        editing: true,
        editor: {
            tag: 'SELECT',
            title: 'Edit Year',
            label: 'Edit Year',
            value: '2022',
            options: ['2022', '2023', '2024'],
            focused: true
        }
    });

    await page.keyboard.press('ArrowDown');
    expect(await readEditor()).toMatchObject({
        activeRow: 2,
        activeColumn: 4,
        editing: true,
        editor: { value: '2023', focused: true }
    });

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    const committed = await page.evaluate(() => {
        const tf = document.querySelector('table-filter').tf;
        const ext = tf.extension('advancedGrid');
        const row = tf.dom().tBodies[0].rows[0];
        const cell = row.cells[4];
        const active = ext.getActiveCell();
        return {
            text: cell.textContent,
            modified: cell.classList.contains('ezModifiedCell'),
            editor: Boolean(cell.querySelector('select')),
            activeRow: active.parentNode.rowIndex,
            activeColumn: active.cellIndex,
            focused: document.activeElement === active
        };
    });
    expect(committed).toEqual({
        text: '2024',
        modified: true,
        editor: false,
        activeRow: 3,
        activeColumn: 0,
        focused: true
    });

    await page.locator('#sales-demo tbody tr').nth(1)
        .locator('td').nth(4).click();
    await page.keyboard.press('Space');
    expect(await readEditor()).toMatchObject({
        activeRow: 3,
        activeColumn: 4,
        editing: true,
        editor: { value: '2023', focused: true }
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    const cancelled = await page.evaluate(() => {
        const tf = document.querySelector('table-filter').tf;
        const ext = tf.extension('advancedGrid');
        const cell = ext.getActiveCell();
        return {
            text: cell.textContent,
            editing: Boolean(ext._impl.editing),
            editor: Boolean(cell.querySelector('select')),
            focused: document.activeElement === cell
        };
    });
    expect(cancelled).toEqual({
        text: '2023',
        editing: false,
        editor: false,
        focused: true
    });
});
