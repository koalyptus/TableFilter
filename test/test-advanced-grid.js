/* eslint-disable new-cap */
var AG_GRID_INNER =
    '<thead><tr>' +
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
    '</tr></tfoot>';

var AG_GRID_HTML = '<table>' + AG_GRID_INNER + '</table>';
var AG_CAPTION_HTML = '<table><caption>Sales</caption>' +
    AG_GRID_INNER + '</table>';
var AG_EDITOR_HTML =
    '<table><thead><tr>' +
    '<th>Region</th><th>Product</th><th>Units</th><th>Note</th>' +
    '</tr></thead><tbody>' +
    '<tr><td><strong>North</strong></td><td>Widget</td><td>2</td>' +
    '<td>hello</td></tr>' +
    '<tr><td>South</td><td>Gadget</td><td>4</td><td>world</td></tr>' +
    '</tbody></table>';

function appendFixtureTable(id, html) {
    var host = document.getElementById('qunit-fixture');
    var container = document.createElement('div');
    container.innerHTML = html;
    var table = container.firstElementChild;
    table.id = id;
    host.appendChild(container);
    return table;
}

function waitForGrid(tf, callback) {
    var attempts = 0;
    var timer = setInterval(function() {
        var ext = tf.extension('advancedGrid');
        if (ext && ext.initialized) {
            clearInterval(timer);
            callback(ext);
            return;
        }
        if (attempts++ > 300) {
            clearInterval(timer);
            callback(null);
        }
    }, 10);
}

function setupGrid(id, options, callback) {
    options = options || {};
    if (!options.existingTable) {
        appendFixtureTable(id, options.html || AG_GRID_HTML);
    }
    var config = Object.assign({
        base_path: '../dist/tablefilter/',
        col_types: ['string', 'string', 'number', 'formatted-number']
    }, options.config || {});
    var extensions = (options.extensions || []).slice();
    var gridOpts = Object.assign({ name: 'advancedGrid' },
        options.grid || {});
    extensions.push(gridOpts);
    config.extensions = extensions;

    var tf = new TableFilter(id, config);
    tf.init();
    if (options.afterInit) {
        options.afterInit(tf);
    }
    waitForGrid(tf, function(ext) {
        callback(tf, ext);
    });
}

function pressKey(cell, key, options, keyCode) {
    options = options || {};
    var evt = new KeyboardEvent('keydown', Object.assign({
        key: key,
        bubbles: true,
        cancelable: true
    }, options));
    if (keyCode !== undefined) {
        Object.defineProperty(evt, 'keyCode', {
            get: function() {
                return keyCode;
            }
        });
    }
    cell.dispatchEvent(evt);
    return evt;
}

function clickCell(cell, type) {
    var evt = new MouseEvent(type || 'click', {
        bubbles: true,
        cancelable: true
    });
    cell.dispatchEvent(evt);
    return evt;
}


function installFakeEditTable() {
    window.__etCalls = [];
    window.__etInstances = [];
    window.EditTable = function FakeEditTable(id, cfg, startRow) {
        var calls = window.__etCalls;
        var self = this;
        function record(name, arg) {
            if (name === 'SelectRowByIndex') {
                calls.push([name, arg]);
            } else if (name === 'SelectCell') {
                calls.push([name, arg && arg.cellIndex]);
            } else {
                calls.push(name);
            }
        }
        this.id = id;
        this.cfg = cfg;
        this.startRow = startRow;
        this.selection = Boolean(cfg.selection);
        this.editable = Boolean(cfg.editable);
        this.defaultSelection = cfg.default_selection || 'row';
        this.nbRowsPerPage = 0;
        this.Event = {
            GetKey: function() {
                return 0;
            }
        };
        this.Init = function() {
            record('Init');
        };
        this.ClearSelections = function() {
            record('ClearSelections');
        };
        this.Selection = {
            Set: function() {
                record('Selection.Set');
                self.selection = true;
            },
            Remove: function() {
                record('Selection.Remove');
                self.selection = false;
            },
            ClearSelections: function() {
                record('Selection.ClearSelections');
            },
            SelectRowByIndex: function(index) {
                record('SelectRowByIndex', index);
            },
            SelectCell: function(cell) {
                record('SelectCell', cell);
            },
            GetActiveCell: function() {
                record('GetActiveCell');
                return window.__legacyActiveCell || null;
            },
            GetActiveRow: function() {
                record('GetActiveRow');
                return window.__legacyActiveRow || null;
            },
            GetActiveRowValues: function() {
                record('GetActiveRowValues');
                return window.__legacyActiveRowValues || [];
            },
            GetSelectedRows: function() {
                record('GetSelectedRows');
                return window.__legacySelectedRows || [];
            },
            GetSelectedValues: function() {
                record('GetSelectedValues');
                return window.__legacySelectedValues || [];
            },
            GetRowValues: function(row) {
                record('GetRowValues');
                return row ? row.cells.length : 0;
            }
        };
        this.Editable = {
            Set: function() {
                record('Editable.Set');
                self.editable = true;
            },
            Remove: function() {
                record('Editable.Remove');
                self.editable = false;
            }
        };
        window.__editTable = this;
        window.__etInstances.push(this);
    };
}

function resetLegacyState() {
    window.__legacyActiveCell = null;
    window.__legacyActiveRow = null;
    window.__legacyActiveRowValues = [];
    window.__legacySelectedRows = [];
    window.__legacySelectedValues = [];
    delete window.EditTable;
    delete window.__editTable;
    delete window.__etCalls;
    delete window.__etInstances;
}

module('Native APG semantics');

asyncTest('native grid decorates roles, labels and roving tabindex',
    function() {
        setupGrid('ag-roles', {
            html: AG_CAPTION_HTML,
            grid: { selection: true, default_selection: 'row' },
            afterInit: function(tf) {
                var label = document.createElement('label');
                label.setAttribute('for', 'flt1_ag-roles');
                label.textContent = 'Product label';
                document.getElementById('qunit-fixture').appendChild(label);
                tf.getFilterElement(2).setAttribute('title', 'Units title');
                tf.getFilterElement(3).setAttribute('aria-label',
                    'Revenue label');
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var caption = table.caption;
            var filterRow = table.tHead.rows[
                tf.getFiltersRowIndex()];
            var headerRow = table.tHead.rows[1];
            var dataRow = table.tBodies[0].rows[0];
            var active = ext.getActiveCell();

            equal(ext._legacyMode, false, 'Native mode selected');
            equal(ext._ezEditTable, null, 'No ezEditTable instance');
            equal(ext.defaultSelection, 'row', 'Default selection');
            equal(table.getAttribute('role'), 'grid', 'Table role');
            ok(caption.id.indexOf('_grid_caption') !== -1,
                'Caption receives id');
            equal(table.getAttribute('aria-labelledby'), caption.id,
                'Grid labelled by caption');
            equal(filterRow.getAttribute('role'), 'row',
                'Filter row role');
            equal(filterRow.cells[0].getAttribute('role'), 'gridcell',
                'Filter cell role');
            equal(headerRow.getAttribute('role'), 'row', 'Header row role');
            equal(headerRow.cells[0].getAttribute('role'), 'columnheader',
                'Header cell role');
            equal(table.tFoot.rows[0].getAttribute('role'), 'row',
                'Footer row role');
            equal(table.tFoot.rows[0].cells[0].getAttribute('role'),
                'gridcell', 'Footer cell role');
            equal(dataRow.getAttribute('role'), 'row', 'Data row role');
            equal(dataRow.cells[0].getAttribute('role'), 'gridcell',
                'Data cell role');
            equal(dataRow.getAttribute('aria-selected'), 'false',
                'Data row aria-selected');
            equal(dataRow.cells[0].getAttribute('aria-selected'), null,
                'Row mode leaves cell aria-selected absent');
            equal(filterRow.getAttribute('aria-selected'), null,
                'Filter row has no aria-selected');

            equal(active, dataRow.cells[0], 'Initial active cell');
            equal(active.getAttribute('tabindex'), '0',
                'Active cell tabindex');
            equal(dataRow.cells[1].getAttribute('tabindex'), '-1',
                'Inactive cell tabindex');
            equal(table.querySelectorAll(
                'tbody td[tabindex="0"]').length, 1,
            'Single roving tab stop');
            equal(headerRow.cells[0].getAttribute('tabindex'), null,
                'Header cells are not tab stops');

            equal(tf.getFilterElement(0).getAttribute('aria-label'),
                'Filter by Region', 'Generated filter label');
            equal(tf.getFilterElement(1).getAttribute('aria-label'), null,
                'Existing label[for] respected');
            equal(tf.getFilterElement(2).getAttribute('aria-label'), null,
                'Title prevents generated label');
            equal(tf.getFilterElement(2).getAttribute('title'),
                'Units title', 'Title preserved');
            equal(tf.getFilterElement(3).getAttribute('aria-label'),
                'Revenue label', 'Existing aria-label respected');

            tf.destroy();
            start();
        });
    });

asyncTest('grid preserves existing aria-label and marks row headers',
    function() {
        setupGrid('ag-labels', {
            html: '<table aria-label="Provided grid">' +
                '<thead><tr><th>Region</th><th>Value</th></tr></thead>' +
                '<tbody>' +
                '<tr><th scope="row">North</th><td>1</td></tr>' +
                '<tr><td>South</td><td>2</td></tr>' +
                '</tbody></table>',
            grid: { selection: true, default_selection: 'both' }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            equal(table.getAttribute('role'), 'grid', 'Table role');
            equal(table.getAttribute('aria-label'), 'Provided grid',
                'Existing aria-label preserved');
            equal(table.getAttribute('aria-labelledby'), null,
                'No caption label added');
            equal(rows[0].cells[0].getAttribute('role'), 'rowheader',
                'Body TH role');
            equal(rows[0].cells[1].getAttribute('role'), 'gridcell',
                'Body TD role');
            equal(rows[0].getAttribute('aria-selected'), 'false',
                'Data row aria-selected');
            equal(rows[0].cells[0].getAttribute('aria-selected'), null,
                'Rowheader has no cell aria-selected');
            equal(rows[0].cells[1].getAttribute('aria-selected'), 'false',
                'Cell aria-selected in both mode');

            tf.destroy();
            start();
        });
    });

asyncTest('grid moves toolbar container out of caption and restores it',
    function() {
        setupGrid('ag-toolbar', {
            config: { toolbar: true },
            grid: { selection: false }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var impl = ext._impl;
            var wrapper = impl._toolbarWrapper;
            var caption = impl._toolbarCaption;
            var container = impl._toolbarContainer;

            ok(wrapper && caption && container, 'Toolbar adopted');
            equal(wrapper.parentNode, table.parentNode,
                'Wrapper shares table parent');
            equal(wrapper.nextSibling, table,
                'Wrapper sits before table');
            equal(caption.parentNode, null, 'Empty caption removed');
            equal(container.parentNode, wrapper,
                'Toolbar container moved out');
            equal(table.caption, null, 'Table has no caption');
            equal(table.getAttribute('role'), 'grid', 'Table role');
            equal(table.getAttribute('aria-label'), 'Data grid',
                'Default grid label');

            ext.destroy();
            equal(table.caption, caption, 'Caption restored to table');
            equal(container.parentNode, caption,
                'Toolbar container restored to caption');
            equal(document.contains(wrapper), false,
                'Wrapper removed on destroy');
            tf.destroy();

            setupGrid('ag-toolbar-text', {
                config: { toolbar: true },
                grid: { selection: false },
                afterInit: function(nextTf) {
                    var nextCaption = nextTf.dom().caption;
                    nextCaption.appendChild(document.createTextNode(' Title'));
                }
            }, function(nextTf, nextExt) {
                if (!nextExt) {
                    ok(false, 'Second grid initialized');
                    start();
                    return;
                }
                var nextTable = nextTf.dom();
                var nextImpl = nextExt._impl;
                var nextWrapper = nextImpl._toolbarWrapper;
                var nextCaption = nextImpl._toolbarCaption;
                var nextContainer = nextImpl._toolbarContainer;

                equal(nextCaption.parentNode, nextTable,
                    'Non-empty caption retained');
                equal(nextContainer.parentNode, nextWrapper,
                    'Container still adopted');
                nextTf.destroy();
                equal(document.contains(nextWrapper), false,
                    'Wrapper removed by tf.destroy');
                equal(document.contains(nextContainer), false,
                    'Toolbar container removed by tf.destroy');
                equal(nextTable.caption, null,
                    'Toolbar removes caption on tf.destroy');
                start();
            });
        });
    });

asyncTest('grid layout header table receives grid roles and label',
    function() {
        setupGrid('ag-grid-layout', {
            html: '<table aria-label="Provided grid">' +
                AG_GRID_INNER + '</table>',
            config: { grid_layout: true },
            grid: { selection: true, label: 'Sales grid' }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var grid = tf.feature('gridLayout');
            var headTbl = grid && grid.headTbl;
            ok(headTbl, 'Grid layout header table');
            equal(headTbl.getAttribute('role'), 'grid',
                'Header table role');
            equal(headTbl.getAttribute('aria-label'), 'Sales grid',
                'Configured label on header table');
            equal(tf.dom().getAttribute('aria-label'), 'Provided grid',
                'Content table label preserved');
            equal(headTbl.tHead.rows[0].getAttribute('role'), 'row',
                'Header row role');
            equal(headTbl.tHead.rows[0].cells[0].getAttribute('role'),
                'columnheader', 'Header cell role');
            equal(headTbl.tHead.rows[1].getAttribute('role'), 'row',
                'Filter row role');
            equal(headTbl.tHead.rows[1].cells[0].getAttribute('role'),
                'gridcell', 'Filter cell role');
            ok(headTbl.querySelector('th').getAttribute('role') ===
                'columnheader', 'Header table decorated');

            tf.destroy();
            start();
        });
    });

module('Keyboard and paging');

asyncTest('arrow, Home/End and grid edge keys move focus and tabindex',
    function() {
        setupGrid('ag-keys', {
            grid: { selection: true, default_selection: 'cell' }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var rows = tf.dom().tBodies[0].rows;
            var first = rows[0].cells[0];
            first.focus();

            var evt = pressKey(first, 'ArrowRight');
            equal(ext.getActiveCell(), rows[0].cells[1], 'ArrowRight');
            equal(evt.defaultPrevented, true, 'ArrowRight prevented');
            equal(document.activeElement, rows[0].cells[1],
                'Focus follows active cell');
            equal(rows[0].cells[0].getAttribute('tabindex'), '-1',
                'Old cell loses tabindex');
            equal(rows[0].cells[1].getAttribute('tabindex'), '0',
                'New cell gets tabindex');
            equal(tf.dom().querySelectorAll(
                'tbody td[tabindex="0"]').length, 1, 'One tab stop');

            pressKey(ext.getActiveCell(), 'ArrowDown');
            equal(ext.getActiveCell(), rows[1].cells[1], 'ArrowDown');
            pressKey(ext.getActiveCell(), 'ArrowLeft');
            equal(ext.getActiveCell(), rows[1].cells[0], 'ArrowLeft');
            pressKey(ext.getActiveCell(), 'ArrowUp');
            equal(ext.getActiveCell(), rows[0].cells[0], 'ArrowUp');

            evt = pressKey(ext.getActiveCell(), 'ArrowLeft');
            equal(ext.getActiveCell(), rows[0].cells[3],
                'ArrowLeft at first row wraps within row');
            equal(evt.defaultPrevented, true, 'Boundary arrow prevented');
            evt = pressKey(ext.getActiveCell(), 'ArrowRight');
            equal(ext.getActiveCell(), rows[1].cells[0],
                'ArrowRight at last column wraps to next row');
            equal(evt.defaultPrevented, true, 'Wrap arrow prevented');
            pressKey(ext.getActiveCell(), 'ArrowLeft');
            equal(ext.getActiveCell(), rows[0].cells[3],
                'ArrowLeft wraps to previous row end');
            pressKey(ext.getActiveCell(), 'Home');
            equal(ext.getActiveCell(), rows[0].cells[0], 'Home row start');
            pressKey(ext.getActiveCell(), 'End');
            equal(ext.getActiveCell(), rows[0].cells[3], 'End to row edge');
            pressKey(ext.getActiveCell(), 'ArrowUp');
            equal(ext.getActiveCell(), rows[0].cells[3],
                'ArrowUp at first row stays');

            pressKey(ext.getActiveCell(), 'Ctrl+End', null);
            pressKey(ext.getActiveCell(), 'End', { ctrlKey: true });
            equal(ext.getActiveCell(), rows[5].cells[3],
                'Ctrl+End to grid end');
            pressKey(ext.getActiveCell(), 'ArrowDown');
            equal(ext.getActiveCell(), rows[5].cells[3],
                'ArrowDown at last row stays');
            pressKey(ext.getActiveCell(), 'ArrowRight');
            equal(ext.getActiveCell(), rows[5].cells[0],
                'ArrowRight at grid end wraps within last row');
            pressKey(ext.getActiveCell(), 'ArrowLeft');
            equal(ext.getActiveCell(), rows[4].cells[3],
                'ArrowLeft wraps to previous row end');
            pressKey(ext.getActiveCell(), 'ArrowDown');
            equal(ext.getActiveCell(), rows[5].cells[3],
                'ArrowDown returns to last row end');
            pressKey(ext.getActiveCell(), 'Home', { ctrlKey: true });
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Ctrl+Home to grid start');
            evt = pressKey(ext.getActiveCell(), '', {
                ctrlKey: true
            }, 35);
            equal(ext.getActiveCell(), rows[5].cells[3],
                'KeyCode-only Ctrl+End');
            pressKey(ext.getActiveCell(), '', {}, 36);
            equal(ext.getActiveCell(), rows[5].cells[0],
                'KeyCode-only Home');
            pressKey(ext.getActiveCell(), '', {}, 37);
            equal(ext.getActiveCell(), rows[4].cells[3],
                'KeyCode ArrowLeft wraps to previous row');
            pressKey(ext.getActiveCell(), 'Control+Home', {
                ctrlKey: true
            });
            equal(ext.getActiveCell(), rows[4].cells[3],
                'Literal Control+Home key is ignored');

            evt = pressKey(ext.getActiveCell(), 'ArrowRight', {
                shiftKey: true
            });
            equal(ext.getActiveCell(), rows[4].cells[3],
                'Shift+ArrowRight ignored');
            equal(evt.defaultPrevented, false, 'Shift arrow not prevented');
            evt = pressKey(ext.getActiveCell(), 'ArrowDown', {
                altKey: true
            });
            equal(ext.getActiveCell(), rows[4].cells[3],
                'Alt+ArrowDown ignored');
            equal(evt.defaultPrevented, false, 'Alt arrow not prevented');
            evt = pressKey(ext.getActiveCell(), 'PageDown', {
                shiftKey: true
            });
            equal(evt.defaultPrevented, false, 'Shift PageDown ignored');
            evt = pressKey(ext.getActiveCell(), 'PageDown', {
                ctrlKey: true
            });
            equal(evt.defaultPrevented, false, 'Ctrl PageDown ignored');
            evt = pressKey(ext.getActiveCell(), 'Home', {
                shiftKey: true
            });
            equal(evt.defaultPrevented, false, 'Shift Home ignored');
            evt = pressKey(ext.getActiveCell(), 'End', {
                ctrlKey: true,
                shiftKey: true
            });
            equal(evt.defaultPrevented, false, 'Ctrl+Shift End ignored');

            pressKey(ext.getActiveCell(), 'ArrowDown', {}, 40);
            equal(ext.getActiveCell(), rows[5].cells[3],
                'KeyCode-only ArrowDown reaches last row');
            pressKey(ext.getActiveCell(), '', {}, 38);
            equal(ext.getActiveCell(), rows[4].cells[3],
                'KeyCode-only ArrowUp');
            pressKey(ext.getActiveCell(), '', {
                altKey: true
            }, 39);
            equal(ext.getActiveCell(), rows[4].cells[3],
                'Alt ArrowRight ignored');

            pressKey(ext.getActiveCell(), 'PageDown');
            equal(ext.getActiveCell(), rows[5].cells[3],
                'PageDown without paging goes to last row');
            pressKey(ext.getActiveCell(), 'PageDown');
            equal(ext.getActiveCell(), rows[5].cells[3],
                'PageDown at end stays');
            pressKey(ext.getActiveCell(), 'PageUp');
            equal(ext.getActiveCell(), rows[0].cells[3],
                'PageUp without paging goes to first row');
            pressKey(ext.getActiveCell(), 'PageUp');
            equal(ext.getActiveCell(), rows[0].cells[3],
                'PageUp at start stays');
            pressKey(ext.getActiveCell(), 'Home');
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Home resets active column');

            var header = tf.dom().tHead.rows[1].cells[0];
            evt = pressKey(header, 'ArrowRight');
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Key on header cell ignored');
            equal(evt.defaultPrevented, false, 'Header key not prevented');
            evt = pressKey(tf.dom().tHead.rows[0].cells[0], 'ArrowDown');
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Key on filter cell ignored');
            equal(evt.defaultPrevented, false, 'Filter key not prevented');
            evt = pressKey(rows[1], 'ArrowDown');
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Key on row ignored');
            equal(evt.defaultPrevented, false, 'Row key not prevented');

            ext.enabled = false;
            equal(ext.enabled, false, 'Grid disabled');
            evt = pressKey(ext.getActiveCell(), 'ArrowRight');
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Disabled grid ignores keys');
            equal(evt.defaultPrevented, false,
                'Disabled grid does not prevent key');
            clickCell(rows[1].cells[0]);
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Disabled grid ignores clicks');
            rows[1].cells[0].focus();
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Disabled grid ignores focusin');
            ext.enabled = true;
            equal(ext.enabled, true, 'Grid enabled');
            clickCell(rows[1].cells[0]);
            equal(ext.getActiveCell(), rows[1].cells[0],
                'Enabled grid handles click');
            equal(rows[1].cells[0].getAttribute('tabindex'), '0',
                'Clicked cell tabindex');

            tf.destroy();
            start();
        });
    });

asyncTest('Tab and Shift+Tab move cells, wrap rows and leave the grid',
    function() {
        setupGrid('ag-tab', {
            grid: { selection: true, default_selection: 'cell' }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var first = rows[0].cells[0];
            var before = document.createElement('button');
            before.id = 'ag-tab-before';
            table.parentNode.insertBefore(before, table);
            var after = document.createElement('button');
            after.id = 'ag-tab-after';
            table.parentNode.insertBefore(after, table.nextSibling);
            first.focus();

            var evt = pressKey(first, 'Tab');
            equal(ext.getActiveCell(), rows[0].cells[1],
                'Tab moves to next cell');
            equal(evt.defaultPrevented, true, 'Tab prevented');
            equal(document.activeElement, rows[0].cells[1],
                'Tab moves focus');
            equal(rows[0].cells[1].getAttribute('tabindex'), '0',
                'Tab updates roving tabindex');

            evt = pressKey(ext.getActiveCell(), 'Tab', { shiftKey: true });
            equal(ext.getActiveCell(), rows[0].cells[0],
                'Shift+Tab moves to previous cell');
            equal(evt.defaultPrevented, true, 'Shift+Tab prevented');

            evt = pressKey(ext.getActiveCell(), 'Tab', { shiftKey: true });
            equal(document.activeElement, before,
                'Shift+Tab at first cell leaves grid');

            rows[0].cells[3].focus();
            evt = pressKey(ext.getActiveCell(), 'Tab');
            equal(ext.getActiveCell(), rows[1].cells[0],
                'Tab at last column wraps to next row');
            evt = pressKey(ext.getActiveCell(), 'Tab', { shiftKey: true });
            equal(ext.getActiveCell(), rows[0].cells[3],
                'Shift+Tab wraps to previous row end');

            rows[1].cells[3].focus();
            clickCell(rows[1].cells[3]);
            evt = pressKey(rows[1].cells[3], '', {}, 9);
            equal(ext.getActiveCell(), rows[2].cells[0],
                'KeyCode-only Tab wraps to next row');

            evt = pressKey(ext.getActiveCell(), 'Tab', { ctrlKey: true });
            equal(ext.getActiveCell(), rows[2].cells[0],
                'Ctrl+Tab ignored');
            equal(evt.defaultPrevented, false,
                'Ctrl+Tab not prevented');

            var lastCell = rows[rows.length - 1].cells[3];
            lastCell.focus();
            clickCell(lastCell);
            evt = pressKey(lastCell, 'Tab');
            equal(document.activeElement, after,
                'Tab at last cell leaves grid');

            tf.destroy();
            start();
        });
    });

asyncTest('type-ahead matches repeated, multi-character and reset buffers',
    function() {
        setupGrid('ag-typeahead', {
            grid: { selection: true, default_selection: 'cell' }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var rows = tf.dom().tBodies[0].rows;
            rows[0].cells[0].focus();

            pressKey(ext.getActiveCell(), 's');
            equal(ext.getActiveCell(), rows[2].cells[0],
                'Single character matches next row');
            pressKey(ext.getActiveCell(), 's');
            equal(ext.getActiveCell(), rows[3].cells[0],
                'Repeated character searches single letter');

            setTimeout(function() {
                pressKey(ext.getActiveCell(), 'w');
                equal(ext.getActiveCell(), rows[4].cells[0],
                    'First character of phrase');
                pressKey(ext.getActiveCell(), 'e');
                equal(ext.getActiveCell(), rows[5].cells[0],
                    'Multi-character phrase matches');
                var before = ext.getActiveCell();
                pressKey(before, 'z');
                equal(ext.getActiveCell(), before,
                    'No match keeps active cell');
                var evt = pressKey(before, 'Shift');
                equal(evt.defaultPrevented, false,
                    'Non-character key ignored');
                evt = pressKey(before, 's', { ctrlKey: true });
                equal(evt.defaultPrevented, false,
                    'Ctrl character ignored');
                tf.destroy();
                start();
            }, 650);
        });
    });

asyncTest('paging navigation keeps column, changes pages and preserves ' +
    'hidden selection', function() {
    setupGrid('ag-page', {
        config: { paging: { length: 3 } },
        grid: { selection: true, default_selection: 'cell' }
    }, function(tf, ext) {
        if (!ext) {
            ok(false, 'Grid initialized');
            start();
            return;
        }
        var table = tf.dom();
        var rows = table.tBodies[0].rows;
        var paging = tf.feature('paging');
        var visible = function() {
            return Array.prototype.filter.call(rows, function(row) {
                return row.style.display !== 'none';
            }).length;
        };
        equal(visible(), 3, 'First page shows three rows');

        rows[0].cells[1].focus();
        pressKey(ext.getActiveCell(), 'PageDown');
        equal(ext.getActiveCell(), rows[3].cells[1],
            'PageDown moves to next page column');
        equal(paging.currentPageNb, 2, 'Page number advanced');
        equal(document.activeElement, rows[3].cells[1],
            'Focus follows page move');
        pressKey(ext.getActiveCell(), 'PageUp');
        equal(ext.getActiveCell(), rows[0].cells[1],
            'PageUp returns to first page');
        equal(paging.currentPageNb, 1, 'Page number restored');

        pressKey(ext.getActiveCell(), 'ArrowDown');
        pressKey(ext.getActiveCell(), 'ArrowDown');
        equal(ext.getActiveCell(), rows[2].cells[1],
            'ArrowDown within page');
        pressKey(ext.getActiveCell(), 'ArrowDown');
        equal(ext.getActiveCell(), rows[3].cells[1],
            'ArrowDown crosses page boundary');
        equal(paging.currentPageNb, 2, 'Boundary arrow changes page');
        pressKey(ext.getActiveCell(), 'ArrowUp');
        equal(ext.getActiveCell(), rows[2].cells[1],
            'ArrowUp crosses back');
        equal(paging.currentPageNb, 1, 'Page restored on arrow up');

        pressKey(ext.getActiveCell(), 'End', { ctrlKey: true });
        pressKey(ext.getActiveCell(), 'Ctrl+End');
        equal(ext.getActiveCell(), rows[5].cells[3],
            'Ctrl+End reaches last page last cell');
        pressKey(ext.getActiveCell(), 'PageDown');
        equal(ext.getActiveCell(), rows[5].cells[3],
            'PageDown at end stays');
        pressKey(ext.getActiveCell(), 'Ctrl+Home', { ctrlKey: true });
        pressKey(ext.getActiveCell(), 'Home', { ctrlKey: true });
        equal(ext.getActiveCell(), rows[0].cells[0],
            'Ctrl+Home returns to first cell');
        pressKey(ext.getActiveCell(), 'PageUp');
        equal(ext.getActiveCell(), rows[0].cells[0],
            'PageUp at start stays');

        rows[2].cells[3].focus();
        clickCell(rows[2].cells[3]);
        pressKey(ext.getActiveCell(), 'ArrowRight');
        equal(ext.getActiveCell(), rows[3].cells[0],
            'ArrowRight wraps across page boundary');
        equal(paging.currentPageNb, 2, 'Wrap right changes page');
        equal(document.activeElement, rows[3].cells[0],
            'Focus follows page wrap right');
        pressKey(ext.getActiveCell(), 'ArrowLeft');
        equal(ext.getActiveCell(), rows[2].cells[3],
            'ArrowLeft wraps back across page boundary');
        equal(paging.currentPageNb, 1, 'Wrap left restores page');
        equal(document.activeElement, rows[2].cells[3],
            'Focus follows page wrap left');

        clickCell(rows[0].cells[0]);
        equal(rows[0].cells[0].getAttribute('aria-selected'), 'true',
            'Cell selected on first page');
        paging.changePage(1);
        equal(ext.getSelectedRows().length, 1,
            'Hidden cell selection preserved across pages');
        equal(rows[0].cells[0].getAttribute('aria-selected'), 'true',
            'Hidden cell keeps aria-selected');
        equal(rows[0].cells[0].classList.contains('ezETSelectedCell'),
            true, 'Hidden cell keeps selected class');
        equal(ext.getActiveCell(), rows[0].cells[0],
            'Active cell stays on its page');
        equal(rows[3].classList.contains('ezActiveRow'), false,
            'New page first row is not active');
        equal(rows[3].cells[0].classList.contains('ezActiveCell'), false,
            'New page first cell is not active');
        equal(rows[3].cells[0].getAttribute('tabindex'), '0',
            'Roving tabindex moves to current page');
        equal(rows[0].cells[0].getAttribute('tabindex'), '-1',
            'Hidden active cell is not a tab stop');
        notEqual(document.activeElement, rows[3].cells[0],
            'Focus does not jump to next page first cell');
        paging.changePage(0);
        equal(ext.getActiveCell(), rows[0].cells[0],
            'Active cell returns with page');
        equal(rows[0].cells[0].classList.contains('ezActiveCell'), true,
            'Active cell highlight returns with page');
        equal(rows[0].cells[0].getAttribute('tabindex'), '0',
            'Roving tabindex returns with active cell');

        tf.destroy();
        start();
    });
});

module('Selection modes and facade');

asyncTest('row selection updates ARIA, classes, callbacks and validation',
    function() {
        var events = [];
        var record = function(name) {
            return function(grid, element, evt) {
                var row = element && element.nodeName === 'TD' ?
                    element.parentNode : element;
                events.push({
                    name: name,
                    grid: grid,
                    tag: element && element.nodeName,
                    rowIndex: row && row.rowIndex,
                    evt: evt && evt.type,
                    key: evt && evt.key,
                    selected: grid.getSelectedValues()
                });
            };
        };
        setupGrid('ag-row', {
            grid: {
                selection: true,
                default_selection: 'row',
                on_before_selected_row: record('before:row'),
                on_after_selected_row: record('after:row'),
                on_before_selected_cell: record('before:cell'),
                on_after_selected_cell: record('after:cell'),
                on_validate_row: record('validate')
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var row0 = rows[0];

            clickCell(row0.cells[1]);
            equal(events.length, 2, 'Before and after row callbacks');
            equal(events[0].name, 'before:row', 'Before callback');
            strictEqual(events[0].grid, ext._impl, 'Callback grid argument');
            equal(events[0].tag, 'TR', 'Row mode passes row');
            equal(events[0].evt, 'click', 'Callback event');
            deepEqual(events[0].selected, [],
                'Before callback sees previous selection');
            equal(events[1].name, 'after:row', 'After callback');
            deepEqual(events[1].selected, [[
                'North', 'Widget', '2', '125.50'
            ]], 'After callback sees selected row');
            equal(row0.getAttribute('aria-selected'), 'true',
                'Selected row aria-selected');
            equal(row0.classList.contains('ezSelectedRow'), true,
                'Selected row class');
            equal(ext.getActiveCell(), row0.cells[1], 'Active cell');
            equal(ext.getActiveRow(), row0, 'Active row');
            deepEqual(ext.getActiveRowValues(),
                ['North', 'Widget', '2', '125.50'], 'Active row values');
            equal(ext._impl.activeRow.classList.contains('ezActiveRow'),
                true, 'Active row class');
            equal(ext.getActiveCell().classList.contains('ezActiveCell'),
                true, 'Active cell class');

            clickCell(row0.cells[2]);
            equal(events.length, 2, 'Same row does not refire callbacks');
            equal(ext.getActiveCell(), row0.cells[2],
                'Active cell updates in same row');

            clickCell(rows[1].cells[0]);
            equal(events.length, 4, 'New row fires callbacks');
            deepEqual(events[2].selected, [[
                'North', 'Widget', '2', '125.50'
            ]], 'Before callback sees previous row');
            deepEqual(events[3].selected, [[
                'North', 'Gadget', '3', '240.25'
            ]], 'After callback sees new row');
            equal(row0.getAttribute('aria-selected'), 'false',
                'Previous row deselected');
            equal(row0.classList.contains('ezSelectedRow'), false,
                'Previous row class removed');
            equal(rows[1].getAttribute('aria-selected'), 'true',
                'New row selected');

            var interactive = ['A', 'BUTTON', 'INPUT', 'SELECT',
                'TEXTAREA', 'LABEL', 'OPTION'];
            interactive.forEach(function(name) {
                var child = document.createElement(name);
                if (name === 'A') {
                    child.setAttribute('href', '#');
                }
                rows[1].cells[1].appendChild(child);
                var before = events.length;
                child.dispatchEvent(new MouseEvent('click', {
                    bubbles: true,
                    cancelable: true
                }));
                equal(events.length, before,
                    name + ' click does not select');
                child.parentNode.removeChild(child);
            });
            var tabStop = document.createElement('span');
            tabStop.setAttribute('tabindex', '0');
            rows[1].cells[1].appendChild(tabStop);
            clickCell(tabStop);
            equal(ext.getActiveCell(), rows[1].cells[0],
                'tabindex=0 child blocks selection');
            tabStop.parentNode.removeChild(tabStop);
            var passThrough = document.createElement('span');
            passThrough.setAttribute('tabindex', '-1');
            rows[1].cells[1].appendChild(passThrough);
            clickCell(passThrough);
            equal(ext.getActiveCell(), rows[1].cells[1],
                'tabindex=-1 child passes through');
            passThrough.parentNode.removeChild(passThrough);

            clickCell(table.tHead.rows[1].cells[0]);
            equal(ext.getActiveCell(), rows[1].cells[1],
                'Header click ignored');
            clickCell(table.tHead.rows[0].cells[0]);
            equal(ext.getActiveCell(), rows[1].cells[1],
                'Filter click ignored');

            ext.enabled = false;
            var beforeDisabled = events.length;
            clickCell(row0.cells[0]);
            equal(events.length, beforeDisabled,
                'Disabled grid ignores row clicks');
            ext.enabled = true;

            var cell = row0.cells[1];
            cell.focus();
            var evt = pressKey(cell, 'Enter');
            equal(evt.defaultPrevented, true, 'Enter prevented');
            equal(events.length, 7,
                'Enter fires row selection and validation');
            equal(events[4].name, 'before:row', 'Enter before row callback');
            equal(events[5].name, 'after:row', 'Enter after row callback');
            equal(events[6].name, 'validate', 'Enter validates row');
            equal(events[6].key, 'Enter', 'Validate event key');
            equal(ext.getSelectedRows()[0], row0, 'Enter selects row');
            evt = pressKey(ext.getActiveCell(), 'Enter', { repeat: true });
            equal(evt.defaultPrevented, false, 'Repeated Enter ignored');
            equal(events.length, 7, 'Repeated Enter no callbacks');

            var beforeSpace = events.length;
            evt = pressKey(rows[1].cells[1], ' ');
            equal(evt.defaultPrevented, true, 'Space prevented');
            deepEqual(events.slice(beforeSpace).map(function(item) {
                return item.name;
            }), ['before:row', 'after:row'],
            'Space selects without validation');
            equal(ext.getSelectedRows()[0], rows[1], 'Space selects row');

            var beforeF2 = events.length;
            evt = pressKey(rows[1].cells[1], 'F2');
            equal(evt.defaultPrevented, true, 'F2 prevented');
            equal(events.length, beforeF2, 'F2 has no callbacks');
            equal(rows[1].cells[1].querySelector('input'), null,
                'F2 does not edit when disabled');
            evt = pressKey(rows[1].cells[1], 'Enter', { shiftKey: true });
            equal(evt.defaultPrevented, false, 'Shift+Enter ignored');
            evt = pressKey(rows[1].cells[1], 'Enter', { ctrlKey: true });
            equal(evt.defaultPrevented, false, 'Ctrl+Enter ignored');
            evt = pressKey(rows[1].cells[1], 'ArrowDown', { altKey: true });
            equal(evt.defaultPrevented, false, 'Alt key ignored');

            var beforeDbl = events.length;
            evt = clickCell(row0.cells[1], 'dblclick');
            equal(evt.defaultPrevented, false,
                'Non-editable dblclick not cancelled');
            equal(events.length, beforeDbl + 3,
                'Dblclick selects/validates row');
            equal(events[events.length - 3].name, 'before:row',
                'Dblclick before row callback');
            equal(events[events.length - 2].name, 'after:row',
                'Dblclick after row callback');
            equal(events[events.length - 1].name, 'validate',
                'Dblclick validates row');
            equal(events[events.length - 1].evt, 'dblclick',
                'Dblclick event type');
            equal(row0.cells[1].querySelector('input'), null,
                'Dblclick does not edit when disabled');
            deepEqual(ext._impl.getRowValues(null), [],
                'Null row values empty');
            deepEqual(ext._impl.Selection.GetRowValues(rows[1]),
                ['North', 'Gadget', '3', '240.25'],
                'Facade GetRowValues');

            tf.destroy();
            start();
        });
    });

asyncTest('cell selection, facade helpers and paired deselection',
    function() {
        var events = [];
        var record = function(name) {
            return function(grid, element, evt) {
                events.push({
                    name: name,
                    element: element,
                    evt: evt
                });
            };
        };
        setupGrid('ag-cell', {
            grid: {
                selection: true,
                default_selection: 'cell',
                active_row_css: 'custom-active-row',
                selected_row_css: 'custom-selected-row',
                active_cell_css: 'custom-active-cell',
                selected_cell_css: 'custom-selected-cell',
                on_before_selected_cell: record('before:cell'),
                on_after_selected_cell: record('after:cell')
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var row0 = rows[0];
            var selection = ext._impl.Selection;

            equal(ext.getActiveCell(), row0.cells[0], 'Initial active cell');
            equal(ext.getActiveCell().classList.contains(
                'custom-active-cell'), true, 'Custom active cell class');
            equal(ext._impl.activeRow.classList.contains(
                'custom-active-row'), true, 'Custom active row class');
            deepEqual(selection.GetRowValues(null), [],
                'Facade null row values');
            deepEqual(selection.GetRowValues(row0),
                ['North', 'Widget', '2', '125.50'],
                'Facade row values');
            deepEqual(selection.GetActiveRowValues(),
                ['North', 'Widget', '2', '125.50'],
                'Facade active row values');
            equal(selection.activeRow, row0, 'Facade activeRow getter');
            equal(selection.activeCell, row0.cells[0],
                'Facade activeCell getter');
            deepEqual(selection.selectedRows, [],
                'Facade selectedRows getter');
            equal(Object.keys(selection).indexOf('activeRow') !== -1, true,
                'Facade getter enumerable');
            equal(selection.GetActiveRow(), row0, 'Facade active row');
            equal(selection.GetActiveCell(), row0.cells[0],
                'Facade active cell');
            equal(selection.GetSelectedRows().length, 0,
                'Facade empty selected rows');
            equal(selection.GetSelectedValues().length, 0,
                'Facade empty selected values');

            clickCell(row0.cells[1]);
            equal(events.length, 2, 'Cell callbacks fired');
            equal(events[0].name, 'before:cell', 'Before cell callback');
            equal(events[0].element, row0.cells[1],
                'Cell callback receives cell');
            equal(events[1].name, 'after:cell', 'After cell callback');
            equal(row0.cells[1].getAttribute('aria-selected'), 'true',
                'Selected cell aria-selected');
            equal(row0.cells[1].classList.contains(
                'custom-selected-cell'), true, 'Custom selected cell class');
            equal(row0.getAttribute('aria-selected'), null,
                'Cell mode leaves row aria-selected absent');
            equal(selection.IsRowSelected(row0), true,
                'Cell selection reports row selected');
            equal(selection.IsCellSelected(row0.cells[1]), true,
                'Selected cell reported');
            equal(selection.IsCellSelected(row0.cells[0]), false,
                'Other cell not selected');
            equal(selection.IsRowSelected(rows[1]), false,
                'Other row not selected');
            equal(selection.IsRowSelected(null), false,
                'Null row not selected');
            equal(selection.IsCellSelected(null), false,
                'Null cell not selected');
            deepEqual(selection.GetSelectedRows(), [row0],
                'Facade selected rows from cell');
            deepEqual(selection.GetSelectedValues(), [[
                'North', 'Widget', '2', '125.50'
            ]], 'Facade selected values');
            deepEqual(selection.selectedRows, [row0],
                'Selected rows getter');

            selection.SelectRowByIndex(rows[1].rowIndex);
            equal(ext.getActiveCell(), rows[1].cells[0],
                'SelectRowByIndex selects first cell');
            equal(row0.cells[1].getAttribute('aria-selected'), 'false',
                'Previous cell deselected');
            equal(row0.cells[1].classList.contains(
                'custom-selected-cell'), false,
            'Previous cell class removed');
            equal(rows[1].cells[0].getAttribute('aria-selected'), 'true',
                'Index-selected cell aria');
            deepEqual(selection.GetSelectedRows(), [rows[1]],
                'Selected row updated');

            selection.SelectRowsByIndexes([rows[0].rowIndex,
                rows[2].rowIndex]);
            equal(ext.getActiveCell(), rows[2].cells[0],
                'Last index wins in single selection');
            deepEqual(selection.GetSelectedRows(), [rows[2]],
                'Only last row selected');

            selection.SelectRow(rows[1]);
            equal(ext.getActiveCell(), rows[1].cells[0],
                'SelectRow element selects first cell');
            selection.SelectRow(null);
            selection.SelectRow('invalid');
            selection.SelectRowByIndex(999);
            selection.SelectRowByIndex(1);
            equal(ext.getActiveCell(), rows[1].cells[0],
                'Invalid row selections are no-ops');

            selection.SelectCell(rows[2].cells[2]);
            equal(ext.getActiveCell(), rows[2].cells[2],
                'SelectCell element');
            selection.SelectCell(3);
            equal(ext.getActiveCell(), rows[2].cells[3],
                'SelectCell numeric column');
            selection.SelectCell(null);
            equal(ext.getActiveCell(), rows[2].cells[3],
                'Null cell selection ignored');

            selection.SelectRowByIndex(rows[1].rowIndex);
            selection.DeselectRow(rows[1]);
            equal(rows[1].cells[0].getAttribute('aria-selected'), 'false',
                'DeselectRow clears paired cell aria');
            equal(rows[1].cells[0].classList.contains(
                'custom-selected-cell'), false,
            'DeselectRow clears paired cell class');
            equal(selection.GetSelectedRows().length, 0,
                'DeselectRow clears selected state');
            selection.DeselectRow(null);
            selection.DeselectRow(rows[0]);

            selection.SelectCell(rows[1].cells[2]);
            selection.DeselectCell(rows[1].cells[0]);
            equal(ext.getActiveCell(), rows[1].cells[2],
                'Deselect unmatched cell no-op');
            equal(selection.IsCellSelected(rows[1].cells[2]), true,
                'Selected cell retained');
            selection.DeselectCell(rows[1].cells[2]);
            equal(selection.IsCellSelected(rows[1].cells[2]), false,
                'DeselectCell clears cell');
            equal(rows[1].cells[2].getAttribute('aria-selected'), 'false',
                'Deselected cell aria-selected');
            equal(rows[1].cells[2].classList.contains(
                'custom-selected-cell'), false,
            'Deselected cell class removed');
            equal(selection.GetSelectedRows().length, 0,
                'Paired row state empty');
            selection.DeselectCell(null);

            selection.SelectRowByIndex(rows[0].rowIndex);
            selection.ClearSelections();
            equal(selection.GetSelectedRows().length, 0,
                'ClearSelections clears state');
            equal(selection.IsCellSelected(row0.cells[0]), false,
                'ClearSelections clears selected cell');

            ext.selection = false;
            equal(ext.selection, false, 'Selection disabled');
            clickCell(row0.cells[1]);
            equal(selection.GetSelectedRows().length, 0,
                'Click ignored when selection off');
            selection.SelectRowByIndex(rows[2].rowIndex);
            equal(selection.GetSelectedRows().length, 0,
                'Programmatic selection ignored when off');
            selection.Set();
            equal(ext.selection, true, 'Facade Set enables selection');
            equal(row0.cells[0].getAttribute('aria-selected'), 'false',
                'Set decorates cell aria state');
            clickCell(row0.cells[1]);
            equal(selection.IsCellSelected(row0.cells[1]), true,
                'Click selects after Set');
            selection.Remove();
            equal(ext.selection, false, 'Facade Remove disables selection');
            equal(selection.GetSelectedRows().length, 0,
                'Remove clears selection');
            equal(row0.cells[1].getAttribute('aria-selected'), null,
                'Remove clears all cell aria attributes');
            equal(table.tBodies[0].querySelector(
                '[aria-selected]'), null,
            'No aria-selected attributes remain');

            tf.destroy();
            start();
        });
    });

asyncTest('both selection pairs row and cell state and facade removal',
    function() {
        var events = [];
        var record = function(name) {
            return function() {
                events.push(name);
            };
        };
        setupGrid('ag-both', {
            grid: {
                selection: true,
                default_selection: 'both',
                on_before_selected_cell: record('before:cell'),
                on_after_selected_cell: record('after:cell')
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var selection = ext._impl.Selection;
            var row0 = rows[0];
            var cell = row0.cells[1];

            clickCell(cell);
            deepEqual(events, ['before:cell', 'after:cell'],
                'Both mode fires cell callbacks');
            equal(row0.getAttribute('aria-selected'), 'true',
                'Row aria-selected in both mode');
            equal(cell.getAttribute('aria-selected'), 'true',
                'Cell aria-selected in both mode');
            equal(row0.classList.contains('ezSelectedRow'), true,
                'Row class in both mode');
            equal(cell.classList.contains('ezETSelectedCell'), true,
                'Cell class in both mode');
            equal(selection.IsRowSelected(row0), true,
                'Row reported selected');
            equal(selection.IsCellSelected(cell), true,
                'Cell reported selected');
            deepEqual(selection.GetSelectedValues(), [[
                'North', 'Widget', '2', '125.50'
            ]], 'Both mode selected values');

            selection.Remove();
            equal(ext.selection, false, 'Remove disables selection');
            equal(selection.GetSelectedRows().length, 0,
                'Remove clears selected rows');
            equal(row0.getAttribute('aria-selected'), null,
                'Remove clears row aria');
            equal(cell.getAttribute('aria-selected'), null,
                'Remove clears cell aria');
            equal(row0.classList.contains('ezSelectedRow'), false,
                'Remove clears row class');
            equal(cell.classList.contains('ezETSelectedCell'), false,
                'Remove clears cell class');

            selection.Set();
            equal(ext.selection, true, 'Set enables selection');
            equal(row0.getAttribute('aria-selected'), 'false',
                'Set decorates row aria false');
            equal(cell.getAttribute('aria-selected'), 'false',
                'Set decorates cell aria false');
            clickCell(cell);
            equal(row0.getAttribute('aria-selected'), 'true',
                'Reselected row in both mode');
            equal(cell.getAttribute('aria-selected'), 'true',
                'Reselected cell in both mode');

            selection.DeselectCell(cell);
            equal(row0.getAttribute('aria-selected'), 'false',
                'DeselectCell clears paired row aria');
            equal(row0.classList.contains('ezSelectedRow'), false,
                'DeselectCell clears paired row class');
            equal(cell.getAttribute('aria-selected'), 'false',
                'DeselectCell clears cell aria');
            equal(selection.GetSelectedRows().length, 0,
                'Paired selection cleared');

            clickCell(cell);
            selection.DeselectRow(row0);
            equal(row0.getAttribute('aria-selected'), 'false',
                'DeselectRow clears row aria');
            equal(cell.getAttribute('aria-selected'), 'false',
                'DeselectRow clears paired cell aria');
            equal(cell.classList.contains('ezETSelectedCell'), false,
                'DeselectRow clears paired cell class');
            equal(selection.GetSelectedRows().length, 0,
                'DeselectRow clears selected state');

            ext.selectRow(rows[1].rowIndex);
            equal(rows[1].getAttribute('aria-selected'), 'true',
                'Wrapper selectRow selects row in both mode');
            equal(rows[1].cells[0].getAttribute('aria-selected'), 'true',
                'Wrapper selectRow selects first cell');
            ext.clearSelections();
            equal(selection.GetSelectedRows().length, 0,
                'Wrapper clearSelections clears both state');
            ext.selectCell(rows[2].cells[1]);
            equal(rows[2].getAttribute('aria-selected'), 'true',
                'Wrapper selectCell selects row in both mode');
            equal(rows[2].cells[1].getAttribute('aria-selected'), 'true',
                'Wrapper selectCell selects target cell');

            tf.destroy();
            start();
        });
    });

asyncTest('multiple selection model supports Ctrl toggle and Shift range',
    function() {
        setupGrid('ag-multiple', {
            grid: {
                selection: true,
                default_selection: 'row',
                selection_model: 'multiple'
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var click = function(cell, opts) {
                cell.dispatchEvent(new MouseEvent('click', Object.assign({
                    bubbles: true,
                    cancelable: true
                }, opts || {})));
            };
            var selected = function() {
                return ext.getSelectedRows().map(function(row) {
                    return Array.prototype.indexOf.call(rows, row);
                });
            };

            equal(ext.selectionModel, 'multiple',
                'Config selects multiple model');
            equal(ext._impl.selectionModel, 'multiple', 'Native model');
            equal(table.getAttribute('aria-multiselectable'), 'true',
                'aria-multiselectable set');

            click(rows[0].cells[0]);
            deepEqual(selected(), [0], 'Plain click selects one row');
            click(rows[2].cells[1], { ctrlKey: true });
            deepEqual(selected(), [0, 2], 'Ctrl+click adds row');
            equal(rows[2].getAttribute('aria-selected'), 'true',
                'Ctrl+click sets aria-selected true');
            click(rows[0].cells[0], { ctrlKey: true });
            deepEqual(selected(), [2], 'Ctrl+click toggles row off');
            equal(rows[0].getAttribute('aria-selected'), 'false',
                'Toggled row aria-selected false');
            click(rows[0].cells[0]);
            deepEqual(selected(), [0], 'Plain click replaces selection');
            click(rows[2].cells[1], { shiftKey: true });
            deepEqual(selected(), [0, 1, 2], 'Shift+click selects range');
            equal(rows[1].getAttribute('aria-selected'), 'true',
                'Range row aria-selected true');
            equal(rows[3].getAttribute('aria-selected'), 'false',
                'Out-of-range row aria-selected false');
            equal(ext.getSelectedValues().length, 3,
                'Selected values include range');
            var selection = ext._impl.Selection;
            equal(selection.IsRowSelected(rows[1]), true,
                'IsRowSelected true for range row');
            equal(selection.IsRowSelected(rows[3]), false,
                'IsRowSelected false outside range');
            equal(selection.selectedRows.length, 3,
                'Selection facade reports all selected rows');

            var activeCell = ext.getActiveCell();
            pressKey(activeCell, 'Enter');
            deepEqual(selected(), [0, 1, 2],
                'Enter preserves multiple selection');
            pressKey(activeCell, ' ');
            deepEqual(selected(), [0, 1, 2],
                'Space preserves multiple selection');
            pressKey(activeCell, 'ArrowDown');
            deepEqual(selected(), [0, 1, 2],
                'Arrow keys preserve multiple selection');
            equal(ext.getActiveCell(), rows[3].cells[1],
                'Arrow keys move the active cell');

            selection.DeselectRow(rows[1]);
            deepEqual(selected(), [0, 2], 'deselectRow removes one row');
            ext.clearSelections();
            deepEqual(selected(), [], 'clearSelections clears rows');
            equal(ext.getSelectedRows().length, 0,
                'No rows selected after clear');

            ext.selectionModel = 'single';
            equal(ext._impl.selectionModel, 'single',
                'Setter switches to single');
            equal(table.getAttribute('aria-multiselectable'), null,
                'aria-multiselectable removed in single model');
            click(rows[0].cells[0]);
            click(rows[1].cells[0]);
            deepEqual(selected(), [1], 'Single model replaces selection');

            ext.selectionModel = 'multiple';
            deepEqual(selected(), [1], 'Existing row kept in multiple');
            equal(table.getAttribute('aria-multiselectable'), 'true',
                'aria-multiselectable restored at runtime');
            click(rows[2].cells[0], { ctrlKey: true });
            deepEqual(selected(), [1, 2],
                'Runtime multiple allows adding rows');
            ext.selectionModel = 'single';
            deepEqual(selected(), [2], 'Trimming keeps last selected row');
            equal(rows[1].getAttribute('aria-selected'), 'false',
                'Trimmed row aria-selected false');
            equal(table.querySelectorAll(
                'tbody tr[aria-selected="true"]').length, 1,
            'Only one row stays selected after trim');

            tf.destroy();
            start();
        });
    });

asyncTest('multiple both selection keeps one cell and trims visible',
    function() {
        setupGrid('ag-multiple-both', {
            config: { paging: { length: 3 } },
            grid: {
                selection: true,
                default_selection: 'both',
                selection_model: 'multiple'
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var paging = tf.feature('paging');
            var click = function(cell, opts) {
                cell.dispatchEvent(new MouseEvent('click', Object.assign({
                    bubbles: true,
                    cancelable: true
                }, opts || {})));
            };

            click(rows[0].cells[0]);
            click(rows[2].cells[1], { ctrlKey: true });
            equal(ext.getSelectedRows().length, 2,
                'Several rows selected');
            equal(ext._impl.selectedCells.length, 1,
                'Only one cell selected');
            equal(table.querySelectorAll(
                'tbody tr[aria-selected="true"]').length, 2,
            'Selected rows keep aria-selected');
            equal(table.querySelectorAll(
                'tbody td[aria-selected="true"]').length, 1,
            'Only one cell has aria-selected true');
            equal(table.querySelectorAll('.ezETSelectedCell').length, 1,
                'Only one cell has selected-cell class');
            equal(rows[0].cells[0].getAttribute('aria-selected'), 'false',
                'Previous cell selection cleared');
            equal(rows[2].cells[1].getAttribute('aria-selected'), 'true',
                'Clicked cell selected');

            ext.clearSelections();
            click(rows[0].cells[0]);
            paging.changePage(1);
            click(rows[3].cells[0], { ctrlKey: true });
            paging.changePage(0);
            equal(ext.getSelectedRows().length, 2,
                'Selections from both pages persist');
            ext.selectionModel = 'single';
            deepEqual(ext.getSelectedRows(), [rows[0]],
                'Trim keeps the visible row');
            equal(rows[3].getAttribute('aria-selected'), 'false',
                'Hidden row selection cleared');
            equal(rows[0].getAttribute('aria-selected'), 'true',
                'Visible row keeps aria-selected');
            equal(rows[3].cells[0].getAttribute('aria-selected'), 'false',
                'Hidden cell selection cleared');
            equal(rows[0].cells[0].getAttribute('aria-selected'), 'true',
                'Visible row cell selected for both mode');

            ext.selectionModel = 'multiple';
            ext.clearSelections();
            click(rows[2].cells[0]);
            click(rows[0].cells[0], { shiftKey: true });
            equal(ext.getSelectedRows().length, 3,
                'Upward Shift+click selects row range');
            equal(rows[0].cells[0].getAttribute('aria-selected'), 'true',
                'Upward range cell in clicked row selected');
            ext.selectionModel = 'single';
            deepEqual(ext.getSelectedRows(), [rows[0]],
                'Trim keeps clicked row paired with selected cell');
            equal(ext._impl.selectedCells[0], rows[0].cells[0],
                'Trimmed cell belongs to selected row');
            equal(ext._impl.isRowSelected(rows[2]), false,
                'Unselected range row cleared');

            tf.destroy();
            start();
        });
    });

asyncTest('toggle and reset restore selection and editing state',
    function() {
        setupGrid('ag-toggle', {
            grid: {
                selection: true,
                editable: true,
                default_selection: 'row'
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var rows = tf.dom().tBodies[0].rows;
            var row0 = rows[0];
            var row1 = rows[1];

            clickCell(row0.cells[0]);
            ext.editCell(row0.cells[1]);
            ok(ext._impl.editing, 'Inline editor active');
            equal(row0.cells[1].querySelector('input').nodeName, 'INPUT',
                'Default editor inserted');

            ext.toggle();
            equal(ext.selection, false, 'Toggle disables selection');
            equal(ext.editable, false, 'Toggle disables editing');
            equal(ext._impl.editing, null, 'Toggle cancels editing');
            equal(row0.cells[1].textContent, 'Widget',
                'Cancelled edit restores content');
            equal(row0.getAttribute('aria-selected'), null,
                'Toggle off removes row aria-selected');
            equal(row0.classList.contains('ezSelectedRow'), false,
                'Toggle off removes selected class');
            equal(ext.getSelectedRows().length, 0,
                'Toggle off clears selected rows');

            ext.toggle();
            equal(ext.selection, true, 'Toggle enables selection');
            equal(ext.editable, true, 'Toggle enables editing');
            equal(row0.getAttribute('aria-selected'), 'false',
                'Toggle on decorates row aria');
            clickCell(row0.cells[0]);
            equal(row0.getAttribute('aria-selected'), 'true',
                'Selection works after toggle on');

            ext.editCell(row1.cells[1]);
            ok(ext._impl.editing, 'Second edit active');
            ext.selection = false;
            ext.editable = false;
            equal(ext.selection, false, 'Direct selection setter');
            equal(ext.editable, false, 'Direct editable setter');
            ext.reset();
            equal(ext.selection, true, 'Reset restores selection');
            equal(ext.editable, true, 'Reset restores editing');
            equal(ext._impl.editing, null, 'Reset cancels editing');
            equal(row1.cells[1].textContent, 'Gadget',
                'Reset restores edited cell');
            equal(row0.getAttribute('aria-selected'), 'false',
                'Reset clears selected row');
            equal(row0.classList.contains('ezSelectedRow'), false,
                'Reset removes selected class');

            clickCell(row0.cells[0]);
            ext.editCell(row0.cells[1]);
            ext.reset();
            equal(ext._impl.editing, null, 'Reset cancels second edit');
            equal(row0.getAttribute('aria-selected'), 'false',
                'Reset clears second selection');
            equal(ext.getSelectedRows().length, 0,
                'Reset leaves no selected row');

            tf.destroy();
            start();
        });
    });

asyncTest('reset clears toggled flags when configured off', function() {
    setupGrid('ag-reset-off', {
        grid: {
            selection: false,
            editable: false,
            default_selection: 'invalid',
            cell_editors: {}
        }
    }, function(tf, ext) {
        if (!ext) {
            ok(false, 'Grid initialized');
            start();
            return;
        }
        var rows = tf.dom().tBodies[0].rows;
        equal(ext.defaultSelection, 'row',
            'Invalid selection mode falls back to row');
        equal(ext.selection, false, 'Initial selection off');
        equal(ext.editable, false, 'Initial editable off');
        equal(tf.dom().querySelector('.ezActiveRow, .ezActiveCell'), null,
            'Disabled selection omits active classes');
        ext.editCell(rows[0].cells[0]);
        equal(ext._impl.editing, null, 'Disabled editor does nothing');

        ext.toggle();
        equal(ext.selection, true, 'Toggled selection on');
        equal(ext.editable, true, 'Toggled editable on');
        equal(rows[0].getAttribute('aria-selected'), 'false',
            'Toggled selection decorates rows');
        ext.editCell(rows[0].cells[0]);
        ok(ext._impl.editing, 'Toggled editing active');
        var editor = ext._impl.editing.editor;
        editor.value = 'changed';
        ext.reset();
        equal(ext.selection, false, 'Reset restores selection off');
        equal(ext.editable, false, 'Reset restores editable off');
        equal(ext._impl.editing, null, 'Reset cancels editor');
        equal(rows[0].cells[0].textContent, 'North',
            'Reset restored original cell');
        equal(rows[0].getAttribute('aria-selected'), null,
            'Reset removes decorated row aria');
        equal(tf.dom().tBodies[0].querySelector(
            '[aria-selected]'), null,
        'Reset removes all row/cell aria');
        equal(tf.dom().querySelector('.ezActiveRow, .ezActiveCell'), null,
            'Reset removes active classes when selection is off');
        ext.editCell(rows[0].cells[0]);
        equal(ext._impl.editing, null,
            'Disabled editor stays inactive after reset');

        tf.destroy();
        start();
    });
});

module('Inline editing');

asyncTest('inline editors support types, attributes, commit and cancel',
    function() {
        var edits = [];
        var validated = [];
        setupGrid('ag-edit', {
            html: AG_EDITOR_HTML,
            config: { col_1: 'select' },
            grid: {
                selection: true,
                default_selection: 'cell',
                editable: true,
                cell_editors: [
                    {
                        type: 'textarea',
                        attributes: [
                            ['maxlength', '20'],
                            ['data-role', 'note'],
                            ['invalid']
                        ]
                    },
                    {
                        type: 'select',
                        attributes: {
                            'data-select': 'yes',
                            'aria-label': 'Choose product'
                        }
                    },
                    { type: 'number' },
                    null
                ],
                on_validate_row: function(grid, row, evt) {
                    validated.push(evt && evt.type);
                }
            },
            afterInit: function(tf) {
                tf.emitter.on(['cell-edited'], function(tfArg, cell,
                    oldValue, newValue, grid) {
                    edits.push({
                        tf: tfArg,
                        cell: cell,
                        oldValue: oldValue,
                        newValue: newValue,
                        grid: grid
                    });
                });
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var table = tf.dom();
            var rows = table.tBodies[0].rows;
            var cell0 = rows[0].cells[0];
            var cell1 = rows[0].cells[1];
            var cell2 = rows[0].cells[2];
            var cell3 = rows[0].cells[3];
            var before = table.parentNode.insertBefore(
                document.createElement('button'), table);

            ext.editCell(cell0);
            var textarea = cell0.firstChild;
            equal(textarea.nodeName, 'TEXTAREA', 'Textarea editor');
            equal(textarea.className, 'ezTextareaEditor',
                'Textarea editor class');
            equal(textarea.getAttribute('maxlength'), '20',
                'Array attribute applied');
            equal(textarea.getAttribute('data-role'), 'note',
                'Second array attribute applied');
            equal(textarea.getAttribute('invalid'), null,
                'Short attribute entry skipped');
            equal(textarea.getAttribute('aria-label'), 'Edit Region',
                'Editor label from header');
            equal(textarea.value, 'North', 'Editor initial value');
            textarea.value = 'changed';
            pressKey(textarea, 'Escape');
            equal(ext._impl.editing, null, 'Escape cancels editing');
            ok(cell0.querySelector('strong'), 'Original markup restored');
            equal(cell0.textContent, 'North', 'Original text restored');
            equal(edits.length, 0, 'Cancel emits no cell-edited');
            equal(ext.getActiveCell(), cell0, 'Active cell retained');
            equal(document.activeElement, cell0, 'Focus returns to cell');

            pressKey(cell0, 'Enter');
            equal(validated.length, 1, 'Enter validates editable cell');
            equal(validated[0], 'keydown', 'Validation event type');
            var handler = ext._impl.editing;
            ok(handler, 'Enter starts editing');
            equal(handler.editor.nodeName, 'TEXTAREA',
                'Enter opens textarea');
            handler.editor.value = 'North 2';
            pressKey(handler.editor, 'Enter');
            ok(ext._impl.editing, 'Plain Enter in textarea keeps editing');
            equal(cell0.querySelector('textarea').value, 'North 2',
                'Textarea value retained');
            pressKey(handler.editor, 'Enter', { ctrlKey: true });
            equal(ext._impl.editing, null, 'Ctrl+Enter commits textarea');
            equal(cell0.textContent, 'North 2', 'Committed text');
            equal(cell0.classList.contains('ezModifiedCell'), true,
                'Modified cell class');
            equal(edits.length, 1, 'Commit emitted cell-edited');
            equal(edits[0].oldValue, 'North', 'Event old value');
            equal(edits[0].newValue, 'North 2', 'Event new value');
            equal(edits[0].cell, cell0, 'Event cell');
            strictEqual(edits[0].grid, ext._impl, 'Event grid');
            equal(edits[0].tf, tf, 'Event TableFilter');
            equal(ext.getActiveCell(), cell0, 'Active cell after commit');
            equal(document.activeElement, cell0,
                'Focus returns after commit');

            cell1.focus();
            pressKey(cell1, 'F2');
            var select = cell1.firstChild;
            equal(select.nodeName, 'SELECT', 'Select editor');
            equal(select.className, 'ezSelectEditor', 'Select class');
            equal(select.getAttribute('data-select'), 'yes',
                'Object editor attribute');
            equal(select.getAttribute('aria-label'), 'Choose product',
                'Configured aria-label preserved');
            ok(Array.prototype.some.call(select.options, function(option) {
                return option.value === 'Gadget';
            }), 'Select editor copies column filter options');
            select.value = 'Gadget';
            pressKey(select, 'Tab');
            equal(ext._impl.editing, null, 'Tab commits editor');
            equal(cell1.textContent, 'Gadget', 'Tab committed value');
            equal(ext.getActiveCell(), cell2, 'Tab moves to next cell');
            equal(document.activeElement, cell2, 'Focus moves with Tab');
            equal(edits.length, 2, 'Tab emitted cell-edited');

            pressKey(cell2, 'F2');
            var number = cell2.firstChild;
            equal(number.nodeName, 'INPUT', 'Number editor input');
            equal(number.type, 'number', 'Configured input type');
            equal(number.className, 'ezInputEditor', 'Input editor class');
            equal(number.value, '2', 'Input editor value');
            number.value = '9';
            number.blur();
            equal(ext._impl.editing, null, 'Blur commits editor');
            equal(cell2.textContent, '9', 'Blur committed value');
            equal(ext.getActiveCell(), cell2, 'Active cell stays after blur');
            equal(cell2.classList.contains('ezActiveCell'), true,
                'Active cell class restored after blur');

            cell3.focus();
            var dbl = clickCell(cell3, 'dblclick');
            equal(dbl.defaultPrevented, true, 'Editable dblclick cancelled');
            var input = cell3.firstChild;
            equal(input.nodeName, 'INPUT', 'Default editor input');
            equal(input.value, 'hello', 'Default editor value');
            equal(input.getAttribute('aria-label'), 'Edit Note',
                'Default editor label');
            pressKey(input, 'Enter');
            equal(ext._impl.editing, null, 'Enter commits unchanged input');
            equal(edits.length, 3, 'Unchanged commit emits no edit event');
            equal(cell3.textContent, 'hello', 'Unchanged value preserved');
            equal(cell3.classList.contains('ezModifiedCell'), false,
                'Unchanged cell not marked modified');
            equal(ext.getActiveCell(), cell3, 'Active cell after edit');

            ext.editCell(cell0);
            ext._impl.editing.editor.value = 'direct commit';
            ext.commitEdit();
            equal(cell0.textContent, 'direct commit', 'Direct commit');
            ext.editCell(cell1);
            ext._impl.editing.editor.value = 'cancel me';
            ext.cancelEdit();
            equal(cell1.textContent, 'Gadget', 'Direct cancel restores');
            ext.commitEdit();
            ext.cancelEdit();

            ext.editCell();
            ok(ext._impl.editing, 'Edit active cell when no cell passed');
            ext.toggle();
            equal(ext._impl.editing, null, 'Toggle cancels active edit');

            ext.editable = true;
            cell0.focus();
            var beforeSpace = validated.length;
            var spaceEvt = pressKey(cell0, ' ');
            equal(spaceEvt.defaultPrevented, true, 'Space prevented');
            ok(ext._impl.editing, 'Space starts editing editable cell');
            equal(ext._impl.editing.editor.nodeName, 'TEXTAREA',
                'Space opens configured editor');
            equal(validated.length, beforeSpace,
                'Space editing does not validate');
            pressKey(ext._impl.editing.editor, 'Escape');
            equal(ext._impl.editing, null, 'Space editor cancelled');
            equal(ext.getActiveCell(), cell0, 'Space keeps active cell');

            ext._impl._startEdit(cell3);
            pressKey(cell3.firstChild, 'Tab');
            equal(ext._impl.editing, null, 'Tab at last cell commits');
            equal(ext.getActiveCell(), rows[1].cells[0],
                'Tab at last cell wraps to next row');
            equal(document.activeElement, rows[1].cells[0],
                'Focus wraps to next row start');
            ext.editCell(cell0);
            pressKey(cell0.firstChild, 'Tab', { shiftKey: true });
            equal(ext._impl.editing, null, 'Shift+Tab at first commits');
            equal(ext.getActiveCell(), cell0,
                'Shift+Tab at first cell keeps active cell');
            equal(document.activeElement, before,
                'Shift+Tab at first cell leaves grid');

            equal(ext._impl._editorLabel(99), 'Edit cell',
                'Editor label fallback for missing header');
            ext._impl._handleEditorKeyDown({});
            ok(true, 'Editor key handler without editor is safe');

            ext.editCell(tableNull(tf));
            equal(ext._impl.editing, null, 'Hidden header edit ignored');

            tf.destroy();
            start();
        });
    });

function tableNull(tf) {
    return tf.dom().tHead.rows[1].cells[0];
}

asyncTest('select editor supports options, shadow filter and fallbacks',
    function() {
        setupGrid('ag-select-editor', {
            html: AG_EDITOR_HTML,
            grid: {
                selection: true,
                default_selection: 'cell',
                editable: true,
                cell_editors: [{}, { type: 'select' }]
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var rows = tf.dom().tBodies[0].rows;
            var cell = rows[0].cells[1];
            var originalGetFilter = tf.getFilterElement;
            cell.textContent = 'Custom';

            var filters = [
                {
                    nodeName: 'SELECT',
                    options: [
                        { value: '', textContent: '' },
                        { value: 'a', textContent: 'Alpha' },
                        { value: 'a', textContent: 'Alpha duplicate' },
                        { value: 'b', textContent: 'Beta' }
                    ]
                },
                {
                    nodeName: 'DIV',
                    shadowRoot: {
                        querySelector: function(selector) {
                            equal(selector, 'select',
                                'Shadow filter queries select');
                            return {
                                options: [
                                    { value: 'a', textContent: 'Alpha' },
                                    { value: '', textContent: '' }
                                ]
                            };
                        }
                    }
                },
                null,
                {
                    nodeName: 'DIV',
                    shadowRoot: { querySelector: function() {
                        return null;
                    } }
                }
            ];
            var index = 0;
            tf.getFilterElement = function() {
                return filters[index++];
            };

            ext.editCell(cell);
            var select = cell.firstChild;
            deepEqual(Array.prototype.map.call(select.options,
                function(option) {
                    return [option.value, option.textContent];
                }), [
                ['a', 'Alpha'],
                ['b', 'Beta'],
                ['Custom', 'Custom']
            ], 'Select options deduplicated and custom value appended');
            equal(select.value, 'Custom', 'Custom value selected');
            ext.cancelEdit();

            cell.textContent = 'a';
            ext.editCell(cell);
            select = cell.firstChild;
            deepEqual(Array.prototype.map.call(select.options,
                function(option) {
                    return option.value;
                }), ['a'], 'Shadow select filter options used');
            equal(select.value, 'a', 'Shadow filter value selected');
            ext.cancelEdit();

            cell.textContent = '7';
            ext.editCell(cell);
            select = cell.firstChild;
            deepEqual(Array.prototype.map.call(select.options,
                function(option) {
                    return option.value;
                }), ['7'], 'Missing filter appends current value');
            ext.cancelEdit();

            cell.textContent = '8';
            ext.editCell(cell);
            select = cell.firstChild;
            deepEqual(Array.prototype.map.call(select.options,
                function(option) {
                    return option.value;
                }), ['8'], 'Empty shadow filter appends current value');
            ext.cancelEdit();

            tf.getFilterElement = originalGetFilter;
            tf.destroy();
            start();
        });
    });

module('Refresh and lifecycle');

asyncTest('filtering, sorting and rows-changed refresh active and ' +
    'selection', function() {
    setupGrid('ag-refresh', {
        grid: { selection: true, default_selection: 'row' }
    }, function(tf, ext) {
        if (!ext) {
            ok(false, 'Grid initialized');
            start();
            return;
        }
        var table = tf.dom();
        var rows = table.tBodies[0].rows;
        var body = table.tBodies[0];

        rows[0].cells[1].focus();
        clickCell(rows[0].cells[1]);
        equal(rows[0].getAttribute('aria-selected'), 'true',
            'Row selected before filtering');
        equal(rows[0].cells[1].classList.contains('ezActiveCell'),
            true, 'Active cell focused');

        tf.setFilterValue(0, 'South');
        tf.filter();
        equal(rows[0].style.display, 'none', 'First row filtered out');
        equal(rows[1].style.display, 'none', 'Second row filtered out');
        equal(rows[2].style.display, '', 'Matching row visible');
        equal(ext.getSelectedRows().length, 0,
            'Hidden selected row pruned');
        equal(rows[0].getAttribute('aria-selected'), 'false',
            'Pruned row aria-selected');
        equal(rows[0].classList.contains('ezSelectedRow'), false,
            'Pruned row class removed');
        equal(ext.getActiveCell(), rows[2].cells[1],
            'Active cell moves to first visible row same column');
        equal(rows[2].cells[1].getAttribute('tabindex'), '0',
            'New active cell tabindex');
        equal(rows[0].cells[1].getAttribute('tabindex'), '-1',
            'Old active cell tabindex');
        equal(document.activeElement, rows[2].cells[1],
            'Focus follows refreshed active cell');

        tf.setFilterValue(0, 'North');
        tf.filter();
        equal(ext.getActiveCell(), rows[0].cells[1],
            'Active cell returns to visible North row');
        equal(document.activeElement, rows[0].cells[1],
            'Focus follows back to North row');

        tf.clearFilters();
        equal(ext.getActiveCell(), rows[0].cells[1],
            'Active cell retained after clearing filters');
        equal(rows[0].style.display, '', 'Rows visible after clear');

        clickCell(rows[1].cells[0]);
        equal(rows[1].getAttribute('aria-selected'), 'true',
            'Second row selected around refresh events');
        var active = ext.getActiveCell();
        tf.emitter.emit('column-sorted', tf, 0, true);
        equal(ext.getActiveCell(), active,
            'Column-sorted refresh keeps active cell');
        equal(rows[1].getAttribute('aria-selected'), 'true',
            'Column-sorted refresh keeps selection');
        tf.setFilterValue(0, 'South');
        tf.filter();
        equal(ext.getSelectedRows().length, 0,
            'Selection pruned after later filter');
        tf.clearFilters();

        var newRow = document.createElement('tr');
        newRow.innerHTML = '<td>East</td><td>Widget</td><td>8</td>' +
            '<td>100</td>';
        body.appendChild(newRow);
        tf.emitter.emit('rows-changed', tf);
        equal(newRow.getAttribute('role'), 'row', 'New row role');
        equal(newRow.cells[0].getAttribute('role'), 'gridcell',
            'New row cell role');
        equal(newRow.getAttribute('aria-selected'), 'false',
            'New row aria-selected');
        equal(newRow.cells[0].getAttribute('tabindex'), '-1',
            'New row cell tabindex');
        clickCell(newRow.cells[0]);
        equal(newRow.getAttribute('aria-selected'), 'true',
            'New row selectable');
        body.removeChild(newRow);
        tf.emitter.emit('rows-changed', tf);
        equal(ext.getSelectedRows().length, 0,
            'Removed selected row pruned');
        equal(ext.getActiveCell(), rows[0].cells[0],
            'Active cell returns to first visible row');
        tf.emitter.emit('after-page-length-change', tf, 3);
        tf.emitter.emit('after-reset-page', tf);
        tf.emitter.emit('after-filtering', tf);
        equal(ext.getActiveCell(), rows[0].cells[0],
            'Page/filter refresh events keep active cell');
        tf.destroy();
        start();
    });
});

asyncTest('filtering prunes hidden cell selection and hidden cells shift ' +
    'active cell', function() {
    setupGrid('ag-cell-refresh', {
        grid: { selection: true, default_selection: 'cell' }
    }, function(tf, ext) {
        if (!ext) {
            ok(false, 'Grid initialized');
            start();
            return;
        }
        var rows = tf.dom().tBodies[0].rows;
        clickCell(rows[0].cells[3]);
        equal(ext.getSelectedRows()[0], rows[0],
            'Cell selection reports row');
        tf.setFilterValue(0, 'South');
        tf.filter();
        equal(ext.getSelectedRows().length, 0,
            'Hidden cell selection pruned');
        equal(rows[0].cells[3].getAttribute('aria-selected'), 'false',
            'Pruned cell aria-selected');
        equal(rows[0].cells[3].classList.contains('ezETSelectedCell'),
            false, 'Pruned cell class removed');
        equal(ext.getActiveCell(), rows[2].cells[3],
            'Active cell moves with hidden cell');
        tf.clearFilters();

        clickCell(rows[0].cells[3]);
        rows[0].cells[3].style.display = 'none';
        tf.emitter.emit('rows-changed', tf);
        equal(ext.getSelectedRows().length, 0,
            'Hidden cell selection pruned');
        equal(ext.getActiveCell(), rows[0].cells[2],
            'Active cell moves to nearest visible cell');
        rows[0].cells[3].style.display = '';
        tf.emitter.emit('rows-changed', tf);
        equal(ext.getActiveCell(), rows[0].cells[2],
            'Active cell remains visible after restoring cell');
        tf.destroy();
        start();
    });
});

asyncTest('destroy restores attributes, classes, listeners and editor',
    function() {
        var html = '<table role="table" aria-label="Original label">' +
            AG_GRID_INNER + '</table>';
        appendFixtureTable('ag-destroy', html);
        var table = document.getElementById('ag-destroy');
        var firstRow = table.tBodies[0].rows[0];
        firstRow.classList.add('ezSelectedRow');
        firstRow.cells[0].setAttribute('tabindex', '5');

        setupGrid('ag-destroy', {
            existingTable: true,
            grid: { selection: true, editable: true }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Grid initialized');
                start();
                return;
            }
            var rows = table.tBodies[0].rows;
            var events = ['after-filtering', 'after-clearing-filters',
                'column-sorted', 'rows-changed', 'after-page-change',
                'after-page-length-change', 'after-reset-page'];
            var beforeCounts = events.map(function(name) {
                return (tf.emitter.events[name] || []).length;
            });
            clickCell(rows[1].cells[1]);
            ext.editCell(rows[1].cells[2]);
            ok(ext._impl.editing, 'Editor active before destroy');
            equal(table.getAttribute('role'), 'grid', 'Grid role applied');

            ext.destroy();
            equal(ext.initialized, false, 'Extension uninitialized');
            equal(table.getAttribute('role'), 'table',
                'Original table role restored');
            equal(table.getAttribute('aria-label'), 'Original label',
                'Original aria-label preserved');
            equal(table.getAttribute('aria-labelledby'), null,
                'Generated label removed');
            equal(firstRow.cells[0].getAttribute('tabindex'), '5',
                'Original tabindex restored');
            equal(rows[0].cells[1].getAttribute('tabindex'), null,
                'Generated tabindex removed');
            equal(rows[1].getAttribute('aria-selected'), null,
                'Generated row aria removed');
            equal(rows[0].classList.contains('ezSelectedRow'), true,
                'Pre-existing class retained');
            equal(rows[1].classList.contains('ezSelectedRow'), false,
                'Added selected class removed');
            equal(rows[1].cells[2].querySelector('input'), null,
                'Editor removed on destroy');
            equal(rows[1].cells[2].textContent, '3',
                'Edited cell restored on destroy');
            events.forEach(function(name, index) {
                equal((tf.emitter.events[name] || []).length,
                    beforeCounts[index] - 1,
                    'Handler unsubscribed: ' + name);
            });
            clickCell(rows[0].cells[0]);
            pressKey(rows[0].cells[0], 'ArrowDown');
            equal(rows[0].getAttribute('aria-selected'), null,
                'Clicks ignored after destroy');
            equal(table.getAttribute('role'), 'table',
                'Keys ignored after destroy');
            ext.reset();
            ext.destroy();
            equal(ext.initialized, false, 'Repeated destroy is safe');
            tf.destroy();
            start();
        });
    });

module('Legacy ezEditTable adapter');

asyncTest('legacy detection covers ezEditTable dependency ' +
    'options', function() {
    installFakeEditTable();
    var cases = [
        { name: 'filename', grid: { filename: 'custom.js' }, legacy: true },
        { name: 'vendor', grid: { vendor_path: '/vendor/' }, legacy: true },
        {
            name: 'stylesheet',
            grid: {
                vendor_path: '/vendor/',
                load_stylesheet: true
            },
            legacy: true
        },
        {
            name: 'css',
            grid: { stylesheet: '/vendor/et.css' },
            legacy: true
        },
        {
            name: 'css-name',
            grid: { stylesheet_name: 'CustomCss' },
            legacy: true
        },
        { name: 'start-row', grid: { startRow: 1 }, legacy: true },
        { name: 'start-zero', grid: { startRow: 0 }, legacy: true },
        {
            name: 'actions',
            grid: { actions: { delete: {} } },
            legacy: true
        },
        { name: 'native', grid: { selection: true }, legacy: false }
    ];
    var index = 0;
    function next() {
        if (index === cases.length) {
            resetLegacyState();
            start();
            return;
        }
        var item = cases[index++];
        var id = 'ag-route-' + item.name;
        setupGrid(id, {
            grid: Object.assign({
                selection: true,
                editable: true
            }, item.grid),
            afterInit: item.grid.load_stylesheet ?
                function(tf) {
                    tf.isImported = function() {
                        return true;
                    };
                } : null
        }, function(tf, ext) {
            if (!ext) {
                ok(false, item.name + ' initialized');
            } else {
                equal(ext._legacyMode, item.legacy,
                    item.name + ' legacy flag');
                equal(Boolean(ext._ezEditTable), item.legacy,
                    item.name + ' ezEditTable instance');
                equal(tf.dom().getAttribute('role'),
                    item.legacy ? null : 'grid',
                    item.name + ' table role');
                if (item.legacy) {
                    equal(ext._ezEditTable, window.__editTable,
                        item.name + ' exposes ezEditTable');
                } else {
                    equal(ext._ezEditTable, null,
                        item.name + ' native hides ezEditTable');
                }
            }
            tf.destroy();
            delete window.__editTable;
            next();
        });
    }
    next();
});

asyncTest('legacy adapter preserves options, callbacks and actions',
    function() {
        installFakeEditTable();
        resetLegacyState();
        installFakeEditTable();
        var callbackArgs = [];
        var original = {
            beforeRow: function() {
                callbackArgs.push(['beforeRow', arguments]);
            },
            afterRow: function() {
                callbackArgs.push(['afterRow', arguments]);
            },
            beforeCell: function() {
                callbackArgs.push(['beforeCell', arguments]);
            },
            afterCell: function() {
                callbackArgs.push(['afterCell', arguments]);
            },
            validate: function() {
                callbackArgs.push(['validate', arguments]);
            },
            addedRow: function() {
                callbackArgs.push(['addedRow', arguments]);
            },
            deleteAction: function() {
                callbackArgs.push(['deleteAction', arguments]);
            }
        };
        setupGrid('ag-legacy-options', {
            grid: {
                selection: true,
                editable: true,
                default_selection: 'row',
                editor_model: 'cell',
                cell_editors: [{ type: 'input' }],
                filename: 'custom-et.js',
                vendor_path: '/vendor/',
                stylesheet: '/vendor/custom.css',
                stylesheet_name: 'CustomEtCss',
                on_before_selected_row: original.beforeRow,
                on_after_selected_row: original.afterRow,
                on_before_selected_cell: original.beforeCell,
                on_after_selected_cell: original.afterCell,
                on_validate_row: original.validate,
                on_added_dom_row: original.addedRow,
                actions: {
                    delete: {
                        custom: 'kept',
                        on_after_submit: original.deleteAction
                    }
                }
            }
        }, function(tf, ext) {
            if (!ext) {
                ok(false, 'Legacy grid initialized');
                resetLegacyState();
                start();
                return;
            }
            var et = window.__editTable;
            var cfg = et.cfg;
            var rows = tf.dom().tBodies[0].rows;
            var evt = { type: 'keydown' };
            equal(et.id, 'ag-legacy-options', 'Table id passed');
            equal(et.startRow, undefined, 'Thead startRow unset');
            equal(ext._ezEditTable, et, 'ezEditTable exposed');
            equal(cfg.filename, 'custom-et.js', 'Filename retained');
            equal(cfg.vendor_path, '/vendor/', 'Vendor path retained');
            equal(cfg.stylesheet, '/vendor/custom.css', 'Stylesheet');
            equal(cfg.stylesheet_name, 'CustomEtCss', 'Stylesheet name');
            equal(cfg.editor_model, 'cell', 'Editor model');
            equal(cfg.cell_editors.length, 1, 'Cell editors retained');
            equal(cfg.default_selection, 'row', 'Default selection');
            equal(cfg.active_cell_css, 'ezETSelectedCell',
                'Default active cell CSS');
            equal(cfg.base_path, '../dist/tablefilter/ezEditTable/',
                'Default base path');
            equal(cfg.scroll_into_view, false, 'Scroll into view default');
            ok(cfg.on_before_selected_row !== original.beforeRow,
                'Row before callback wrapped');
            ok(cfg.on_after_selected_row !== original.afterRow,
                'Row after callback wrapped');
            equal(cfg.on_before_selected_cell, original.beforeCell,
                'Cell before callback unwrapped for row mode');
            equal(cfg.on_after_selected_cell, original.afterCell,
                'Cell after callback unwrapped for row mode');
            equal(cfg.on_validate_row, original.validate,
                'Validation callback retained');
            equal(cfg.on_added_dom_row !== original.addedRow, true,
                'Added row callback wrapped');
            equal(cfg.actions.delete.custom, 'kept', 'Action option kept');
            ok(cfg.actions.delete.on_after_submit !== original.deleteAction,
                'Delete action wrapped');
            equal(ext.selection, true, 'Selection getter');
            equal(ext.editable, true, 'Editable getter');
            equal(ext.defaultSelection, 'row', 'Default selection getter');

            tf.validRowsIndex = [];
            cfg.on_before_selected_row.call(et, et, rows[0], evt);
            cfg.on_after_selected_row.call(et, et, rows[0], evt);
            cfg.on_validate_row.call(et, et, rows[0], evt);
            equal(callbackArgs[0][0], 'beforeRow', 'Before row called');
            equal(callbackArgs[0][1][0], et, 'Before row grid arg');
            equal(callbackArgs[0][1][1], rows[0], 'Before row row arg');
            equal(callbackArgs[0][1][2], evt, 'Before row evt arg');
            equal(callbackArgs[1][0], 'afterRow', 'After row called');
            equal(callbackArgs[2][0], 'validate', 'Validate called');
            equal(callbackArgs[2][1][0], et, 'Validate grid arg');

            cfg.on_added_dom_row.call(et, et, 'row');
            equal(callbackArgs[3][0], 'addedRow', 'Added row called');
            equal(callbackArgs[3][1][0], et, 'Added row grid arg');
            var beforeDelete = tf.nbFilterableRows;
            cfg.actions.delete.on_after_submit('payload', 'id');
            equal(tf.nbFilterableRows, beforeDelete - 1,
                'Delete action decrements filterable rows');
            equal(callbackArgs[4][0], 'deleteAction',
                'Delete action callback called');
            equal(callbackArgs[4][1][0], 'payload',
                'Delete action payload');
            equal(callbackArgs[4][1][1], 'id', 'Delete action id');

            window.__legacyActiveCell = rows[0].cells[1];
            window.__legacyActiveRow = rows[0];
            window.__legacyActiveRowValues = ['North', 'Widget'];
            window.__legacySelectedRows = [rows[1]];
            window.__legacySelectedValues = [['South', 'Gadget']];
            equal(ext.getActiveCell(), rows[0].cells[1],
                'Delegated active cell');
            equal(ext.getActiveRow(), rows[0], 'Delegated active row');
            deepEqual(ext.getActiveRowValues(), ['North', 'Widget'],
                'Delegated active row values');
            equal(ext.getSelectedRows()[0], rows[1],
                'Delegated selected rows');
            deepEqual(ext.getSelectedValues(), [['South', 'Gadget']],
                'Delegated selected values');
            var beforeCalls = window.__etCalls.length;
            ext.selectRow(2);
            ext.selectRow(rows[2]);
            ext.selectCell(rows[0].cells[3]);
            ext.selectCell(2);
            ext.clearSelections();
            deepEqual(window.__etCalls.slice(beforeCalls), [
                ['SelectRowByIndex', 2],
                ['SelectRowByIndex', 4],
                ['SelectCell', 3],
                'GetActiveRow',
                ['SelectCell', 2],
                'Selection.ClearSelections'
            ], 'Delegated selection methods');
            beforeCalls = window.__etCalls.length;
            ext.selectRow(null);
            ext.selectRow('invalid');
            ext.selectCell(null);
            ext.editCell(rows[0].cells[0]);
            ext.commitEdit();
            ext.cancelEdit();
            equal(window.__etCalls.length, beforeCalls,
                'Invalid or legacy edit calls are no-ops');

            ext.selection = false;
            ext.editable = false;
            equal(ext.selection, false, 'Selection setter off');
            equal(ext.editable, false, 'Editable setter off');
            ext.selection = true;
            ext.editable = true;
            equal(ext.selection, true, 'Selection setter on');
            equal(ext.editable, true, 'Editable setter on');
            deepEqual(window.__etCalls.slice(-4), [
                'Selection.Remove',
                'Editable.Remove',
                'Selection.Set',
                'Editable.Set'
            ], 'Property setters call legacy methods');

            beforeCalls = window.__etCalls.length;
            ext.toggle();
            ext.toggle();
            deepEqual(window.__etCalls.slice(beforeCalls), [
                'Editable.Remove',
                'Selection.Remove',
                'Editable.Set',
                'Selection.Set'
            ], 'Adapter toggle switches both flags');
            beforeCalls = window.__etCalls.length;
            ext.reset();
            deepEqual(window.__etCalls.slice(beforeCalls), [
                'Selection.Set',
                'Editable.Set'
            ], 'Configured-on reset enables both');

            var selection = et.Selection;
            et.Selection = null;
            equal(ext.getActiveCell(), null,
                'Missing selection methods use fallback');
            deepEqual(ext.getSelectedRows(), [],
                'Missing selected rows fallback');
            ext.selection = false;
            ext.editable = false;
            et.Selection = selection;
            et.selection = undefined;
            ext.cfg.selection = true;
            equal(ext.selection, true,
                'Selection getter falls back to config');
            et.editable = undefined;
            ext.cfg.editable = true;
            equal(ext.editable, true,
                'Editable getter falls back to config');

            var saved = window.EditTable;
            window.EditTable = function() {
                throw new Error('boom');
            };
            throws(function() {
                ext._impl._setAdvancedGrid();
            }, /Failed to instantiate EditTable/,
            'Instantiation failure is wrapped');
            window.EditTable = saved;

            window.__legacyActiveCell = null;
            window.__legacyActiveRow = null;
            window.__legacyActiveRowValues = [];
            window.__legacySelectedRows = [];
            window.__legacySelectedValues = [];
            tf.destroy();
            resetLegacyState();
            start();
        });
    });

asyncTest('legacy reset restores configured off flags and destroy ' +
    'unsubscribes', function() {
    installFakeEditTable();
    setupGrid('ag-legacy-off', {
        config: { col_0: 'select' },
        grid: {
            filename: 'ezEditTable.js',
            selection: false,
            editable: false
        }
    }, function(tf, ext) {
        if (!ext) {
            ok(false, 'Legacy grid initialized');
            resetLegacyState();
            start();
            return;
        }
        var calls = window.__etCalls;
        equal(ext.selection, false, 'Initial selection off');
        equal(ext.editable, false, 'Initial editable off');
        ext.toggle();
        equal(ext.selection, true, 'Toggle enables selection');
        equal(ext.editable, true, 'Toggle enables editing');
        deepEqual(calls, ['Init', 'Editable.Set', 'Selection.Set'],
            'Toggle calls legacy methods');
        calls.length = 0;
        ext.reset();
        deepEqual(calls, ['Selection.Remove', 'Editable.Remove'],
            'Reset calls remove methods when configured off');
        equal(ext.selection, false, 'Reset selection off');
        equal(ext.editable, false, 'Reset editable off');

        tf.setActiveFilterId(tf.getFilterId(0));
        calls.length = 0;
        tf.emitter.emit('filter-focus', tf, tf.getFilterElement(0));
        equal(calls.length, 0, 'Select filter does not toggle');
        tf.setActiveFilterId(tf.getFilterId(1));
        tf.emitter.emit('filter-focus', tf, tf.getFilterElement(1));
        deepEqual(calls, ['Editable.Set', 'Selection.Set'],
            'Input filter focus toggles');
        calls.length = 0;
        tf.emitter.emit('filter-blur', tf);
        deepEqual(calls, ['Editable.Remove', 'Selection.Remove'],
            'Input filter blur toggles');
        tf.setActiveFilterId(null);
        calls.length = 0;
        tf.emitter.emit('filter-blur', tf);
        equal(calls.length, 0, 'No active filter does not toggle');

        calls.length = 0;
        ext.selection = true;
        ext.editable = true;
        deepEqual(calls, ['Selection.Set', 'Editable.Set'],
            'Setters enable legacy modes');
        calls.length = 0;
        ext.selection = false;
        ext.editable = false;
        deepEqual(calls, ['Selection.Remove', 'Editable.Remove'],
            'Setters disable legacy modes');

        ext.cfg.selection = true;
        ext.cfg.editable = true;
        window.__editTable.selection = true;
        window.__editTable.editable = true;
        var focusBefore = (tf.emitter.events['filter-focus'] || []).length;
        var blurBefore = (tf.emitter.events['filter-blur'] || []).length;
        calls.length = 0;
        ext.destroy();
        equal(ext.initialized, false, 'Legacy extension destroyed');
        deepEqual(calls, ['Selection.ClearSelections',
            'Selection.Remove', 'Editable.Remove'],
        'Destroy clears and removes legacy modes');
        equal(window.__editTable.selection, false,
            'Legacy selection disabled');
        equal(window.__editTable.editable, false,
            'Legacy editing disabled');
        equal((tf.emitter.events['filter-focus'] || []).length,
            focusBefore - 1, 'Focus handler unsubscribed');
        equal((tf.emitter.events['filter-blur'] || []).length,
            blurBefore - 1, 'Blur handler unsubscribed');
        calls.length = 0;
        tf.setActiveFilterId(tf.getFilterId(1));
        tf.emitter.emit('filter-focus', tf, tf.getFilterElement(1));
        equal(calls.length, 0, 'Destroyed adapter ignores filter focus');
        ext.destroy();
        tf.destroy();
        resetLegacyState();
        start();
    });
});

asyncTest('legacy loader imports script and stylesheet and startRow ' +
    'fallbacks', function() {
    delete window.EditTable;
    var imports = [];
    var callbacks = {};
    setupGrid('ag-loader', {
        grid: {
            selection: true,
            editable: false,
            filename: 'custom-et.js',
            vendor_path: '/vendor/',
            load_stylesheet: true,
            stylesheet: '/vendor/et.css',
            stylesheet_name: 'EtCss'
        },
        afterInit: function(tf) {
            tf.import = function(file, path, onLoad, type) {
                imports.push([file, path, type || 'script']);
                if (onLoad) {
                    callbacks[file] = onLoad;
                }
            };
            tf.isImported = function() {
                return false;
            };
        }
    }, function(tf, ext) {
        if (!ext) {
            ok(false, 'Loader grid initialized');
            start();
            return;
        }
        deepEqual(imports, [
            ['custom-et.js', '/vendor/custom-et.js', 'script'],
            ['EtCss', '/vendor/et.css', 'link']
        ], 'Script and stylesheet imported');
        equal(ext._ezEditTable, null,
            'Legacy instance waits for import callback');
        installFakeEditTable();
        callbacks['custom-et.js']();
        ok(ext._ezEditTable, 'Callback instantiates ezEditTable');
        equal(window.__editTable.startRow, undefined,
            'Thead startRow remains undefined');
        tf.destroy();
        resetLegacyState();

        installFakeEditTable();
        setupGrid('ag-no-thead', {
            html: '<table><tbody>' +
                '<tr><td>North</td><td>1</td></tr>' +
                '<tr><td>South</td><td>2</td></tr>' +
                '</tbody></table>',
            grid: {
                filename: 'ezEditTable.js',
                selection: true,
                editable: false
            }
        }, function(nextTf, nextExt) {
            if (!nextExt) {
                ok(false, 'No-thead grid initialized');
                resetLegacyState();
                start();
                return;
            }
            equal(nextExt._ezEditTable.startRow, nextTf.refRow,
                'Missing thead uses tf.refRow startRow');
            nextTf.destroy();
            resetLegacyState();

            installFakeEditTable();
            setupGrid('ag-start-zero', {
                grid: {
                    selection: true,
                    editable: false,
                    startRow: 0
                }
            }, function(zeroTf, zeroExt) {
                if (!zeroExt) {
                    ok(false, 'startRow zero grid initialized');
                    resetLegacyState();
                    start();
                    return;
                }
                equal(zeroExt._ezEditTable.startRow, 0,
                    'startRow 0 reaches ezEditTable');
                zeroTf.destroy();
                resetLegacyState();
                start();
            });
        });
    });
});
