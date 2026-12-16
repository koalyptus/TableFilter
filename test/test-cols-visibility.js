
var tf = new TableFilter('demo', {
    base_path: '../dist/tablefilter/',
    extensions:[{ name: 'colsVisibility' }]
});
tf.init();
var ext;

module('Sanity checks');
test('Extension initialization', function() {
    ext = tf.extension('colsVisibility');
    deepEqual(tf instanceof TableFilter, true, 'TableFilter instanciated');
    notEqual(ext, null, 'Extension instanciated');
    deepEqual(ext.initialized, true, 'Extension initialized');
    deepEqual(ext.text, 'Hide: ', 'Text setting');
    deepEqual(ext.btnText, 'Columns&#9660;', 'Button text setting');
});

module('UI checks');
test('UI elements', function() {
    ext = tf.extension('colsVisibility');
    var span = ext.spanEl;
    var cont = ext.contEl;
    var btn = ext.btnEl;
    deepEqual(span.nodeName, 'SPAN', 'Container element');
    deepEqual(cont.nodeName, 'DIV', 'Container element');
    deepEqual(cont.getElementsByTagName('p')[0].innerHTML,
        'Hide: ', 'Expected text');
    deepEqual(btn.nodeName, 'A', 'Button element');
    deepEqual(btn.innerHTML, 'Columns▼');
});
module('Behaviour');
test('Toggle columns list container', function() {
    ext = tf.extension('colsVisibility');
    ext.toggle();
    deepEqual(ext.contEl.style.display, 'inline', 'columns list visible');

    ext.toggle();
    deepEqual(ext.contEl.style.display, 'none', 'columns list visible');
});
test('Hide columns', function() {
    ext = tf.extension('colsVisibility');
    ext.hideCol(2);
    ext.hideCol(3);
    deepEqual(ext.isColHidden(2), true, 'Expected column is hidden');
    deepEqual(ext.isColHidden(3), true, 'Expected column is hidden');
});
test('Show columns', function() {
    ext = tf.extension('colsVisibility');
    ext.showCol(2);
    ext.showCol(3);
    deepEqual(ext.isColHidden(2), false, 'Expected column is displayed');
    deepEqual(ext.isColHidden(3), false, 'Expected column is displayed');
});
test('Toggle column', function() {
    ext = tf.extension('colsVisibility');
    ext.toggleCol(2);
    deepEqual(ext.isColHidden(2), true, 'Expected column is hidden');

    ext.toggleCol(2);
    deepEqual(ext.isColHidden(2), false, 'Expected column is displayed');
});
test('Popup container auto-closes when user clicks away', function() {
    // setup
    ext = tf.extension('colsVisibility');
    ext.toggle();

    // act
    var evObj = document.createEvent('HTMLEvents');
    evObj.initEvent('mouseup', true, true);
    // mouseup fired from a table cell
    tf.dom().rows[3].cells[2].dispatchEvent(evObj);

    // assert
    deepEqual(ext.contEl.style.display, 'none',
        'Popup container closed after user clicks away'
    );
});
test('Close button closes popup', function() {
    // setup
    ext = tf.extension('colsVisibility');
    ext.toggle();

    // act
    var evObj = document.createEvent('HTMLEvents');
    evObj.initEvent('click', true, true);
    ext.contEl.querySelector('.colVis').dispatchEvent(evObj);

    // assert
    deepEqual(ext.contEl.style.display, 'none',
        'Close button closes popup'
    );
});
test('Button closes popup when already open', function() {
    // setup
    ext = tf.extension('colsVisibility');
    ext.toggle();

    // act
    var evObj = document.createEvent('HTMLEvents');
    evObj.initEvent('click', true, true);
    ext.btnEl.dispatchEvent(evObj);

    // assert
    deepEqual(ext.contEl.style.display, 'none',
        'Close button closes popup'
    );
});
test('Destroy extension', function() {
    ext = tf.extension('colsVisibility');
    ext.destroy();
    deepEqual(ext.initialized, false, 'Extension no longer initialized');
    deepEqual(ext.contEl, null, 'Columns list container removed');
    deepEqual(ext.btnEl, null, 'Button removed');
});
test('Re-initialize extension', function() {
    ext = tf.extension('colsVisibility');
    ext.init();
    deepEqual(ext.initialized, true, 'Extension initialized');
    tf.destroy();
});

// The element is not defined on this page, so the instances below render the
// legacy span/anchor/container markup.

var LEGACY_TABLE_HTML =
    '<thead><tr><th>City</th><th>Country</th><th>Code</th></tr></thead>' +
    '<tbody>' +
    '<tr><td>Sydney</td><td>Australia</td><td>SYD</td></tr>' +
    '<tr><td>Perth</td><td>Australia</td><td>PER</td></tr>' +
    '</tbody>';

var GROUPED_TABLE_HTML =
    '<thead>' +
    '<tr><th colspan="5">Group 0</th></tr>' +
    '<tr><th colspan="3">Group 1</th><th colspan="2">Group 2</th></tr>' +
    '<tr><th>From</th><th>Destination</th><th>Distance</th>' +
    '<th>Air</th><th>Rail</th></tr>' +
    '</thead>' +
    '<tbody>' +
    '<tr><td>Sydney</td><td>Adelaide</td><td>1412</td>' +
    '<td>1.4</td><td>25.3</td></tr>' +
    '<tr><td>Sydney</td><td>Brisbane</td><td>982</td>' +
    '<td>1.5</td><td>16</td></tr>' +
    '</tbody>';

function legacyTableFixture(id, html) {
    var tbl = document.createElement('table');
    tbl.id = id;
    tbl.innerHTML = html;
    document.getElementById('qunit-fixture').appendChild(tbl);
    return tbl;
}

// Extensions load through the webpack async require context, so a new
// instance registers its extension after init() returns.
function waitForColsVis(tableFilter, callback) {
    var attempts = 0;
    var timer = setInterval(function() {
        var colsVis = tableFilter.extension('colsVisibility');
        if (colsVis || attempts++ > 200) {
            clearInterval(timer);
            callback(colsVis);
        }
    }, 10);
}

function columnInputs(colsVis) {
    return Array.prototype.filter.call(
        colsVis.contEl.querySelectorAll('ul.cols_checklist input'),
        function(input) {
            return /^col_\d/.test(input.id);
        });
}

function checkedStates(inputs) {
    return Array.prototype.map.call(inputs, function(input) {
        return input.checked;
    });
}

module('Legacy manager rebuild');
asyncTest('Checkboxes are seeded from the hidden columns', function() {
    var id = 'colsvis-rebuild';
    legacyTableFixture(id, LEGACY_TABLE_HTML);
    var tableFilter = new TableFilter(id, {
        base_path: '../dist/tablefilter/',
        extensions: [{ name: 'colsVisibility' }]
    });
    tableFilter.init();
    waitForColsVis(tableFilter, function(colsVis) {
        if (!colsVis) {
            ok(false, 'Extension initialized');
            start();
            return;
        }
        colsVis.hideCol(1);
        colsVis.destroy();
        colsVis.init();

        var inputs = columnInputs(colsVis);
        deepEqual(inputs.length, 3, 'One checkbox per column');
        deepEqual(checkedStates(inputs), [false, true, false],
            'Hidden column checked in tick mode');
        deepEqual(inputs[1].parentNode.parentNode.className.indexOf(
            'cols_checklist_slc_item') > -1, true,
        'Hidden column marked selected');
        deepEqual(colsVis.getHiddenCols(), [1], 'Hidden columns preserved');

        tableFilter.destroy();
        start();
    });
});

asyncTest('tick_to_hide false seeds from the hidden state and ticks every ' +
    'column', function() {
    var id = 'colsvis-tick-all';
    legacyTableFixture(id, LEGACY_TABLE_HTML);
    var tableFilter = new TableFilter(id, {
        base_path: '../dist/tablefilter/',
        extensions: [{
            name: 'colsVisibility',
            tick_to_hide: false,
            at_start: [1],
            enable_tick_all: true
        }]
    });
    tableFilter.init();
    waitForColsVis(tableFilter, function(colsVis) {
        if (!colsVis) {
            ok(false, 'Extension initialized');
            start();
            return;
        }
        deepEqual(checkedStates(columnInputs(colsVis)),
            [true, false, true], 'Hidden column unchecked in show mode');

        var tickAll = colsVis.contEl.querySelector('input[id^="col__"]');
        tickAll.click();
        deepEqual(checkedStates(columnInputs(colsVis)),
            [false, false, false], 'Tick-all clears every column');
        deepEqual(colsVis.getHiddenCols(), [1, 0, 2],
            'Tick-all hides every column');

        tickAll.click();
        deepEqual(checkedStates(columnInputs(colsVis)),
            [true, true, true], 'Tick-all checks every column');
        deepEqual(colsVis.getHiddenCols(), [],
            'Tick-all shows every column');

        tableFilter.destroy();
        start();
    });
});

module('Legacy disabled state');
asyncTest('Toggle is a no-op while disabled', function() {
    var id = 'colsvis-disabled';
    legacyTableFixture(id, LEGACY_TABLE_HTML);
    var tableFilter = new TableFilter(id, {
        base_path: '../dist/tablefilter/',
        extensions: [{ name: 'colsVisibility' }]
    });
    tableFilter.init();
    waitForColsVis(tableFilter, function(colsVis) {
        if (!colsVis) {
            ok(false, 'Extension initialized');
            start();
            return;
        }
        var closedDisplay = colsVis.contEl.style.display;
        colsVis.disable();
        colsVis.toggle();
        deepEqual(colsVis.contEl.style.display, closedDisplay,
            'Columns list stays closed while disabled');

        colsVis.enable();
        colsVis.toggle();
        deepEqual(colsVis.contEl.style.display, 'inline',
            'Columns list opens once enabled');

        tableFilter.destroy();
        start();
    });
});

module('Legacy sanitised configuration');
asyncTest('Configured markup and text are sanitised', function() {
    var id = 'colsvis-sanitise';
    legacyTableFixture(id, LEGACY_TABLE_HTML);
    var tableFilter = new TableFilter(id, {
        base_path: '../dist/tablefilter/',
        extensions: [{
            name: 'colsVisibility',
            btn_text: '<img src="x" ' +
                'onerror="window.__colsVisBtnXss = true">Columns',
            text: '<script>window.__colsVisTextXss = true</script>Manager',
            btn_close_text: '<img src="x" ' +
                'onerror="window.__colsVisCloseXss = true">Close'
        }]
    });
    tableFilter.init();
    waitForColsVis(tableFilter, function(colsVis) {
        if (!colsVis) {
            ok(false, 'Extension initialized');
            start();
            return;
        }
        var btn = colsVis.btnEl;
        var cont = colsVis.contEl;
        var close = cont.querySelector('a.' + colsVis.btnCloseCssClass);

        deepEqual(btn.querySelector('img').getAttribute('onerror'), null,
            'Button image handler removed');
        deepEqual(btn.textContent.indexOf('Columns') > -1, true,
            'Button text preserved');
        deepEqual(cont.querySelector('script'), null,
            'Intro script removed');
        deepEqual(cont.getElementsByTagName('p')[0].textContent.indexOf(
            'Manager') > -1, true, 'Intro text preserved');
        deepEqual(close.querySelector('img').getAttribute('onerror'), null,
            'Close image handler removed');
        deepEqual(typeof window.__colsVisBtnXss, 'undefined',
            'Button handler did not run');
        deepEqual(typeof window.__colsVisTextXss, 'undefined',
            'Intro handler did not run');
        deepEqual(typeof window.__colsVisCloseXss, 'undefined',
            'Close handler did not run');

        tableFilter.destroy();
        start();
    });
});

module('Legacy destroy');
asyncTest('Root mouseup listener and hide-column subscription are removed',
    function() {
        var id = 'colsvis-destroy';
        legacyTableFixture(id, LEGACY_TABLE_HTML);
        var tableFilter = new TableFilter(id, {
            base_path: '../dist/tablefilter/',
            extensions: [{ name: 'colsVisibility' }]
        });
        tableFilter.init();
        waitForColsVis(tableFilter, function(colsVis) {
            if (!colsVis) {
                ok(false, 'Extension initialized');
                start();
                return;
            }
            colsVis.toggle();
            deepEqual(colsVis.contEl.style.display, 'inline',
                'Columns list open');

            var errors = [];
            var onError = function(event) {
                errors.push(String(event.message));
            };
            window.addEventListener('error', onError);
            colsVis.destroy();
            document.dispatchEvent(new MouseEvent('mouseup',
                { bubbles: true }));
            window.removeEventListener('error', onError);

            deepEqual(errors, [], 'Detached mouseup listener does nothing');
            deepEqual(colsVis.initialized, false,
                'Extension no longer initialized');

            tableFilter.emitter.emit('hide-column', tableFilter, 1);
            deepEqual(colsVis.getHiddenCols(), [],
                'hide-column no longer reaches the destroyed extension');
            deepEqual(tableFilter.dom().rows[1].cells[1].style.display, '',
                'Column stays visible');

            tableFilter.destroy();
            start();
        });
    });

module('Legacy grouped headers');
asyncTest('Manager entries follow the configured header row', function() {
    var buildManager = function(id, headersRowIndex, callback) {
        legacyTableFixture(id, GROUPED_TABLE_HTML);
        var tableFilter = new TableFilter(id, 3, {
            base_path: '../dist/tablefilter/',
            headers_row_index: headersRowIndex,
            filters_row_index: 3,
            extensions: [{ name: 'colsVisibility' }]
        });
        tableFilter.init();
        waitForColsVis(tableFilter, function(colsVis) {
            if (!colsVis) {
                ok(false, 'Extension initialized');
                callback(null);
                return;
            }
            var texts = Array.prototype.map.call(
                colsVis.contEl.querySelectorAll('ul.cols_checklist li'),
                function(li) {
                    return li.textContent.trim();
                });

            if (headersRowIndex === 2) {
                columnInputs(colsVis)[1].click();
                deepEqual(colsVis.getHiddenCols(), [1],
                    'Leaf checkbox hides its column');
            }
            tableFilter.destroy();
            callback(texts);
        });
    };

    buildManager('colsvis-grouped', 1, function(groupTexts) {
        deepEqual(groupTexts, ['Group 1', 'Group 2'],
            'One entry per group header cell');
        buildManager('colsvis-grouped-leaf', 2, function(leafTexts) {
            deepEqual(leafTexts,
                ['From', 'Destination', 'Distance', 'Air', 'Rail'],
                'One entry per leaf header cell');
            start();
        });
    });
});
