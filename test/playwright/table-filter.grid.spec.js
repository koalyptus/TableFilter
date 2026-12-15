// Grid layout under <table-filter> (#1157, Tier 7 in
// ROADMAP/hybrid-migration-strategy.md): the element carries no
// shadow root, so GridLayout splits the light-DOM table into header
// and body tables inside the host, scroll syncs the split, and the
// shipped stylesheet plus themes paint the containers. Fails CI on
// regression.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';

const TABLE =
    '<table id="grid-demo"><thead><tr>' +
    '<th>City</th><th>Code</th><th>Pop</th><th>Area</th>' +
    '</tr></thead><tbody>' +
    '<tr><td>Sydney</td><td>SYD</td><td>5000000</td><td>12000</td></tr>' +
    '<tr><td>Adelaide</td><td>ADL</td><td>1400000</td><td>3200</td></tr>' +
    '<tr><td>Canberra</td><td>CBR</td><td>400000</td><td>800</td></tr>' +
    '</tbody></table>';

const WIDTHS = 'col-widths=\'["150px","100px","120px","90px"]\'';

// Mounts the element with the given attributes and reports the grid
// state as primitives (DOM nodes cannot cross evaluate).
async function mountGrid(page, attributes) {
    return page.evaluate(
        async ({ attributes, component, table }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = '<table-filter ' + attributes + '>' + table +
            '</table-filter>';
            document.body.appendChild(host);
            const el = host.querySelector('table-filter');
            const tf = el.tf;
            const grid = tf && tf.feature('gridLayout');
            const headTbl = grid && grid.headTbl;
            const widthsOf = (cells) => Array.from(cells).map((cell) =>
                cell.getBoundingClientRect().width);
            return {
                initialized: Boolean(tf && tf.isInitialized()),
                hasGrid: Boolean(grid),
                gridInitialized: Boolean(grid && grid.initialized),
                insideHost: Boolean(grid && el.contains(grid.tblMainCont)),
                mainContClass: grid && grid.tblMainCont.className,
                headContClass: grid && grid.headTblCont.className,
                tblContClass: grid && grid.tblCont && grid.tblCont.className,
                bodyTableInTblCont: Boolean(grid && grid.tblCont &&
                    grid.tblCont.contains(tf.dom())),
                headTableInHeadCont: Boolean(headTbl && grid.headTblCont &&
                    grid.headTblCont.contains(headTbl)),
                headCellTexts: headTbl ? Array.from(
                    headTbl.querySelectorAll('th'))
                    .map((th) => th.textContent) : [],
                bodyHasThead: Boolean(tf && tf.dom().tHead),
                bodyTableLayout: tf && tf.dom().style.tableLayout,
                headTableLayout: headTbl && headTbl.style.tableLayout,
                colElementWidths: tf ? Array.from(
                    tf.dom().querySelectorAll('col'))
                    .map((col) => col.style.width) : [],
                colWidths: tf ? tf.colWidths : null,
                headWidths: headTbl ? widthsOf(
                    headTbl.querySelectorAll('th')) : [],
                bodyWidths: tf ? widthsOf(
                    tf.dom().querySelectorAll('tbody td')) : [],
                filtersRowInHeadTable: Boolean(headTbl && tf &&
                    headTbl.contains(tf.getFilterElement(0))),
                bodyClass: tf && tf.dom().className,
                stickyClassPresent: Boolean(
                    el.querySelector('.sticky'))
            };
        }, { attributes, component: COMPONENT, table: TABLE });
}

test('grid layout splits the table and fixes the column widths',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountGrid(page,
            'grid-layout="true" ' + WIDTHS);

        expect(result.initialized).toBe(true);
        expect(result.hasGrid).toBe(true);
        expect(result.gridInitialized).toBe(true);
        expect(result.insideHost).toBe(true);
        expect(result.mainContClass).toBe('grd_Cont');
        expect(result.headContClass).toBe('grd_headTblCont');
        expect(result.tblContClass).toBe('grd_tblCont');
        expect(result.bodyTableInTblCont).toBe(true);
        expect(result.headTableInHeadCont).toBe(true);
        expect(result.headCellTexts).toEqual(
            ['City', 'Code', 'Pop', 'Area']);
        expect(result.bodyHasThead).toBe(false);
        expect(result.bodyTableLayout).toBe('fixed');
        expect(result.headTableLayout).toBe('fixed');
        expect(result.colWidths).toEqual(
            ['150px', '100px', '120px', '90px']);
        expect(result.colElementWidths).toEqual(
            ['150px', '100px', '120px', '90px']);
        // Header and body cells render at the fixed widths.
        expect(result.headWidths).toEqual([150, 100, 120, 90]);
        expect(result.bodyWidths.slice(0, 4)).toEqual([150, 100, 120, 90]);
        expect(result.filtersRowInHeadTable).toBe(true);
    });

test('filtering works on the split body table', async ({ page }) => {
    await page.goto(FIXTURE);
    await mountGrid(page, 'grid-layout="true" ' + WIDTHS);

    const result = await page.evaluate(async () => {
        const tf = document.querySelector('table-filter').tf;
        tf.setFilterValue(0, 'Sydney');
        tf.filter();
        const filtered = tf.getValidRowsNb();
        await tf.clearFilters();
        return { filtered, restored: tf.getFilteredData().length };
    });

    expect(result.filtered).toBe(1);
    expect(result.restored).toBe(3);
});

test('horizontal scroll of the body container syncs the headers',
    async ({ page }) => {
        await page.goto(FIXTURE);
        await mountGrid(page,
            'config=\'{"grid_layout":{"width":"300px",' +
            '"height":"200px"}}\' ' +
            'col-widths=\'["150px","150px","150px","150px"]\'');

        const dims = await page.evaluate(() => {
            const grid = document.querySelector('table-filter')
                .tf.feature('gridLayout');
            return {
                clientWidth: grid.tblCont.clientWidth,
                scrollWidth: grid.tblCont.scrollWidth
            };
        });
        expect(dims.clientWidth).toBe(300);
        expect(dims.scrollWidth).toBeGreaterThan(300);

        await page.evaluate(() => {
            document.querySelector('table-filter')
                .tf.feature('gridLayout').tblCont.scrollLeft = 80;
        });
        await page.waitForFunction(() => {
            const grid = document.querySelector('table-filter')
                .tf.feature('gridLayout');
            return grid.headTblCont.scrollLeft === 80;
        }, null, { timeout: 10000 });

        await page.evaluate(() => {
            document.querySelector('table-filter')
                .tf.feature('gridLayout').tblCont.scrollLeft = 240;
        });
        await page.waitForFunction(() => {
            const grid = document.querySelector('table-filter')
                .tf.feature('gridLayout');
            return grid.headTblCont.scrollLeft === 240;
        }, null, { timeout: 10000 });
    });

test('sticky_headers coexists with grid layout unchanged',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountGrid(page,
            'base-path="/dist/tablefilter/" ' +
            'config=\'{"grid_layout":true,"sticky_headers":true}\'');

        expect(result.initialized).toBe(true);
        expect(result.hasGrid).toBe(true);
        expect(result.headCellTexts).toEqual(
            ['City', 'Code', 'Pop', 'Area']);
        // The sticky class block is skipped under grid layout: the
        // split header table is fixed above the body container.
        expect(result.bodyClass).toBe('');
        expect(result.stickyClassPresent).toBe(false);
    });

// The sort extension marks <tf-sort-header> inline under responsive
// and grid layouts; the shipped stylesheet keeps the trigger and
// icon parts in normal flow for those hosts.
async function mountSort(page, attributes) {
    await page.goto(FIXTURE);
    await page.evaluate(
        async ({ attributes, component, table }) => {
            await import('/src/components/tf-sort-header.js');
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = '<table-filter ' + attributes + '>' + table +
            '</table-filter>';
            document.body.appendChild(host);
        }, { attributes, component: COMPONENT, table: TABLE });
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        return Boolean(el && el.tf && el.tf.isInitialized() &&
            el.querySelectorAll('tf-sort-header').length === 4);
    }, null, { timeout: 15000 });
    await page.waitForFunction(() => {
        const sheet = document.querySelector(
            'link[href$="tablefilter.css"]');
        return Boolean(sheet && sheet.sheet &&
            sheet.sheet.cssRules.length > 0);
    }, null, { timeout: 10000 });
    return page.evaluate(() => {
        const el = document.querySelector('table-filter');
        const heads = Array.from(el.querySelectorAll('tf-sort-header'));
        const partPosition = (part) => getComputedStyle(
            heads[0].shadowRoot.querySelector('[part="' + part + '"]'))
            .position;
        return {
            bodyClass: el.tf.dom().className,
            inlineFlags: heads.map((h) =>
                h.hasAttribute('inline-indicator')),
            triggerPosition: partPosition('trigger'),
            iconPosition: partPosition('icon')
        };
    });
}

test('responsive grid layout keeps sort headers inline',
    async ({ page }) => {
        const result = await mountSort(page,
            'base-path="/dist/tablefilter/" grid-layout="true" ' +
            'responsive="true" extensions=\'[{"name":"sort"}]\'');

        expect(result.inlineFlags).toEqual([true, true, true, true]);
        expect(result.triggerPosition).toBe('static');
        expect(result.iconPosition).toBe('static');
    });

test('responsive layout keeps sort headers inline without grid',
    async ({ page }) => {
        const result = await mountSort(page,
            'base-path="/dist/tablefilter/" responsive="true" ' +
            'extensions=\'[{"name":"sort"}]\'');

        expect(result.bodyClass).toBe('TF resp');
        expect(result.inlineFlags).toEqual([true, true, true, true]);
        expect(result.triggerPosition).toBe('static');
        expect(result.iconPosition).toBe('static');
    });

test('disconnect destroys the grid cleanly and reconnect re-splits',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));

        await page.evaluate(async ({ component, table }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML =
                '<table-filter grid-layout="true">' + table +
                '</table-filter>';
            document.body.appendChild(host);
            window.__gridHost = host;
        }, { component: COMPONENT, table: TABLE });
        await page.waitForFunction(() => {
            const el = window.__gridHost.querySelector('table-filter');
            return Boolean(el.tf && el.tf.isInitialized());
        }, null, { timeout: 15000 });

        await page.evaluate(() => {
            window.__gridHost.remove();
        });
        await page.waitForFunction(() => {
            const el = window.__gridHost.querySelector('table-filter');
            return el.tf === null;
        }, null, { timeout: 15000 });
        const afterRemove = await page.evaluate(() => ({
            tfNulled: window.__gridHost.querySelector('table-filter')
                .tf === null
        }));

        await page.evaluate(() => {
            document.body.appendChild(window.__gridHost);
        });
        await page.waitForFunction(() => {
            const el = window.__gridHost.querySelector('table-filter');
            return Boolean(el.tf && el.tf.isInitialized());
        }, null, { timeout: 15000 });
        const result = await page.evaluate(() => {
            const el = window.__gridHost.querySelector('table-filter');
            const tf = el.tf;
            const grid = tf && tf.feature('gridLayout');
            return {
                initialized: Boolean(tf && tf.isInitialized()),
                gridInitialized: Boolean(grid && grid.initialized),
                mainContCount: el.querySelectorAll('.grd_Cont').length,
                headTableCount: el.querySelectorAll(
                    '.grd_headTblCont table').length,
                tableId: el.table && el.table.id
            };
        });

        expect(errors).toEqual([]);
        expect(afterRemove.tfNulled).toBe(true);
        expect(result.initialized).toBe(true);
        expect(result.gridInitialized).toBe(true);
        expect(result.mainContCount).toBe(1);
        expect(result.headTableCount).toBe(1);
        expect(result.tableId).toBe('grid-demo');
    });

test('attribute change re-inits a single grid layout', async ({ page }) => {
    await page.goto(FIXTURE);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.evaluate(async ({ component, table }) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML =
            '<table-filter grid-layout="true">' + table + '</table-filter>';
        document.body.appendChild(host);
        const el = host.querySelector('table-filter');
        window.__gridTf = el.tf;
        el.setAttribute('watermark', 'Search');
    }, { component: COMPONENT, table: TABLE });
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        return Boolean(el.tf && el.tf !== window.__gridTf &&
            el.tf.isInitialized());
    }, null, { timeout: 15000 });

    const result = await page.evaluate(() => {
        const el = document.querySelector('table-filter');
        return {
            mainContCount: el.querySelectorAll('.grd_Cont').length,
            headContCount: el.querySelectorAll('.grd_headTblCont').length,
            tableCount: el.querySelectorAll('table').length
        };
    });

    expect(errors).toEqual([]);
    expect(result.mainContCount).toBe(1);
    expect(result.headContCount).toBe(1);
    expect(result.tableCount).toBe(2);
});

test('each shipped theme paints the grid containers', async ({ page }) => {
    const themes = {
        default: {
            main: 'rgb(235, 236, 238)',
            headCont: 'rgb(235, 236, 238)',
            headTh: 'rgb(235, 236, 238)'
        },
        mytheme: {
            main: 'rgb(129, 150, 59)',
            headCont: 'rgb(235, 236, 238)',
            headTh: 'rgba(0, 0, 0, 0)'
        },
        skyblue: {
            main: 'rgb(217, 234, 237)',
            headCont: 'rgb(217, 234, 237)',
            headTh: 'rgb(217, 234, 237)'
        },
        transparent: {
            main: 'rgba(0, 0, 0, 0)',
            headCont: 'rgba(0, 0, 0, 0)',
            headTh: 'rgba(0, 0, 0, 0)'
        }
    };

    for (const name of Object.keys(themes)) {
        await page.goto(FIXTURE);
        await page.evaluate(
            async ({ component, table, themeName }) => {
                document.querySelectorAll('link[rel="stylesheet"]')
                    .forEach((link) => {
                        if (link.getAttribute('href')
                            .includes('tablefilter.css')) {
                            link.remove();
                        }
                    });
                await import(component);
                const host = document.createElement('div');
                host.innerHTML =
                    '<table-filter base-path="/dist/tablefilter/" ' +
                    'config=\'{"grid_layout":true,"themes":[{"name":"' +
                    themeName + '"}]}\'>' + table + '</table-filter>';
                document.body.appendChild(host);
            }, { component: COMPONENT, table: TABLE, themeName: name });
        await page.waitForFunction((themeName) => {
            const link = document.querySelector('link#TF' + themeName);
            return Boolean(link && link.sheet &&
                link.sheet.cssRules.length > 0);
        }, name, { timeout: 10000 });

        const result = await page.evaluate(() => {
            const grid = document.querySelector('table-filter')
                .tf.feature('gridLayout');
            const background = (node) =>
                getComputedStyle(node).backgroundColor;
            return {
                main: background(grid.tblMainCont),
                headCont: background(grid.headTblCont),
                headTh: background(grid.headTbl.querySelector('th'))
            };
        });

        expect(result.main, name).toBe(themes[name].main);
        expect(result.headCont, name).toBe(themes[name].headCont);
        expect(result.headTh, name).toBe(themes[name].headTh);
    }
});

test('grid demo page mounts the split layout with no consumer CSS',
    async ({ page }) => {
        await page.goto('/demos/table-filter-grid.html');
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            return Boolean(el && el.tf && el.tf.isInitialized());
        }, null, { timeout: 15000 });

        const result = await page.evaluate(() => {
            const el = document.querySelector('table-filter');
            const grid = el.tf.feature('gridLayout');
            return {
                mainContCount: el.querySelectorAll('.grd_Cont').length,
                headCellCount: grid.headTbl.querySelectorAll('th').length,
                firstHeadCell: grid.headTbl.querySelector('th')
                    .textContent,
                filtersRowInHeadTable: grid.headTbl.contains(
                    el.tf.getFilterElement(0)),
                mainWidth: grid.tblMainCont.style.width,
                inlineSelectors: Array.from(document.styleSheets)
                    .filter((sheet) => sheet.ownerNode.tagName === 'STYLE')
                    .flatMap((sheet) => Array.from(sheet.cssRules)
                        .filter((rule) => rule.selectorText)
                        .map((rule) => rule.selectorText))
            };
        });

        expect(result.mainContCount).toBe(1);
        expect(result.headCellCount).toBe(9);
        expect(result.firstHeadCell).toBe('country');
        expect(result.filtersRowInHeadTable).toBe(true);
        expect(result.mainWidth).toBe('700px');
        expect(result.inlineSelectors).toEqual(['body', 'pre', '.panel']);
    });
