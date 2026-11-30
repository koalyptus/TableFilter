// Component gate (#985): runtime re-init (scoped to empty-table only).
// The element observes host attributes and an empty backing table so
// configuration changes, a `for` target appearing, and rows arriving
// in an empty table re-init the engine. Once initialised, table row
// mutations are not observed; presentation attributes must not rebuild.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';

const VALID_TABLE =
    '<table>' +
    '<thead><tr><th>City</th></tr></thead>' +
    '<tbody>' +
    '<tr><td>Sydney</td></tr>' +
    '<tr><td>Adelaide</td></tr>' +
    '</tbody></table>';

// Mounts a <table-filter> wrapping VALID_TABLE, then exposes the element
// on window so a follow-up evaluate can mutate it while it stays mounted.
async function mount(page, elementAttrs) {
    return page.evaluate(
        async ({ elementAttrs, component, table }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = '<table-filter' + elementAttrs + '>' +
                table + '</table-filter>';
            document.body.appendChild(host);
            const el = host.querySelector('table-filter');
            window.__tfEl = el;
            return {
                hasTf: Boolean(el.tf),
                initialized: Boolean(el.tf && el.tf.isInitialized()),
                filters: el.tf ? el.tf.getFiltersId().length : null
            };
        },
        { elementAttrs, component: COMPONENT, table: VALID_TABLE }
    );
}

test('empty table that gains rows initialises automatically', async ({
    page
}) => {
    await page.goto(FIXTURE);
    const before = await page.evaluate(async ({ component }) => {
        await import(component);
        const el = document.createElement('table-filter');
        el.innerHTML = '<table></table>';
        document.body.appendChild(el);
        window.__tfEl = el;
        return { hasTf: Boolean(el.tf), tableId: el.table.id };
    }, { component: COMPONENT });
    expect(before.hasTf).toBe(false);

    const after = await page.evaluate(async () => {
        const el = window.__tfEl;
        el.table.innerHTML = '<tbody><tr><th>City</th></tr>' +
            '<tr><td>Sydney</td></tr><tr><td>Adelaide</td></tr></tbody>';
        await new Promise((resolve) => setTimeout(resolve));
        return {
            hasTf: Boolean(el.tf),
            initialized: Boolean(el.tf && el.tf.isInitialized()),
            filters: el.tf ? el.tf.getFiltersId().length : null
        };
    });
    expect(after.hasTf).toBe(true);
    expect(after.initialized).toBe(true);
    expect(after.filters).toBe(1);
});

test('a table appended after connect is resolved automatically', async ({
    page
}) => {
    await page.goto(FIXTURE);
    const before = await page.evaluate(async ({ component }) => {
        await import(component);
        const el = document.createElement('table-filter');
        document.body.appendChild(el);
        window.__tfEl = el;
        return { hasTf: Boolean(el.tf), table: el.table };
    }, { component: COMPONENT });
    expect(before.hasTf).toBe(false);
    expect(before.table).toBeNull();

    const after = await page.evaluate(async () => {
        const el = window.__tfEl;
        const table = document.createElement('table');
        table.innerHTML = '<thead><tr><th>City</th></tr></thead>' +
            '<tbody><tr><td>Sydney</td></tr></tbody>';
        el.appendChild(table);
        await new Promise((resolve) => setTimeout(resolve));
        return {
            hasTf: Boolean(el.tf),
            initialized: Boolean(el.tf && el.tf.isInitialized()),
            tag: el.table ? el.table.tagName : null
        };
    });
    expect(after.hasTf).toBe(true);
    expect(after.initialized).toBe(true);
    expect(after.tag).toBe('TABLE');
});

test('runtime attribute change re-inits with the new config', async ({
    page
}) => {
    await page.goto(FIXTURE);
    const mounted = await mount(page, ' watermark="Before"');
    expect(mounted.initialized).toBe(true);

    const result = await page.evaluate(async () => {
        const el = window.__tfEl;
        const first = el.tf;
        el.setAttribute('watermark', 'After');
        await new Promise((resolve) => setTimeout(resolve));
        return {
            rebuilt: el.tf !== first,
            watermark: el.tf ? el.tf.watermark : null,
            sameTable: el.tf ? el.tf.tbl === el.table : false
        };
    });
    // A fresh engine on the same table carries the new config.
    expect(result.rebuilt).toBe(true);
    expect(result.watermark).toBe('After');
    expect(result.sameTable).toBe(true);
});

test('runtime config JSON change re-inits with the new config', async ({
    page
}) => {
    await page.goto(FIXTURE);
    await mount(page, '');
    const result = await page.evaluate(async () => {
        const el = window.__tfEl;
        const first = el.tf;
        el.setAttribute('config', '{"watermark":"Blob"}');
        await new Promise((resolve) => setTimeout(resolve));
        return {
            rebuilt: el.tf !== first,
            watermark: el.tf ? el.tf.watermark : null
        };
    });
    expect(result.rebuilt).toBe(true);
    expect(result.watermark).toBe('Blob');
});

test('presentation attribute change does not rebuild the engine', async ({
    page
}) => {
    await page.goto(FIXTURE);
    await mount(page, '');
    const result = await page.evaluate(async () => {
        const el = window.__tfEl;
        const first = el.tf;
        el.setAttribute('class', 'card');
        el.setAttribute('data-x', '1');
        el.setAttribute('aria-label', 'grid');
        await new Promise((resolve) => setTimeout(resolve));
        return { sameInstance: el.tf === first };
    });
    expect(result.sameInstance).toBe(true);
});

test('pure row reorder does not rebuild the engine', async ({ page }) => {
    await page.goto(FIXTURE);
    await mount(page, '');
    const result = await page.evaluate(async () => {
        const el = window.__tfEl;
        const first = el.tf;
        const tbody = el.table.tBodies[0];
        // Move a data row without changing the row count (what sorting
        // does internally): must not re-init.
        const rows = Array.prototype.slice.call(tbody.rows);
        const last = rows[rows.length - 1];
        tbody.insertBefore(last, rows[0]);
        await new Promise((resolve) => setTimeout(resolve));
        return {
            sameInstance: el.tf === first,
            dataRows: tbody.rows.length
        };
    });
    expect(result.sameInstance).toBe(true);
    expect(result.dataRows).toBeGreaterThan(0);
});

test('disconnect stops observing host attributes', async ({ page }) => {
    await page.goto(FIXTURE);
    await mount(page, '');
    const result = await page.evaluate(async () => {
        const el = window.__tfEl;
        el.remove();
        const tfAfterDisconnect = el.tf;
        el.setAttribute('watermark', 'Later');
        await new Promise((resolve) => setTimeout(resolve));
        return {
            tfAfterDisconnect: tfAfterDisconnect,
            tfAfterChange: el.tf
        };
    });
    expect(result.tfAfterDisconnect).toBeNull();
    expect(result.tfAfterChange).toBeNull();
});

test('empty-table observers skip populated, detached and missing tables',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await mount(page, '');
        const populated = await page.evaluate(() => {
            const el = window.__tfEl;
            el._observeEmptyTable();
            return {
                empty: el._emptyTableObserver,
                host: el._hostObserver
            };
        });
        expect(populated).toEqual({ empty: null, host: null });

        const result = await page.evaluate(async ({ component }) => {
            await import(component);
            const el = document.createElement('table-filter');
            el.innerHTML = '<table></table>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve));

            const table = el.querySelector('table');
            el._connected = false;
            table.innerHTML = '<tbody><tr><th>City</th></tr></tbody>';
            await new Promise((resolve) => setTimeout(resolve));
            const disconnected = Boolean(el.tf);

            el.table = null;
            table.innerHTML = '';
            table.innerHTML = '<tbody><tr><th>City</th></tr></tbody>';
            await new Promise((resolve) => setTimeout(resolve));
            const missingTable = Boolean(el.tf);

            el.remove();
            return { disconnected, missingTable };
        }, { component: COMPONENT });
        expect(result).toEqual({ disconnected: false, missingTable: false });
    });

test('host observer releases a missing table and re-inits on replacement',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await page.evaluate(async ({ component }) => {
            await import(component);
            const el = document.createElement('table-filter');
            el.innerHTML = '<table></table>';
            document.body.appendChild(el);
            await new Promise((resolve) => setTimeout(resolve));

            el._connected = false;
            el.appendChild(document.createTextNode('x'));
            await new Promise((resolve) => setTimeout(resolve));
            const disconnected = Boolean(el._hostObserver);

            el._connected = true;
            el.appendChild(document.createTextNode('y'));
            await new Promise((resolve) => setTimeout(resolve));
            const connectedTable = Boolean(el._hostObserver);

            el.table = null;
            el.querySelector('table').remove();
            await new Promise((resolve) => setTimeout(resolve));
            const released = {
                hostObserver: Boolean(el._hostObserver),
                arrivalObserver: Boolean(el._tableArrivalObserver)
            };

            const replacement = document.createElement('table');
            replacement.innerHTML = '<tbody><tr><th>City</th></tr>' +
                '<tr><td>Sydney</td></tr></tbody>';
            el.appendChild(replacement);
            await new Promise((resolve) => setTimeout(resolve));
            const initialized = Boolean(el.tf && el.tf.isInitialized());

            el.remove();
            return { disconnected, connectedTable, released, initialized };
        }, { component: COMPONENT });

        expect(result.disconnected).toBe(true);
        expect(result.connectedTable).toBe(true);
        expect(result.released).toEqual({
            hostObserver: false, arrivalObserver: true
        });
        expect(result.initialized).toBe(true);
    });

test('arrival and attribute observers skip guarded states', async ({
    page
}) => {
    await page.goto(FIXTURE);
    const noObserver = await page.evaluate(async ({ component }) => {
        await import(component);
        const el = document.createElement('table-filter');
        const saved = window.MutationObserver;
        window.MutationObserver = undefined;
        let error = null;
        try {
            el._observeTableArrival();
        } catch (err) {
            error = err.message;
        }
        window.MutationObserver = saved;
        return { error, observer: el._tableArrivalObserver };
    }, { component: COMPONENT });
    expect(noObserver).toEqual({ error: null, observer: null });

    const arrival = await page.evaluate(async ({ component }) => {
        await import(component);
        const el = document.createElement('table-filter');
        el.setAttribute('for', 'late-arrival-guard');
        document.body.appendChild(el);
        await new Promise((resolve) => setTimeout(resolve));

        document.body.appendChild(document.createElement('span'));
        await new Promise((resolve) => setTimeout(resolve));
        const unresolved = Boolean(el._tableArrivalObserver);

        el._connected = false;
        const table = document.createElement('table');
        table.id = 'late-arrival-guard';
        table.innerHTML = '<tbody><tr><th>City</th></tr>' +
            '<tr><td>Sydney</td></tr></tbody>';
        document.body.appendChild(table);
        await new Promise((resolve) => setTimeout(resolve));
        const state = {
            hasTf: Boolean(el.tf),
            observer: Boolean(el._tableArrivalObserver)
        };

        el.remove();
        table.remove();
        return { unresolved, state };
    }, { component: COMPONENT });
    expect(arrival.unresolved).toBe(true);
    expect(arrival.state).toEqual({ hasTf: false, observer: true });

    const attributes = await page.evaluate(async ({ component }) => {
        await import(component);
        const el = document.createElement('table-filter');
        el.innerHTML = '<table><tbody><tr><th>City</th></tr>' +
            '<tr><td>Sydney</td></tr></tbody></table>';
        document.body.appendChild(el);
        const first = el.tf;

        el._observeAttributes();
        const reentrant = Boolean(el._attrObserver);
        el.setAttribute('watermark', 'After');
        await new Promise((resolve) => setTimeout(resolve));
        const rebuilt = el.tf !== first;

        el._connected = false;
        el.setAttribute('watermark', 'Ignored');
        await new Promise((resolve) => setTimeout(resolve));
        const watermark = el.tf.watermark;

        el.remove();
        return { reentrant, rebuilt, watermark };
    }, { component: COMPONENT });
    expect(attributes).toEqual({
        reentrant: true, rebuilt: true, watermark: 'After'
    });
});
