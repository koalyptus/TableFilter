// Component gate: <tf-active-column> registers an open shadow root
// exposing the content slot, applies the configured classes to the
// closest column header and (with highlight-column) its body cells
// while active, and removes exactly those classes when deactivated or
// disconnected. Fails CI on regression.
const { test, expect } = require('./coverage');
const { scanAccessibility } = require('./axeScan');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-active-column.js';

const PARTS = ['content-slot'];

const TABLE_HTML =
    '<table id="ac-demo"><thead><tr>' +
    '<th>City</th><th>Code</th><th>Pop</th>' +
    '</tr></thead><tbody>' +
    '<tr><td>Sydney</td><td>SYD</td><td>5000000</td></tr>' +
    '<tr><td>Adelaide</td><td>ADL</td><td>1400000</td></tr>' +
    '<tr><td>Canberra</td><td>CBR</td><td>800000</td></tr>' +
    '</tbody></table>';

test('registers an open shadow root exposing the content slot',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const defined = Boolean(customElements.get('tf-active-column'));
            const el = document.createElement('tf-active-column');
            document.body.appendChild(el);
            const sr = el.shadowRoot;
            const nodes = sr ? Array.from(sr.querySelectorAll('*')) : [];
            return {
                defined,
                hasShadow: Boolean(sr),
                mode: sr && sr.mode,
                parts: sr ? Array.from(sr.querySelectorAll('[part]'))
                    .map((n) => n.getAttribute('part')) : [],
                slotTag: sr && sr.querySelector('slot') &&
                    sr.querySelector('slot').tagName,
                classless: nodes.every((n) => !n.hasAttribute('class')),
                styleless: nodes.every((n) => n.tagName !== 'STYLE'),
                ariaLabel: el.getAttribute('aria-label'),
                title: el.getAttribute('title')
            };
        }, COMPONENT);

        expect(result).toEqual({
            defined: true,
            hasShadow: true,
            mode: 'open',
            parts: PARTS,
            slotTag: 'SLOT',
            classless: true,
            styleless: true,
            ariaLabel: null,
            title: null
        });
    });

test('active applies the default classes to the header and its cells',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[1];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('highlight-column', '');
            header.appendChild(marker);

            const before = {
                active: marker.hasAttribute('active'),
                headerClass: header.className,
                cells: Array.from(table.querySelectorAll('tbody td'))
                    .map((td) => td.className)
            };

            marker.setActive(true);
            const active = {
                active: marker.hasAttribute('active'),
                headerClass: header.className,
                markedCells: table.querySelectorAll('tbody td:nth-child(2)')
                    .length,
                markedCellClass: table.querySelector('tbody td:nth-child(2)')
                    .className,
                otherCells: Array.from(
                    table.querySelectorAll('tbody td:nth-child(1), ' +
                        'tbody td:nth-child(3)'))
                    .every((td) => td.className === '')
            };

            marker.setActive(false);
            const cleared = {
                active: marker.hasAttribute('active'),
                headerClass: header.className,
                cells: Array.from(table.querySelectorAll('tbody td'))
                    .map((td) => td.className)
            };
            host.remove();
            return { before, active, cleared };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.before).toEqual({
            active: false,
            headerClass: '',
            cells: ['', '', '', '', '', '', '', '', '']
        });
        expect(result.active).toEqual({
            active: true,
            headerClass: 'activeHeader',
            markedCells: 3,
            markedCellClass: 'activeCell',
            otherCells: true
        });
        expect(result.cleared).toEqual(result.before);
    });

test('cells stay unmarked without highlight-column', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async ({ component, tableHtml }) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML = tableHtml;
        document.body.appendChild(host);
        const table = host.querySelector('table');
        const header = table.querySelectorAll('th')[0];
        const marker = document.createElement('tf-active-column');
        marker.setAttribute('active', '');
        header.appendChild(marker);

        const state = {
            headerClass: header.className,
            markedCells: table
                .querySelectorAll('.activeCell').length
        };
        host.remove();
        return state;
    }, { component: COMPONENT, tableHtml: TABLE_HTML });

    expect(result).toEqual({
        headerClass: 'activeHeader',
        markedCells: 0
    });
});

test('setHighlightColumn(false) drops only the cell classes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[1];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const highlighted = {
                headerClass: header.className,
                markedCells: table.querySelectorAll('.activeCell').length,
                highlightAttr: marker.hasAttribute('highlight-column')
            };
            marker.setHighlightColumn(false);
            const unhighlighted = {
                headerClass: header.className,
                markedCells: table.querySelectorAll('.activeCell').length,
                highlightAttr: marker.hasAttribute('highlight-column')
            };
            marker.setHighlightColumn(true);
            const rehighlighted = {
                headerClass: header.className,
                markedCells: table.querySelectorAll('.activeCell').length
            };
            host.remove();
            return { highlighted, unhighlighted, rehighlighted };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.highlighted).toEqual({
            headerClass: 'activeHeader',
            markedCells: 3,
            highlightAttr: true
        });
        expect(result.unhighlighted).toEqual({
            headerClass: 'activeHeader',
            markedCells: 0,
            highlightAttr: false
        });
        expect(result.rehighlighted).toEqual({
            headerClass: 'activeHeader',
            markedCells: 3
        });
    });

test('a marker in a header outside any table marks the header only',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const host = document.createElement('div');
            const header = document.createElement('th');
            header.textContent = 'City';
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);
            host.appendChild(header);
            document.body.appendChild(host);

            const headerClass = header.className;
            host.remove();
            return headerClass;
        }, COMPONENT);

        expect(result).toBe('activeHeader');
    });

test('active applies the classes to a td header cell', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML =
            '<table id="ac-td"><tbody>' +
            '<tr><td>City</td><td>Code</td></tr>' +
            '<tr><td>Sydney</td><td>SYD</td></tr>' +
            '</tbody></table>';
        document.body.appendChild(host);
        const table = host.querySelector('table');
        const header = table.querySelector('tbody tr td');
        const dataCell = table.querySelector('tbody tr:nth-child(2) td');
        const otherHeader = table.querySelector(
            'tbody tr td:nth-child(2)');
        const marker = document.createElement('tf-active-column');
        marker.setAttribute('highlight-column', '');
        marker.setAttribute('active', '');
        header.appendChild(marker);

        const active = {
            headerHasHeaderClass: header.classList.contains('activeHeader'),
            headerHasCellClass: header.classList.contains('activeCell'),
            dataCellClass: dataCell.className,
            otherHeaderClass: otherHeader.className
        };
        marker.setActive(false);
        const cleared = {
            headerClass: header.className,
            dataCellClass: dataCell.className
        };
        host.remove();
        return { active, cleared };
    }, COMPONENT);

    expect(result.active).toEqual({
        headerHasHeaderClass: true,
        headerHasCellClass: true,
        dataCellClass: 'activeCell',
        otherHeaderClass: ''
    });
    expect(result.cleared).toEqual({
        headerClass: '',
        dataCellClass: ''
    });
});

test('custom classes from attributes and setters replace the defaults',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[2];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('header-css-class', 'myHeader');
            marker.setAttribute('cell-css-class', 'myCell');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const custom = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td:nth-child(3)')
                    .className
            };

            marker.setHeaderCssClass('otherHeader');
            marker.setCellCssClass('otherCell');
            const swapped = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td:nth-child(3)')
                    .className,
                defaultsLeft: table.querySelectorAll(
                    '.activeHeader, .activeCell').length
            };

            marker.setHeaderCssClass(null);
            marker.setHeaderCssClass('');
            marker.setCellCssClass(null);
            marker.setCellCssClass('');
            const defaults = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td:nth-child(3)')
                    .className
            };
            host.remove();
            return { custom, swapped, defaults };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.custom).toEqual({
            headerClass: 'myHeader',
            cellClass: 'myCell'
        });
        expect(result.swapped).toEqual({
            headerClass: 'otherHeader',
            cellClass: 'otherCell',
            defaultsLeft: 0
        });
        expect(result.defaults).toEqual({
            headerClass: 'activeHeader',
            cellClass: 'activeCell'
        });
    });

test('multi-token class attributes apply every token',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[0];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('header-css-class', 'one two');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const activeClass = header.className;
            marker.setActive(false);
            const clearedClass = header.className;
            host.remove();
            return { activeClass, clearedClass };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.activeClass).toBe('one two');
        expect(result.clearedClass).toBe('');
    });

test('for resolves the body table outside the header table',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML =
                '<table id="ac-head"><thead><tr><th>City</th><th>Code</th>' +
                '</tr></thead></table>' +
                '<table id="ac-body"><tbody>' +
                '<tr><td>Sydney</td><td>SYD</td></tr>' +
                '<tr><td>Perth</td><td>PER</td></tr>' +
                '</tbody></table>';
            document.body.appendChild(host);
            const header = host.querySelectorAll('th')[1];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('for', 'ac-body');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const cells = Array.from(
                host.querySelectorAll('#ac-body tbody td'))
                .map((td) => td.className);
            const headerClass = header.className;
            host.remove();
            return { cells, headerClass };
        }, COMPONENT);

        expect(result).toEqual({
            cells: ['', 'activeCell', '', 'activeCell'],
            headerClass: 'activeHeader'
        });
    });

test('an unresolved or non-table for marks the header only',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(
            async ({ component, tableHtml }) => {
                await import(component);
                const host = document.createElement('div');
                host.innerHTML = tableHtml +
                    '<div id="ac-not-table"></div>';
                document.body.appendChild(host);
                const table = host.querySelector('table');
                const header = table.querySelectorAll('th')[0];
                const marker = document.createElement('tf-active-column');
                marker.setAttribute('for', 'ac-missing');
                marker.setAttribute('highlight-column', '');
                marker.setAttribute('active', '');
                header.appendChild(marker);

                const missing = {
                    headerClass: header.className,
                    markedCells: table.querySelectorAll('.activeCell').length
                };
                marker.setAttribute('for', 'ac-not-table');
                const notTable = {
                    headerClass: header.className,
                    markedCells: table.querySelectorAll('.activeCell').length
                };
                host.remove();
                return { missing, notTable };
            }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.missing).toEqual({
            headerClass: 'activeHeader',
            markedCells: 0
        });
        expect(result.notTable).toEqual(result.missing);
    });

test('changing for while active moves the cell classes', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML =
            '<table id="ac-head"><thead><tr><th>City</th></tr></thead>' +
            '</table>' +
            '<table id="ac-body-a"><tbody>' +
            '<tr><td>Sydney</td></tr></tbody></table>' +
            '<table id="ac-body-b"><tbody>' +
            '<tr><td>Perth</td></tr></tbody></table>';
        document.body.appendChild(host);
        const header = host.querySelector('th');
        const marker = document.createElement('tf-active-column');
        marker.setAttribute('for', 'ac-body-a');
        marker.setAttribute('highlight-column', '');
        marker.setAttribute('active', '');
        header.appendChild(marker);

        const read = () => ({
            headerClass: header.className,
            a: host.querySelector('#ac-body-a td').className,
            b: host.querySelector('#ac-body-b td').className
        });
        const initial = read();
        marker.setAttribute('for', 'ac-body-b');
        const moved = read();
        host.remove();
        return { initial, moved };
    }, COMPONENT);

    expect(result.initial).toEqual({
        headerClass: 'activeHeader',
        a: 'activeCell',
        b: ''
    });
    expect(result.moved).toEqual({
        headerClass: 'activeHeader',
        a: '',
        b: 'activeCell'
    });
});

test('deactivating keeps pre-existing tokens on header and cells',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[0];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('highlight-column', '');
            header.appendChild(marker);

            // Pre-existing class before activation.
            header.classList.add('preExistingHeader');
            table.querySelector('tbody td').classList.add('preExistingCell');

            marker.setActive(true);
            const activeState = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td').className
            };

            marker.setActive(false);
            const clearedState = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td').className
            };
            host.remove();
            return { activeState, clearedState };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.activeState).toEqual({
            headerClass: 'preExistingHeader activeHeader',
            cellClass: 'preExistingCell activeCell'
        });
        expect(result.clearedState).toEqual({
            headerClass: 'preExistingHeader',
            cellClass: 'preExistingCell'
        });
    });

test('deactivating keeps a pre-existing active token', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async ({ component, tableHtml }) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML = tableHtml;
        document.body.appendChild(host);
        const table = host.querySelector('table');
        const header = table.querySelectorAll('th')[0];
        const cell = table.querySelector('tbody td');
        const marker = document.createElement('tf-active-column');
        marker.setAttribute('highlight-column', '');
        header.appendChild(marker);

        // The token is already present before the marker activates.
        header.classList.add('activeHeader');
        cell.classList.add('activeCell');

        marker.setActive(true);
        marker.setActive(false);
        const clearedState = {
            headerClass: header.className,
            cellClass: cell.className
        };
        host.remove();
        return clearedState;
    }, { component: COMPONENT, tableHtml: TABLE_HTML });

    expect(result).toEqual({
        headerClass: 'activeHeader',
        cellClass: 'activeCell'
    });
});

test('col-index selects the highlighted column over the cell index',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[0];
            const marker = document.createElement('tf-active-column');
            marker.setColIndex(2);
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const cells = Array.from(table.querySelectorAll('tbody td'))
                .map((td) => td.className);
            const headerClass = header.className;
            host.remove();
            return { cells, headerClass };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result).toEqual({
            cells: ['', '', 'activeCell', '', '', 'activeCell',
                '', '', 'activeCell'],
            headerClass: 'activeHeader'
        });
    });

test('an invalid col-index falls back to the header cell index',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[1];
            const marker = document.createElement('tf-active-column');
            marker.setColIndex('-1');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const readCells = () => Array.from(
                table.querySelectorAll('tbody td'))
                .map((td) => td.className);
            const fallbackCells = readCells();
            marker.setColIndex(2);
            const overrideCells = readCells();
            marker.setColIndex(null);
            const removedAttr = marker.hasAttribute('col-index');
            const restoredCells = readCells();
            host.remove();
            return { fallbackCells, overrideCells, removedAttr, restoredCells };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.fallbackCells).toEqual(
            ['', 'activeCell', '', '', 'activeCell', '',
                '', 'activeCell', '']);
        expect(result.overrideCells).toEqual(
            ['', '', 'activeCell', '', '', 'activeCell',
                '', '', 'activeCell']);
        expect(result.removedAttr).toBe(false);
        expect(result.restoredCells).toEqual(result.fallbackCells);
    });

test('changing col-index while active moves the cell classes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(
            async ({ component, tableHtml }) => {
                await import(component);
                const host = document.createElement('div');
                host.innerHTML = tableHtml;
                document.body.appendChild(host);
                const table = host.querySelector('table');
                const header = table.querySelectorAll('th')[0];
                const marker = document.createElement('tf-active-column');
                marker.setAttribute('highlight-column', '');
                marker.setAttribute('active', '');
                header.appendChild(marker);

                const read = () => ({
                    headerClass: header.className,
                    cells: Array.from(
                        table.querySelectorAll('tbody td'))
                        .map((td) => td.className)
                });
                const initial = read();
                marker.setColIndex(1);
                const moved = read();
                host.remove();
                return { initial, moved };
            }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.initial).toEqual({
            headerClass: 'activeHeader',
            cells: ['activeCell', '', '', 'activeCell', '', '',
                'activeCell', '', '']
        });
        expect(result.moved).toEqual({
            headerClass: 'activeHeader',
            cells: ['', 'activeCell', '', '', 'activeCell', '',
                '', 'activeCell', '']
        });
    });

test('a shared header and cell token is removed once', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML =
            '<table><tbody>' +
            '<tr><td>City</td><td>Code</td></tr>' +
            '<tr><td>Sydney</td><td>SYD</td></tr>' +
            '</tbody></table>';
        document.body.appendChild(host);
        const table = host.querySelector('table');
        const header = table.querySelector('tbody tr td');
        const marker = document.createElement('tf-active-column');
        marker.setAttribute('header-css-class', 'shared');
        marker.setAttribute('cell-css-class', 'shared');
        marker.setAttribute('highlight-column', '');
        marker.setAttribute('active', '');
        header.appendChild(marker);

        const active = header.className;
        marker.setActive(false);
        const cleared = {
            headerClass: header.className,
            cellClass: table.querySelector(
                'tbody tr:nth-child(2) td').className
        };
        host.remove();
        return { active, cleared };
    }, COMPONENT);

    expect(result.active).toBe('shared');
    expect(result.cleared).toEqual({
        headerClass: '',
        cellClass: ''
    });
});

test('overlapping header and cell tokens release cleanly',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML =
                '<table><tbody>' +
                '<tr><td>City</td><td>Code</td></tr>' +
                '<tr><td>Sydney</td><td>SYD</td></tr>' +
                '</tbody></table>';
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelector('tbody tr td');
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('header-css-class', 'shared headerOnly');
            marker.setAttribute('cell-css-class', 'shared cellOnly');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const active = header.classList.contains('cellOnly');
            marker.setActive(false);
            const cleared = {
                headerClass: header.className,
                cellClass: table.querySelector(
                    'tbody tr:nth-child(2) td').className
            };
            host.remove();
            return { active, cleared };
        }, COMPONENT);

        expect(result.active).toBe(true);
        expect(result.cleared).toEqual({
            headerClass: '',
            cellClass: ''
        });
    });

test('a marker outside a column header applies nothing',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            host.appendChild(marker);

            const state = {
                marked: host.querySelectorAll(
                    '.activeHeader, .activeCell').length
            };
            host.remove();
            return state;
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.marked).toBe(0);
    });

test('disconnect removes the applied classes and reconnect reapplies',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[0];
            const marker = document.createElement('tf-active-column');
            marker.setAttribute('highlight-column', '');
            marker.setAttribute('active', '');
            header.appendChild(marker);

            const activeState = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td').className
            };
            marker.remove();
            const disconnected = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td').className
            };
            header.appendChild(marker);
            const reconnected = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td').className
            };
            host.remove();
            return { activeState, disconnected, reconnected };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.activeState).toEqual({
            headerClass: 'activeHeader',
            cellClass: 'activeCell'
        });
        expect(result.disconnected).toEqual({
            headerClass: '',
            cellClass: ''
        });
        expect(result.reconnected).toEqual(result.activeState);
    });

test('slotted content projects through the content slot',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const header = host.querySelectorAll('th')[0];
            const marker = document.createElement('tf-active-column');
            marker.textContent = 'note';
            header.appendChild(marker);

            const slot = marker.shadowRoot.querySelector('slot');
            const assigned = slot.assignedNodes().map((node) =>
                node.textContent);
            host.remove();
            return assigned;
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result).toEqual(['note']);
    });

test('two markers keep independent state', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async ({ component, tableHtml }) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML = tableHtml;
        document.body.appendChild(host);
        const headers = host.querySelectorAll('th');
        const first = document.createElement('tf-active-column');
        const second = document.createElement('tf-active-column');
        headers[0].appendChild(first);
        headers[1].appendChild(second);

        first.setActive(true);
        const firstOnly = [
            headers[0].className, headers[1].className];
        second.setActive(true);
        first.setActive(false);
        const secondOnly = [
            headers[0].className, headers[1].className];
        host.remove();
        return { firstOnly, secondOnly };
    }, { component: COMPONENT, tableHtml: TABLE_HTML });

    expect(result.firstOnly).toEqual(['activeHeader', '']);
    expect(result.secondOnly).toEqual(['', 'activeHeader']);
});

test('markers on one header keep the classes until the last deactivates',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[0];
            const first = document.createElement('tf-active-column');
            const second = document.createElement('tf-active-column');
            [first, second].forEach((marker) => {
                marker.setAttribute('highlight-column', '');
                header.appendChild(marker);
            });

            first.setActive(true);
            second.setActive(true);
            first.setActive(false);
            const remaining = {
                headerClass: header.className,
                markedCells: table.querySelectorAll('.activeCell').length
            };
            second.setActive(false);
            const cleared = {
                headerClass: header.className,
                markedCells: table.querySelectorAll('.activeCell').length
            };
            host.remove();
            return { remaining, cleared };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.remaining).toEqual({
            headerClass: 'activeHeader',
            markedCells: 3
        });
        expect(result.cleared).toEqual({
            headerClass: '',
            markedCells: 0
        });
    });

test('repeating the same state does not reapply the column classes',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async ({ component, tableHtml }) => {
            await import(component);
            const host = document.createElement('div');
            host.innerHTML = tableHtml;
            document.body.appendChild(host);
            const table = host.querySelector('table');
            const header = table.querySelectorAll('th')[0];
            const marker = document.createElement('tf-active-column');
            header.appendChild(marker);

            marker.setHeaderCssClass('myHeader');
            marker.setCellCssClass('myCell');
            marker.setHighlightColumn(true);
            marker.setColIndex(1);
            marker.setActive(true);

            const originalQuery = table.querySelectorAll.bind(table);
            let cellQueries = 0;
            table.querySelectorAll = (selector) => {
                if (String(selector).indexOf('tbody td:nth-child') === 0) {
                    cellQueries++;
                }
                return originalQuery(selector);
            };

            marker.setActive(true);
            marker.setHeaderCssClass('myHeader');
            marker.setCellCssClass('myCell');
            marker.setHighlightColumn(true);
            marker.setColIndex(1);
            marker.setAttribute('active', '');
            marker.setAttribute('header-css-class', 'myHeader');
            const repeated = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td:nth-child(2)')
                    .className,
                cellQueries
            };

            marker.setActive(false);
            marker.setActive(false);
            marker.setHighlightColumn(false);
            marker.setHighlightColumn(false);
            marker.setColIndex(null);
            marker.setColIndex(null);
            const afterOff = {
                headerClass: header.className,
                cellClass: table.querySelector('tbody td:nth-child(2)')
                    .className,
                active: marker.hasAttribute('active'),
                highlight: marker.hasAttribute('highlight-column'),
                colIndex: marker.getAttribute('col-index')
            };
            host.remove();
            return { repeated, afterOff };
        }, { component: COMPONENT, tableHtml: TABLE_HTML });

        expect(result.repeated).toEqual({
            headerClass: 'myHeader',
            cellClass: 'myCell',
            cellQueries: 0
        });
        expect(result.afterOff).toEqual({
            headerClass: '',
            cellClass: '',
            active: false,
            highlight: false,
            colIndex: null
        });
    });

test('exposes ::part() styling hooks for theming', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        await import(component);
        const host = document.createElement('div');
        host.innerHTML =
                '<style>tf-active-column::part(content-slot)' +
                '{display:block}</style>' +
                '<table><thead><tr><th>' +
                '<tf-active-column>City</tf-active-column>' +
                '</th></tr></thead></table>';
        document.body.appendChild(host);
        const marker = host.querySelector('tf-active-column');
        const slot = marker.shadowRoot.querySelector('slot');
        const display = getComputedStyle(slot).display;
        host.remove();
        return display;
    }, COMPONENT);

    expect(result).toBe('block');
});

test('upgrades declarative markup present before the module loads',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            document.body.innerHTML =
                '<table><thead><tr><th>' +
                '<tf-active-column active highlight-column>City' +
                '</tf-active-column>' +
                '</th></tr></thead><tbody>' +
                '<tr><td>Sydney</td></tr></tbody></table>';
            const before = document.querySelector('tf-active-column');
            const upgradedBefore = Boolean(before.shadowRoot);

            await import(component);

            const el = document.querySelector('tf-active-column');
            return {
                upgradedBefore,
                upgradedAfter: Boolean(el.shadowRoot),
                headerClass: el.closest('th').className,
                cellClass: document.querySelector('tbody td').className
            };
        }, COMPONENT);

        expect(result).toEqual({
            upgradedBefore: false,
            upgradedAfter: true,
            headerClass: 'activeHeader',
            cellClass: 'activeCell'
        });
    });

test('importing the module again keeps a single definition',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            await import(component);
            const first = customElements.get('tf-active-column');
            let error = null;
            try {
                await import(component + '?duplicate=1');
            } catch (err) {
                error = err && err.message;
            }
            return {
                error,
                same: customElements.get('tf-active-column') === first
            };
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.same).toBe(true);
    });

test('does not replace an existing definition', async ({ page }) => {
    await page.goto(FIXTURE);

    const result = await page.evaluate(async (component) => {
        class Stub extends HTMLElement {}
        customElements.define('tf-active-column', Stub);
        await import(component);
        return { kept: customElements.get('tf-active-column') === Stub };
    }, COMPONENT);

    expect(result.kept).toBe(true);
});

test('does not define the element when customElements is unavailable',
    async ({ page }) => {
        await page.goto(FIXTURE);

        const result = await page.evaluate(async (component) => {
            Object.defineProperty(window, 'customElements',
                { value: undefined, configurable: true });
            let error = null;
            try {
                await import(component);
            } catch (err) {
                error = err && err.message;
            }
            const state = {
                error,
                undefinedAfterImport: window.customElements === undefined
            };
            delete window.customElements;
            return state;
        }, COMPONENT);

        expect(result.error).toBeNull();
        expect(result.undefinedAfterImport).toBe(true);
    });

test('passes a scoped axe scan', async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.goto(FIXTURE);

    await page.evaluate(async (component) => {
        await import(component);
        const scope = document.createElement('div');
        scope.id = 'tf-active-column-scope';
        scope.innerHTML =
            '<table><thead><tr>' +
            '<th scope="col">' +
            '<tf-active-column highlight-column>City' +
            '</tf-active-column></th>' +
            '<th scope="col">' +
            '<tf-active-column>Code</tf-active-column></th>' +
            '</tr></thead><tbody>' +
            '<tr><td>Sydney</td><td>SYD</td></tr>' +
            '</tbody></table>';
        document.body.appendChild(scope);
    }, COMPONENT);

    const violations = await scanAccessibility(
        page, testInfo, 'tf-active-column', {
            include: '#tf-active-column-scope'
        });
    expect(violations).toEqual([]);
});
