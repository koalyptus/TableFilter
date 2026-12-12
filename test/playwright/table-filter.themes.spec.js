// Visual parity gate (#1190): stylesheet and theme loading from
// <table-filter>. The element carries no shadow root; the engine
// loader resolves the stylesheet and theme paths from base_path and
// imports the shipped stylesheets, so the theme rules reach the
// light-DOM table, filter row and toolbar directly. The
// style_path, stylesheet and themes_path options do not take effect:
// the loader reads them from the config() method instead of the
// configuration object (#822, tracked by #993).
const { test, expect } = require('./coverage');
const { filterRowSelector } = require('./filterRow');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/table-filter.js';

const TABLE =
    '<table><thead><tr><th>City</th><th>Code</th></tr></thead>' +
    '<tbody><tr><td>Sydney</td><td>SYD</td></tr>' +
    '<tr><td>Adelaide</td><td>ADL</td></tr></tbody></table>';

// Mounts the element with the given attributes and no page-supplied
// stylesheet: reads the loader state and computed styles as
// primitives (DOM nodes cannot cross evaluate). The fixture instance
// has already imported the main stylesheet, so its link is removed
// first and the element's own loader imports it again.
async function mountTheme(page, attributes, themeName) {
    await page.evaluate(
        async ({ attributes, component, table }) => {
            document.querySelectorAll('link[rel="stylesheet"]')
                .forEach((link) => {
                    if (link.getAttribute('href')
                        .includes('tablefilter.css')) {
                        link.remove();
                    }
                });

            await import(component);
            const host = document.createElement('div');
            host.innerHTML = '<table-filter ' + attributes + '>' + table +
            '</table-filter>';
            document.body.appendChild(host);
        }, { attributes, component: COMPONENT, table: TABLE });
    await page.waitForFunction(() => {
        const el = document.querySelector('table-filter');
        return Boolean(el && el.tf && el.tf.isInitialized());
    }, null, { timeout: 15000 });
    const fltRowSelector = filterRowSelector(await page.evaluate(() =>
        document.querySelector('table-filter').tf.fltsRowCssClass));
    if (fltRowSelector) {
        await page.waitForSelector('table-filter ' + fltRowSelector);
    } else {
        await page.waitForFunction(() => {
            const el = document.querySelector('table-filter');
            const filter = el.tf.getFilterElement(0);
            return Boolean(filter && filter.closest('tr'));
        }, null, { timeout: 15000 });
    }
    // The loader imports the main stylesheet and then the theme
    // stylesheet; wait for both sheets to carry rules.
    await page.waitForFunction(() => {
        const sheet = document.querySelector(
            'link[href$="tablefilter.css"]');
        return Boolean(sheet && sheet.sheet &&
            sheet.sheet.cssRules.length > 0);
    }, null, { timeout: 10000 });
    if (themeName) {
        await page.waitForFunction((name) => {
            const link = document.querySelector('link#TF' + name);
            return Boolean(link && link.sheet &&
                link.sheet.cssRules.length > 0);
        }, themeName, { timeout: 10000 });
    }
    return page.evaluate(() => {
        const el = document.querySelector('table-filter');
        const tableEl = el.table;
        const tf = el.tf;
        const fltRow = tf.getFilterElement(0).closest('tr');
        const pick = (node, props) => {
            const style = getComputedStyle(node);
            return props.reduce((state, prop) => {
                state[prop] = style[prop];
                return state;
            }, {});
        };
        return {
            initialized: Boolean(tf && tf.isInitialized()),
            hasShadow: Boolean(el.shadowRoot),
            basePath: tf.basePath,
            stylePath: tf.stylePath,
            stylesheet: tf.stylesheet,
            themesPath: tf.themesPath,
            enableDefaultTheme: tf.enableDefaultTheme,
            hasThemes: tf.hasThemes,
            themes: tf.themes,
            links: Array.from(
                document.querySelectorAll('link[rel="stylesheet"]'))
                .filter((link) => link.getAttribute('href')
                    .match(/tablefilter\.css|themes\//))
                .map((link) => ({
                    id: link.id,
                    href: link.getAttribute('href')
                })),
            th: pick(tableEl.querySelector('thead th'), [
                'backgroundColor', 'backgroundImage', 'color',
                'borderBottomColor', 'borderBottomStyle']),
            td: pick(tableEl.querySelector('tbody td'), [
                'padding', 'borderBottomColor', 'borderBottomStyle']),
            fltrow: pick(fltRow, [
                'backgroundColor']),
            flt: pick(tableEl.querySelector('.flt'), [
                'borderTopColor', 'borderTopStyle']),
            inf: pick(tf.feature('toolbar').cont, [
                'backgroundColor', 'backgroundImage', 'borderTopColor',
                'color'])
        };
    });
}

const BASE_ATTRIBUTES = 'base-path="/dist/tablefilter/" toolbar="true"';

test('base-path resolves the stylesheet paths and loads the main stylesheet',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountTheme(page, BASE_ATTRIBUTES, null);

        expect(result.initialized).toBe(true);
        expect(result.hasShadow).toBe(false);
        expect(result.basePath).toBe('/dist/tablefilter/');
        expect(result.stylePath).toBe('/dist/tablefilter/style/');
        expect(result.stylesheet)
            .toBe('/dist/tablefilter/style/tablefilter.css');
        expect(result.themesPath).toBe('/dist/tablefilter/style/themes/');
        expect(result.enableDefaultTheme).toBe(false);
        expect(result.hasThemes).toBe(false);
        expect(result.themes).toEqual([]);
        expect(result.links).toEqual([{
            id: expect.stringMatching(/_style$/),
            href: '/dist/tablefilter/style/tablefilter.css'
        }]);
        // The un-themed shipped look.
        expect(result.th.backgroundColor, 'th').toBe('rgb(234, 234, 234)');
        expect(result.fltrow.backgroundColor, 'fltrow')
            .toBe('rgb(234, 234, 234)');
        expect(result.flt.borderTopStyle, 'flt').toBe('inset');
        expect(result.inf.backgroundColor, 'inf')
            .toBe('rgb(255, 255, 255)');
    });

test('a configured filters-row class is waited on by its own selector',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountTheme(page,
            BASE_ATTRIBUTES +
            ' flts-row-css-class="123-row filters:row foo.bar"', null);

        expect(result.initialized).toBe(true);
        // The shipped background applies to the default class name.
        expect(result.fltrow.backgroundColor).not.toBe('rgb(234, 234, 234)');
    });

// The default-theme look: the theme stylesheet overrides the header,
// filter row and toolbar of the un-themed shipped stylesheet.
const DEFAULT_THEME_LINKS = [{
    id: expect.stringMatching(/_style$/),
    href: '/dist/tablefilter/style/tablefilter.css'
}, {
    id: 'TFdefault',
    href: '/dist/tablefilter/style/themes/default/default.css'
}];

function expectDefaultThemeLook(result) {
    expect(result.initialized).toBe(true);
    expect(result.enableDefaultTheme).toBe(true);
    expect(result.hasThemes).toBe(true);
    expect(result.themes).toContainEqual({ name: 'default' });
    expect(result.links).toEqual(DEFAULT_THEME_LINKS);
    expect(result.th).toEqual({
        backgroundColor: 'rgb(235, 236, 238)',
        backgroundImage: expect.stringContaining(
            '/themes/default/images/bg_th.jpg'),
        color: 'rgb(51, 51, 51)',
        borderBottomColor: 'rgb(208, 208, 208)',
        borderBottomStyle: 'solid'
    });
    expect(result.fltrow.backgroundColor).toBe('rgb(235, 236, 238)');
    expect(result.inf.backgroundImage).toContain(
        '/themes/default/images/bg_infDiv.jpg');
}

test('enable-default-theme attribute loads the default theme',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountTheme(
            page, BASE_ATTRIBUTES + ' enable-default-theme="true"',
            'default');

        expectDefaultThemeLook(result);
    });

test('enable_default_theme in the config JSON loads the default theme',
    async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await mountTheme(
            page,
            BASE_ATTRIBUTES +
                ' config=\'{"enable_default_theme":true}\'',
            'default');

        expectDefaultThemeLook(result);
    });

test('themes config loads and applies each shipped theme', async ({
    page
}) => {
    const themes = {
        default: {
            th: {
                backgroundColor: 'rgb(235, 236, 238)',
                backgroundImage: expect.stringContaining(
                    '/themes/default/images/bg_th.jpg'),
                color: 'rgb(51, 51, 51)',
                borderBottomColor: 'rgb(208, 208, 208)',
                borderBottomStyle: 'solid'
            },
            td: {
                padding: '5px',
                borderBottomColor: 'rgb(153, 153, 153)',
                borderBottomStyle: 'dotted'
            },
            fltrow: 'rgb(235, 236, 238)',
            flt: {
                borderTopColor: 'rgb(153, 153, 153)',
                borderTopStyle: 'solid'
            },
            inf: {
                backgroundColor: 'rgb(215, 215, 215)',
                backgroundImage: expect.stringContaining(
                    '/themes/default/images/bg_infDiv.jpg'),
                borderTopColor: 'rgb(204, 204, 204)',
                color: 'rgb(0, 0, 0)'
            }
        },
        skyblue: {
            th: {
                backgroundColor: 'rgb(209, 229, 254)',
                backgroundImage: expect.stringContaining(
                    '/themes/skyblue/images/bg_skyblue.gif'),
                color: 'rgb(0, 0, 0)',
                borderBottomColor: 'rgb(164, 190, 212)',
                borderBottomStyle: 'solid'
            },
            td: {
                padding: '5px',
                borderBottomColor: 'rgb(164, 190, 212)',
                borderBottomStyle: 'solid'
            },
            fltrow: 'rgb(209, 229, 254)',
            flt: {
                borderTopColor: 'rgb(164, 190, 212)',
                borderTopStyle: 'solid'
            },
            inf: {
                backgroundColor: 'rgb(227, 239, 255)',
                backgroundImage: 'none',
                borderTopColor: 'rgb(164, 190, 212)',
                color: 'rgb(0, 74, 111)'
            }
        },
        mytheme: {
            th: {
                backgroundColor: 'rgb(57, 66, 75)',
                backgroundImage: expect.stringContaining(
                    '/themes/mytheme/images/bg_headers.jpg'),
                color: 'rgb(255, 255, 255)',
                borderBottomColor: 'rgb(255, 255, 255)',
                borderBottomStyle: 'none'
            },
            td: {
                padding: '5px',
                borderBottomColor: 'rgb(129, 150, 59)',
                borderBottomStyle: 'dotted'
            },
            fltrow: 'rgb(129, 150, 59)',
            flt: {
                borderTopColor: 'rgb(104, 120, 48)',
                borderTopStyle: 'solid'
            },
            inf: {
                backgroundColor: 'rgb(216, 216, 216)',
                backgroundImage: 'none',
                borderTopColor: 'rgb(204, 204, 204)',
                color: 'rgb(0, 0, 0)'
            }
        },
        transparent: {
            th: {
                backgroundColor: 'rgba(0, 0, 0, 0)',
                backgroundImage: 'none',
                color: 'rgb(0, 0, 0)',
                borderBottomColor: 'rgba(0, 0, 0, 0)',
                borderBottomStyle: 'solid'
            },
            td: {
                padding: '5px',
                borderBottomColor: 'rgba(0, 0, 0, 0)',
                borderBottomStyle: 'solid'
            },
            fltrow: 'rgba(0, 0, 0, 0)',
            flt: {
                borderTopColor: 'rgb(164, 190, 212)',
                borderTopStyle: 'solid'
            },
            inf: {
                backgroundColor: 'rgba(0, 0, 0, 0)',
                backgroundImage: 'none',
                borderTopColor: 'rgba(0, 0, 0, 0)',
                color: 'rgb(0, 0, 0)'
            }
        }
    };

    for (const name of Object.keys(themes)) {
        await page.goto(FIXTURE);
        const expected = themes[name];
        const result = await mountTheme(
            page,
            BASE_ATTRIBUTES +
                ` config='{"themes":[{"name":"${name}"}]}'`,
            name);

        expect(result.initialized, name).toBe(true);
        expect(result.hasThemes, name).toBe(true);
        expect(result.themes, name).toContainEqual({ name });
        expect(result.links, name).toEqual([{
            id: expect.stringMatching(/_style$/),
            href: '/dist/tablefilter/style/tablefilter.css'
        }, {
            id: 'TF' + name,
            href: `/dist/tablefilter/style/themes/${name}/${name}.css`
        }]);
        expect(result.th, name).toEqual(expected.th);
        expect(result.td, name).toEqual(expected.td);
        expect(result.fltrow.backgroundColor, name)
            .toBe(expected.fltrow);
        expect(result.flt, name).toEqual(expected.flt);
        expect(result.inf, name).toEqual(expected.inf);
    }
});
