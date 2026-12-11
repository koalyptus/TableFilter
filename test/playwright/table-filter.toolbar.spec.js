// Visual parity gate (#1189): the shipped stylesheet paints the
// engine-built toolbar container inside <table-filter>. The element
// carries no shadow root; the engine stamps the toolbar classes on
// light-DOM nodes, and the toolbar.styl rules reach the container,
// its sections and its links unchanged.
const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';
const STYLESHEET = '/dist/tablefilter/style/tablefilter.css';

const TABLE =
    '<table><thead><tr><th>City</th><th>Code</th></tr></thead>' +
    '<tbody><tr><td>Sydney</td><td>SYD</td></tr>' +
    '<tr><td>Adelaide</td><td>ADL</td></tr></tbody></table>';

// Mounts the shipped stylesheet and the element, then reads the
// toolbar state as primitives (DOM nodes cannot cross evaluate).
async function mountToolbar(page, attributes) {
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
            const toolbar = el.tf.feature('toolbar');
            const containerState = getComputedStyle(toolbar.cont);
            const sectionState = (node) => {
                const style = getComputedStyle(node);
                return {
                    className: node.className,
                    float: style.float,
                    widthRatio: parseFloat(style.width) /
                        parseFloat(containerState.width),
                    position: style.position,
                    textAlign: style.textAlign,
                    padding: style.padding,
                    filler: getComputedStyle(node, '::after').content
                };
            };
            const clearButton = el.tf.feature('clearButton');
            const anchor = clearButton ? clearButton.element : null;
            const anchorStyle = anchor && getComputedStyle(anchor);
            return {
                initialized: Boolean(el.tf && el.tf.isInitialized()),
                hasShadow: Boolean(el.shadowRoot),
                clearButtonCssClass: clearButton ? clearButton.cssClass :
                    null,
                inf: {
                    className: toolbar.cont.className,
                    clear: containerState.clear,
                    height: containerState.height,
                    minWidth: containerState.minWidth,
                    backgroundColor: containerState.backgroundColor,
                    fontSize: containerState.fontSize,
                    margin: containerState.margin,
                    padding: containerState.padding,
                    borderTop: containerState.borderTop,
                    borderBottom: containerState.borderBottom,
                    borderLeft: containerState.borderLeft,
                    borderRight: containerState.borderRight,
                    overflow: containerState.overflow,
                    borderTopLeftRadius:
                        containerState.borderTopLeftRadius,
                    borderTopRightRadius:
                        containerState.borderTopRightRadius
                },
                left: sectionState(toolbar.lCont),
                middle: sectionState(toolbar.cCont),
                right: sectionState(toolbar.rCont),
                anchor: anchor ? {
                    className: anchor.className,
                    textContent: anchor.textContent,
                    color: anchorStyle.color,
                    textDecorationLine: anchorStyle.textDecorationLine,
                    fontWeight: anchorStyle.fontWeight,
                    boxSizing: anchorStyle.boxSizing
                } : null
            };
        }, { attributes, component: COMPONENT, stylesheet: STYLESHEET,
            table: TABLE });
}

// The sections declare position: inherit; the computed value is
// static inside the static .inf container. Section widths are
// percentages of the container, whose used width follows the
// table width.
const LEFT_SECTION = {
    className: 'ldiv',
    float: 'left',
    position: 'static',
    textAlign: 'left',
    padding: '0px',
    filler: 'none'
};
const MIDDLE_SECTION = {
    className: 'mdiv',
    float: 'left',
    position: 'static',
    textAlign: 'center',
    padding: '0px',
    filler: 'none'
};
const RIGHT_SECTION = {
    className: 'rdiv',
    float: 'right',
    position: 'static',
    textAlign: 'right',
    padding: '0px',
    filler: 'none'
};

// Picks the stylesheet-owned section fields from a section state.
function pickSection(state) {
    return {
        className: state.className,
        float: state.float,
        position: state.position,
        textAlign: state.textAlign,
        padding: state.padding,
        filler: state.filler
    };
}

test('shipped stylesheet paints the toolbar container and sections',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountToolbar(page,
            'toolbar="true" rows-counter="true" paging="true" ' +
            'btn-reset=\'{"text":"Clear"}\' status-bar="true"');

        expect(result.initialized).toBe(true);
        expect(result.hasShadow).toBe(false);
        expect(result.inf).toEqual({
            className: 'inf',
            clear: 'both',
            height: '35px',
            minWidth: '400px',
            backgroundColor: 'rgb(255, 255, 255)',
            fontSize: '16px',
            margin: '0px',
            padding: '0px',
            borderTop: '1px solid rgb(204, 204, 204)',
            borderBottom: '1px solid rgb(204, 204, 204)',
            borderLeft: '1px solid rgb(204, 204, 204)',
            borderRight: '1px solid rgb(204, 204, 204)',
            overflow: 'hidden',
            borderTopLeftRadius: '3px',
            borderTopRightRadius: '3px'
        });
        expect(pickSection(result.left)).toEqual(LEFT_SECTION);
        expect(result.left.widthRatio).toBeCloseTo(0.3, 2);
        expect(pickSection(result.middle)).toEqual(MIDDLE_SECTION);
        expect(result.middle.widthRatio).toBeCloseTo(0.38, 2);
        expect(pickSection(result.right)).toEqual(RIGHT_SECTION);
        expect(result.right.widthRatio).toBeCloseTo(0.3, 2);
        expect(result.anchor).toEqual({
            className: result.clearButtonCssClass,
            textContent: 'Clear',
            color: 'rgb(51, 51, 51)',
            textDecorationLine: 'none',
            fontWeight: '400',
            boxSizing: 'content-box'
        });

        const anchorTokens = result.anchor.className.split(/\s+/)
            .filter(Boolean);
        const anchorSelector = '.inf a' +
            (anchorTokens.length ? '.' + anchorTokens.join('.') : '');
        await page.locator(anchorSelector).hover();
        const hovered = await page.evaluate((sel) => {
            const style = getComputedStyle(document.querySelector(sel));
            return {
                color: style.color,
                textDecorationLine: style.textDecorationLine
            };
        }, anchorSelector);
        expect(hovered).toEqual({
            color: 'rgb(51, 51, 51)',
            textDecorationLine: 'underline'
        });
    });

test('empty toolbar sections carry the nbsp filler', async ({ page }) => {
    await page.goto(FIXTURE);
    // help-instructions="false" leaves the right section empty.
    const result = await mountToolbar(page,
        'toolbar="true" help-instructions="false"');

    expect(result.initialized).toBe(true);
    expect(result.inf.height).toBe('35px');
    // empty-content() renders a non-breaking space in an empty
    // section.
    expect(pickSection(result.left)).toEqual({
        ...LEFT_SECTION,
        filler: '"\u00A0"'
    });
    expect(pickSection(result.middle)).toEqual({
        ...MIDDLE_SECTION,
        filler: '"\u00A0"'
    });
    expect(pickSection(result.right)).toEqual({
        ...RIGHT_SECTION,
        filler: '"\u00A0"'
    });
});

test('custom toolbar class options reach the built container',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountToolbar(page,
            'toolbar=\'{"container_css_class":"my-inf",' +
            '"left_cont_css_class":"my-ldiv",' +
            '"center_cont_css_class":"my-mdiv",' +
            '"right_cont_css_class":"my-rdiv"}\'');

        expect(result.initialized).toBe(true);
        expect(result.inf.className).toBe('my-inf');
        // The shipped .inf rules apply to the default class name.
        expect(result.inf.clear).toBe('none');
        expect(result.inf.minWidth).toBe('0px');
        expect(result.inf.backgroundColor).toBe('rgba(0, 0, 0, 0)');
        expect(result.inf.borderTop).toBe('0px none rgb(0, 0, 0)');
        expect(result.inf.overflow).toBe('visible');
        expect(result.inf.borderTopLeftRadius).toBe('0px');
        expect(result.left.className).toBe('my-ldiv');
        expect(result.middle.className).toBe('my-mdiv');
        expect(result.right.className).toBe('my-rdiv');
        expect(result.left.float).toBe('none');
        expect(result.middle.float).toBe('none');
        expect(result.right.float).toBe('none');
        expect(result.left.filler).toBe('none');
        expect(result.middle.filler).toBe('none');
    });
