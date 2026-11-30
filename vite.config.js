// Library outputs: ESM (#887), CJS (#888), UMD (#889); legacy layout
// (#890) copies the UMD bundle to the historic dist/tablefilter/ path.
// CommonJS because package.json has no "type": "module".
const fs = require('fs');
const path = require('path');
const pkg = require('./package.json');

const srcDir = path.join(__dirname, 'src').replace(/\\/g, '/') + '/';

// Inject static imports of all extensions into the Vite bundle so they
// are available without a bundler-specific loader (#991/#965).
// TODO(#965): remove once Vite lazy/chunked extension loading replaces this
const injectExtImports = () => ({
    name: 'inject-ext-imports',
    enforce: 'pre',
    transform(code, id) {
        if (!id.endsWith('tablefilter.js')) {
            return null;
        }
        const imports = [
            'import __Sort from "./extensions/sort/sort";',
            'import __ColsVisibility from ' +
                '"./extensions/colsVisibility/colsVisibility";',
            'import __ColOps from "./extensions/colOps/colOps";',
            'import __AdvancedGrid from ' +
                '"./extensions/advancedGrid/advancedGrid";',
            'import __FiltersVisibility from ' +
                '"./extensions/filtersVisibility/filtersVisibility";'
        ].join('\n');
        // webpack loaded extensions through `require([...], cb)`, so an
        // extension loaded by initExtensions() always ran its init() after the
        // surrounding TableFilter had finished initialising (`initialized =
        // true`) and the page script had built its DOM. Static imports load
        // synchronously, which would run init() too early. Defer only that
        // auto-load case by one microtask; explicit `ext.init()` calls stay
        // synchronous so src/ behaviour is unchanged (#965).
        const deferInit = [
            'const __deferInit = (Ctor) => class extends Ctor {',
            '    init() {',
            '        const args = arguments;',
            '        if (this.tf && this.tf.initialized) {',
            '            return Ctor.prototype.init.apply(this, args);',
            '        }',
            '        Promise.resolve().then(',
            '            () => Ctor.prototype.init.apply(this, args));',
            '    }',
            '};'
        ].join('\n');
        let registry = '\n' + deferInit + '\nconst EXTENSIONS = {';
        registry += ' sort: __deferInit(__Sort), ';
        registry += 'colsVisibility: __deferInit(__ColsVisibility), ';
        registry += 'colOps: __deferInit(__ColOps), ';
        registry += 'advancedGrid: __deferInit(__AdvancedGrid), ';
        registry += 'filtersVisibility: __deferInit(__FiltersVisibility) };';
        return imports + registry + code;
    }
});

// The sort extension relies on the vendored `SortableTable` script, which
// webpack loaded globally through `script-loader!sortabletable`. That loader
// is webpack-specific, so for the Vite bundle the legacy script is inlined as
// raw text and evaluated in the global scope (#965).
// TODO(#965): remove once the sort extension imports SortableTable directly.
const injectSortableTable = () => ({
    name: 'inject-sortabletable',
    enforce: 'pre',
    transform(code, id) {
        if (!id.endsWith('/extensions/sort/sort.js')) {
            return null;
        }
        const shim = 'import __sortableTableSrc from ' +
            '"../../../libs/sortabletable.js?raw";\n' +
            'if (typeof SortableTable === "undefined") {\n' +
            '    (0, eval)(__sortableTableSrc);\n' +
            '}\n';
        // The webpack-only `script-loader!` request is not resolvable in the
        // Vite build, so it is stripped here; the shim above loads the
        // vendored script instead.
        const stripped = code.replace(
            /require\(\s*['"]script-loader!sortabletable['"]\s*\)/g,
            'undefined');
        return shim + stripped;
    }
});

// Flatten the UMD global so `window.TableFilter` is the class itself
// (flat-global compat), not `{ TableFilter: [class] }` (#965).
const flattenUmdGlobal = () => ({
    name: 'flatten-umd-global',
    generateBundle(options, bundle) {
        if (options.format !== 'umd') {
            return;
        }
        for (const fileName in bundle) {
            const chunk = bundle[fileName];
            if (chunk.type === 'chunk') {
                chunk.code += '\nif(typeof globalThis !== "undefined" ' +
                    '&& globalThis.TableFilter ' +
                    '&& globalThis.TableFilter.TableFilter) { ' +
                    'globalThis.TableFilter = ' +
                    'globalThis.TableFilter.TableFilter; }';
            }
        }
    }
});

// Serve dist/ files as raw static assets (no Vite transform) during dev,
// so the pre-built UMD bundle (which may contain import()) is not parsed
// by Vite's dev server (#965).
const serveDistRaw = () => ({
    name: 'serve-dist-raw',
    configureServer(server) {
        server.middlewares.use((req, res, next) => {
            const url = req.url.split('?')[0];
            if (url.startsWith('/dist/')) {
                const filePath = path.join(__dirname, url);
                if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
                    const ext = path.extname(filePath);
                    if (ext === '.js') {
                        res.setHeader('Content-Type', 'application/javascript');
                    } else if (ext === '.css') {
                        res.setHeader('Content-Type', 'text/css');
                    } else if (ext === '.map') {
                        res.setHeader('Content-Type', 'application/json');
                    }
                    // Return the bytes directly instead of piping a read
                    // stream: on CI the pipe completed with an empty body
                    // (Content-Length: 0) even though the file on disk was
                    // non-empty, so the bundle never reached the browser
                    // (#965).
                    res.end(fs.readFileSync(filePath));
                    return;
                }
            }
            next();
        });
    }
});

// Requests to /demos redirect to the examples index at /demos/.
const serveDemosIndex = () => ({
    name: 'serve-demos-index',
    configureServer(server) {
        server.middlewares.use((req, res, next) => {
            const [path, query] = (req.url || '').split('?');
            if (path === '/demos') {
                res.statusCode = 308;
                res.setHeader('Location', '/demos/' +
                    (query ? '?' + query : ''));
                res.end();
                return;
            }
            next();
        });
    }
});

// Same {VERSION}/{AUTHOR} substitution as webpack.config.js
const replacePlaceholders = () => ({
    name: 'tablefilter-placeholders',
    transform(code, id) {
        if (!id.replace(/\\\\/g, '/').startsWith(srcDir)) {
            return null;
        }
        return code
            .replace(/{VERSION}/ig, pkg.version)
            .replace(/{AUTHOR}/ig, pkg.author.name);
    }
});

// Stage the Vite UMD bundle as dist/tablefilter/tablefilter.vite.js,
// next to the legacy path. The published legacy bundle
// (dist/tablefilter/tablefilter.js) stays the webpack flat-global build
// until #965 retires the legacy webpack pipeline and migrates consumers
// to the Vite namespace.
// TODO(#965): point this copy at tablefilter.js and drop the .vite.js
// The copy is emitted as a bundle asset (written by Vite) rather than
// copied from disk: copying dist/tablefilter.umd.js in a build hook could
// observe the file before Vite had flushed its contents, leaving a 0-byte
// legacy bundle on CI (#965).
const publishLegacyDist = () => ({
    name: 'tablefilter-legacy-dist',
    generateBundle(options, bundle) {
        if (options.format !== 'umd') {
            return;
        }
        for (const fileName in bundle) {
            const chunk = bundle[fileName];
            if (chunk.type === 'chunk') {
                this.emitFile({
                    type: 'asset',
                    fileName: 'tablefilter/tablefilter.vite.js',
                    source: chunk.code
                });
            }
        }
    }
});

module.exports = async () => {
    const plugins = [
        replacePlaceholders(),
        flattenUmdGlobal(),
        publishLegacyDist(),
        injectExtImports(),
        injectSortableTable(),
        serveDistRaw(),
        serveDemosIndex()
    ];

    if (process.env.COVERAGE) {
        const { default: istanbul } = await import('vite-plugin-istanbul');
        plugins.push(istanbul({ include: ['src/components/*.js'] }));
    }

    return {
        plugins,
        build: {
            lib: {
                entry: path.join(__dirname, 'src/tablefilter.js'),
                name: 'TableFilter',
                formats: ['es', 'cjs', 'umd'],
                fileName: (format) => {
                    switch (format) {
                        case 'es':
                            return 'tablefilter.esm.js';
                        case 'cjs':
                            return 'tablefilter.cjs.js';
                        default:
                            return 'tablefilter.umd.js';
                    }
                }
            },
            rollupOptions: {
                output: {
                    exports: 'named'
                }
            },
            // The feature registry keys off `Class.name` in
            // `instantiateFeatures` (#965).
            minify: false,
            emptyOutDir: false
        },
        server: {
            host: '0.0.0.0',
            port: 8080
        }
    };
};