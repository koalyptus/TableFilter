// Visual parity gate (#1187): the shipped stylesheet paints the
// light-DOM table wrapped by <table-filter>. The element carries no
// shadow root; the engine stamps TF (and resp/sticky in those modes)
// on the table, and the table.TF rules in static/style/table.styl
// reach the table, header cells and body cells unchanged.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';
const STYLESHEET = '/dist/tablefilter/style/tablefilter.css';

const TABLE =
    '<table><thead><tr><th>City<span class="sort-arrow"></span></th>' +
    '<th>Code</th></tr></thead>' +
    '<tbody><tr><td>Sydney</td><td>SYD</td></tr>' +
    '<tr><td>Adelaide</td><td>ADL</td></tr></tbody></table>';

// Mounts the shipped stylesheet and the element, then reads the
// shell state as primitives (DOM nodes cannot cross evaluate).
async function mountShell(page, attributes) {
    return page.evaluate(
        async ({ attributes, component, stylesheet, table }) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = stylesheet;
            document.head.appendChild(link);
            await new Promise((resolve, reject) => {
                link.addEventListener('load', resolve, { once: true });
                link.addEventListener('error', reject, { once: true });
            });

            await import(component);
            const host = document.createElement('div');
            host.style.fontFamily = 'Georgia, serif';
            host.innerHTML = '<table-filter ' + attributes + '>' + table +
            '</table-filter>';
            document.body.appendChild(host);
            const el = host.querySelector('table-filter');
            const tableEl = el.table;
            const head = tableEl.querySelectorAll('thead th');
            const cell = tableEl.querySelector('tbody td');
            const tableStyle = getComputedStyle(tableEl);
            const headStyle = getComputedStyle(head[0]);
            const cellStyle = getComputedStyle(cell);
            return {
                initialized: Boolean(el.tf && el.tf.isInitialized()),
                hasShadow: Boolean(el.shadowRoot),
                className: tableEl.className,
                fontFamily: tableStyle.fontFamily,
                sortArrowPosition: getComputedStyle(
                    tableEl.querySelector('.sort-arrow')).position,
                borderSpacing: tableStyle.borderSpacing,
                borderTopWidth: tableStyle.borderTopWidth,
                display: tableStyle.display,
                overflowX: tableStyle.overflowX,
                overflowY: tableStyle.overflowY,
                head: {
                    height: headStyle.height,
                    backgroundColor: headStyle.backgroundColor,
                    color: headStyle.color,
                    padding: headStyle.padding,
                    margin: headStyle.margin,
                    borderTopColor: headStyle.borderTopColor,
                    borderTopWidth: headStyle.borderTopWidth,
                    borderBottomColor: headStyle.borderBottomColor,
                    borderBottomWidth: headStyle.borderBottomWidth,
                    borderLeftColor: headStyle.borderLeftColor,
                    borderLeftWidth: headStyle.borderLeftWidth,
                    borderRightColor: headStyle.borderRightColor,
                    borderRightWidth: headStyle.borderRightWidth,
                    borderRightLastColor:
                    getComputedStyle(head[1]).borderRightColor,
                    position: headStyle.position,
                    top: headStyle.top
                },
                cell: {
                    padding: cellStyle.padding,
                    margin: cellStyle.margin,
                    borderBottomColor: cellStyle.borderBottomColor,
                    borderBottomWidth: cellStyle.borderBottomWidth,
                    textOverflow: cellStyle.textOverflow
                }
            };
        }, { attributes, component: COMPONENT, stylesheet: STYLESHEET,
            table: TABLE });
}

test('shipped stylesheet paints the table shell', async ({ page }) => {
    await page.goto(FIXTURE);
    const result = await mountShell(page, '');

    expect(result.initialized).toBe(true);
    expect(result.hasShadow).toBe(false);
    expect(result.className).toBe('TF');
    expect(result.fontFamily).toBe('Georgia, serif');
    expect(result.sortArrowPosition).toBe('absolute');
    expect(result.borderSpacing).toBe('0px');
    expect(result.borderTopWidth).toBe('0px');
    expect(result.head).toEqual({
        height: '35px',
        backgroundColor: 'rgb(234, 234, 234)',
        color: 'rgb(51, 51, 51)',
        padding: '1.6px 11.2px',
        margin: '0px',
        borderTopColor: 'rgb(244, 244, 244)',
        borderTopWidth: '1px',
        borderBottomColor: 'rgb(204, 204, 204)',
        borderBottomWidth: '1px',
        borderLeftColor: 'rgb(204, 204, 204)',
        borderLeftWidth: '1px',
        borderRightColor: 'rgb(244, 244, 244)',
        borderRightWidth: '1px',
        borderRightLastColor: 'rgb(204, 204, 204)',
        position: 'static',
        top: 'auto'
    });
    expect(result.cell).toEqual({
        padding: '8px 11.2px',
        margin: '0px',
        borderBottomColor: 'rgb(198, 198, 198)',
        borderBottomWidth: '1px',
        textOverflow: 'ellipsis'
    });
});

test('responsive mode applies the resp table rules', async ({ page }) => {
    await page.goto(FIXTURE);
    const result = await mountShell(page, 'responsive="true"');

    expect(result.initialized).toBe(true);
    expect(result.className).toBe('TF resp');
    expect(result.display).toBe('block');
    expect(result.overflowX).toBe('auto');
    expect(result.overflowY).toBe('hidden');
    // The resp reset declares position: initial on .sort-arrow; the
    // computed value of initial for position is static.
    expect(result.sortArrowPosition).toBe('static');
});

test('sticky headers mode sticks the header cells', async ({ page }) => {
    await page.goto(FIXTURE);
    const result = await mountShell(page, 'sticky-headers="true"');

    expect(result.initialized).toBe(true);
    expect(result.className).toBe('TF sticky');
    expect(result.head.position).toBe('sticky');
    expect(result.head.top).toBe('-1px');
});
