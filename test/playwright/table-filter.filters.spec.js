// Visual parity gate (#1188): the shipped stylesheet paints the
// engine-built filter row and controls inside <table-filter>. The
// element carries no shadow root; the engine stamps the row and
// control classes on light-DOM nodes, and the filters.styl rules
// reach the row, its cells and the controls unchanged.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';
const STYLESHEET = '/dist/tablefilter/style/tablefilter.css';

const TABLE =
    '<table><thead><tr><th>City</th><th>Code</th><th>Name</th></tr></thead>' +
    '<tbody><tr><td>Sydney</td><td>SYD</td><td>One</td></tr>' +
    '<tr><td>Adelaide</td><td>ADL</td><td>Two</td></tr></tbody></table>';

// Mounts the shipped stylesheet and the element, then reads the
// filter row state as primitives (DOM nodes cannot cross evaluate).
async function mountFilters(page, attributes) {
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
            const row = Array.from(tableEl.querySelectorAll('tr')).find(
                (tr) => tr.querySelector('input, select'));
            const cells = row.querySelectorAll('td');
            const firstCellStyle = getComputedStyle(cells[0]);
            const controlState = (node) => {
                const style = getComputedStyle(node);
                return {
                    tagName: node.tagName,
                    className: node.className,
                    type: node.type,
                    value: node.value,
                    display: style.display,
                    height: style.height,
                    backgroundColor: style.backgroundColor,
                    backgroundImage: style.backgroundImage,
                    color: style.color,
                    fontFamily: style.fontFamily,
                    fontSize: style.fontSize,
                    verticalAlign: style.verticalAlign,
                    padding: style.padding,
                    margin: style.margin,
                    borderTopWidth: style.borderTopWidth,
                    borderTopStyle: style.borderTopStyle,
                    borderTopColor: style.borderTopColor,
                    borderRadius: style.borderTopLeftRadius,
                    boxSizing: style.boxSizing,
                    cursor: style.cursor
                };
            };
            const controlsState = Array.from(
                row.querySelectorAll('input, select')).map(controlState);
            const focusedNode = row.querySelector('.flt');
            if (focusedNode) {
                focusedNode.focus();
            }
            const focusedStyle = focusedNode &&
                getComputedStyle(focusedNode);
            const buttonNode = row.querySelector('input[type="button"]');
            return {
                initialized: Boolean(el.tf && el.tf.isInitialized()),
                hasShadow: Boolean(el.shadowRoot),
                row: {
                    className: row.className,
                    backgroundColor: getComputedStyle(row).backgroundColor
                },
                firstCell: {
                    padding: firstCellStyle.padding,
                    borderTopWidth: firstCellStyle.borderTopWidth,
                    borderTopColor: firstCellStyle.borderTopColor,
                    borderBottomWidth: firstCellStyle.borderBottomWidth,
                    borderBottomColor: firstCellStyle.borderBottomColor,
                    borderLeftWidth: firstCellStyle.borderLeftWidth,
                    borderLeftColor: firstCellStyle.borderLeftColor,
                    borderRightWidth: firstCellStyle.borderRightWidth,
                    borderRightColor: firstCellStyle.borderRightColor
                },
                lastCellBorderRightColor:
                    getComputedStyle(cells[cells.length - 1])
                        .borderRightColor,
                controls: controlsState,
                buttonWidth: buttonNode ?
                    getComputedStyle(buttonNode).width : null,
                focused: focusedNode ? {
                    className: focusedNode.className,
                    borderTopColor: focusedStyle.borderTopColor,
                    outlineWidth: focusedStyle.outlineWidth,
                    boxShadow: focusedStyle.boxShadow
                } : null
            };
        }, { attributes, component: COMPONENT, stylesheet: STYLESHEET,
            table: TABLE });
}

// Picks the named fields from a control state object.
function pickState(state, fields) {
    const picked = {};
    fields.forEach((field) => {
        picked[field] = state[field];
    });
    return picked;
}

const FLT_INPUT = {
    tagName: 'INPUT',
    className: 'flt',
    type: 'text',
    value: '',
    display: 'block',
    height: '35px',
    backgroundColor: 'rgb(255, 255, 255)',
    backgroundImage: 'none',
    color: 'rgb(68, 68, 68)',
    fontFamily: 'Georgia, serif',
    fontSize: '16px',
    verticalAlign: 'middle',
    padding: '0px 0px 0px 3.2px',
    margin: '0px',
    borderTopWidth: '1px',
    borderTopStyle: 'inset',
    borderTopColor: 'rgb(244, 244, 244)',
    borderRadius: '2px',
    boxSizing: 'border-box',
    cursor: 'text'
};

test('shipped stylesheet paints the filter row and input filters',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountFilters(page, '');

        expect(result.initialized).toBe(true);
        expect(result.hasShadow).toBe(false);
        expect(result.row).toEqual({
            className: 'fltrow',
            backgroundColor: 'rgb(234, 234, 234)'
        });
        expect(result.firstCell).toEqual({
            padding: '3.2px',
            borderTopWidth: '1px',
            borderTopColor: 'rgb(244, 244, 244)',
            borderBottomWidth: '1px',
            borderBottomColor: 'rgb(204, 204, 204)',
            borderLeftWidth: '1px',
            borderLeftColor: 'rgb(204, 204, 204)',
            borderRightWidth: '1px',
            borderRightColor: 'rgb(244, 244, 244)'
        });
        expect(result.lastCellBorderRightColor).toBe('rgb(204, 204, 204)');
        expect(result.controls[0]).toEqual(FLT_INPUT);
        expect(result.focused.className).toBe('flt');
        expect(result.focused.borderTopColor).toBe('rgb(102, 175, 233)');
        expect(result.focused.outlineWidth).toBe('0px');
        // The :focus shadow carries an inset layer and the
        // --tf-focus-ring outer layer.
        expect(result.focused.boxShadow).toContain('inset');
        expect(result.focused.boxShadow)
            .toContain('rgba(0, 0, 0, 0.075)');
        expect(result.focused.boxShadow)
            .toContain('rgba(102, 175, 233, 0.6)');
    });

test('select and multiple-select filters match the shipped rules',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountFilters(
            page, 'col-0="select" col-1="multiple"');

        expect(pickState(result.controls[0], [
            'tagName', 'className', 'type', 'value', 'display', 'height',
            'backgroundColor', 'color', 'fontFamily', 'fontSize',
            'verticalAlign', 'padding', 'margin', 'borderTopWidth',
            'borderTopStyle', 'borderTopColor', 'borderRadius',
            'boxSizing'
        ])).toEqual({
            tagName: 'SELECT',
            className: 'flt',
            type: 'select-one',
            value: '',
            display: 'block',
            height: '35px',
            backgroundColor: 'rgb(255, 255, 255)',
            color: 'rgb(68, 68, 68)',
            fontFamily: 'Georgia, serif',
            fontSize: '16px',
            verticalAlign: 'middle',
            padding: '0px 0px 0px 3.2px',
            margin: '0px',
            borderTopWidth: '1px',
            borderTopStyle: 'inset',
            borderTopColor: 'rgb(244, 244, 244)',
            borderRadius: '2px',
            boxSizing: 'border-box'
        });
        expect(pickState(result.controls[1], [
            'tagName', 'className', 'type', 'value', 'height',
            'backgroundColor', 'color', 'fontFamily', 'fontSize',
            'verticalAlign', 'padding', 'margin', 'borderTopWidth',
            'borderTopStyle', 'borderTopColor', 'boxSizing'
        ])).toEqual({
            tagName: 'SELECT',
            className: 'flt_multi',
            type: 'select-multiple',
            value: '',
            height: '90px',
            backgroundColor: 'rgb(255, 255, 255)',
            color: 'rgb(68, 68, 68)',
            fontFamily: 'Georgia, serif',
            fontSize: '16px',
            verticalAlign: 'middle',
            padding: '3.2px',
            margin: '0px',
            borderTopWidth: '1px',
            borderTopStyle: 'solid',
            borderTopColor: 'rgb(244, 244, 244)',
            boxSizing: 'border-box'
        });
    });

test('submit button with icons paints the small filter and icon button',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountFilters(page, 'btn="true"');

        expect(result.controls[2]).toEqual({
            ...FLT_INPUT,
            className: 'flt_s',
            display: 'inline-block',
            boxSizing: 'content-box'
        });
        // Only the properties the .btnflt_icon rule sets.
        expect(pickState(result.controls[3], [
            'tagName', 'className', 'type', 'value', 'height',
            'backgroundColor', 'backgroundImage', 'fontFamily',
            'fontSize', 'verticalAlign', 'borderTopWidth', 'cursor'
        ])).toEqual({
            tagName: 'INPUT',
            className: 'btnflt_icon',
            type: 'button',
            value: '',
            height: '35px',
            backgroundColor: 'rgba(0, 0, 0, 0)',
            backgroundImage: expect.stringContaining(
                'themes/btn_filter.png'),
            fontFamily: 'Georgia, serif',
            fontSize: '16px',
            verticalAlign: 'middle',
            borderTopWidth: '0px',
            cursor: 'pointer'
        });
        expect(result.buttonWidth).toBe('35px');
    });

test('submit button without icons paints the text button', async ({
    page
}) => {
    await page.goto(FIXTURE);
    const result = await mountFilters(
        page, 'btn="true" enable-icons="false"');

    // Only the properties the .btnflt rule sets.
    expect(pickState(result.controls[3], [
        'tagName', 'className', 'type', 'value', 'height', 'fontFamily',
        'fontSize', 'verticalAlign', 'padding', 'margin'
    ])).toEqual({
        tagName: 'INPUT',
        className: 'btnflt',
        type: 'button',
        value: 'Go',
        height: '35px',
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        verticalAlign: 'middle',
        padding: '0px 1px',
        margin: '0px 2px'
    });
});

test('single filter paints the single_flt input', async ({ page }) => {
    await page.goto(FIXTURE);
    const result = await mountFilters(page, 'single-filter="true"');

    expect(result.row.className).toBe('fltrow');
    expect(result.controls).toHaveLength(1);
    expect(result.controls[0]).toEqual({
        ...FLT_INPUT,
        className: 'single_flt',
        display: 'inline-block',
        boxSizing: 'content-box'
    });
});

test('custom class options reach the built row and controls',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountFilters(page,
            'flts-row-css-class="my-row" flt-css-class="my-flt" ' +
            'flt-multi-css-class="my-multi" ' +
            'flt-small-css-class="my-small" btn-css-class="my-btn" ' +
            'col-0="select" col-1="multiple" btn="true"');

        expect(result.initialized).toBe(true);
        expect(result.row.className).toBe('my-row');
        // The shipped .fltrow background applies to the default
        // class name.
        expect(result.row.backgroundColor).not.toBe('rgb(234, 234, 234)');
        expect(result.controls.map((control) => control.className))
            .toEqual(['my-flt', 'my-multi', 'my-small', 'my-btn']);
        expect(result.controls.map((control) => control.tagName))
            .toEqual(['SELECT', 'SELECT', 'INPUT', 'INPUT']);
        // The shipped .flt height applies to the default class name.
        expect(result.controls[0].height).not.toBe('35px');
        expect(result.controls[2].height).not.toBe('35px');
    });

test('custom single_filter.css_class reaches the single-filter input',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountFilters(page,
            'single-filter=\'{"css_class":"my-single"}\'');
        expect(result.controls.map((control) => control.className))
            .toEqual(['my-single']);
        // The shipped .single_flt height applies to the default
        // class name.
        expect(result.controls[0].height).not.toBe('35px');
    });
