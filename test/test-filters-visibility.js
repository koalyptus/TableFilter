
var filtersVisibilityEvents = [];
function recordFiltersVisibilityEvent(label) {
    return function() {
        filtersVisibilityEvents.push(label);
    };
}

var tf = new TableFilter('demo', {
    base_path: '../dist/tablefilter/',
    extensions: [{
        name: 'filtersVisibility',
        on_before_show: recordFiltersVisibilityEvent('before-show'),
        on_after_show: recordFiltersVisibilityEvent('after-show'),
        on_before_hide: recordFiltersVisibilityEvent('before-hide'),
        on_after_hide: recordFiltersVisibilityEvent('after-hide')
    }]
});
tf.init();
tf.emitter.on(['filters-toggled'], function(tfArg, extArg, visible) {
    filtersVisibilityEvents.push('toggled:' + visible);
});

var extTargetElement = document.createElement('div');
extTargetElement.setAttribute('id', 'test');
document.body.insertBefore(extTargetElement, tf.dom());

module('Sanity checks');
test('Filters visibility extension', function() {
    var ext = tf.extension('filtersVisibility');
    deepEqual(tf instanceof TableFilter, true, 'TableFilter instanciated');
    notEqual(ext, null, 'Extension instanciated');
    deepEqual(ext.initialized, true, 'Extension initialized');
});

module('Check UI');
test('UI elements', function() {
    var ext = tf.extension('filtersVisibility');
    var cont = ext.contEl;
    var btn = ext.btnEl;
    deepEqual(cont.nodeName, 'SPAN', 'Container element');
    deepEqual(btn.nodeName, 'A', 'Button element');
    deepEqual(btn.title, 'Toggle filters', 'Button tooltip');
    deepEqual(btn.firstChild.nodeName, 'IMG', 'Image element');
    deepEqual(btn.firstChild.alt, 'Collapse filters', 'Button tooltip');
});

module('Check behaviours');
test('Toggle filters', function() {
    var ext = tf.extension('filtersVisibility');
    ext.toggle();
    var filtersRow = tf.dom().rows[tf.getFiltersRowIndex()];
    deepEqual(filtersRow.style.display, 'none', 'Filters hidden');
    ext.toggle();
    deepEqual(filtersRow.style.display, '', 'Filters displayed');
});

test('Filters row resolution delegates to TableFilter.getFiltersRow',
    function() {
        var ext = tf.extension('filtersVisibility');
        var originalGetFiltersRow = tf.getFiltersRow;
        var originalIndex = ext.filtersRowIndex;
        var sentinel = {};
        var requestedIndex;
        ext.filtersRowIndex = 7;
        tf.getFiltersRow = function(rowIndex) {
            requestedIndex = rowIndex;
            return sentinel;
        };
        try {
            var row = ext._filtersRow();
        } finally {
            tf.getFiltersRow = originalGetFiltersRow;
            ext.filtersRowIndex = originalIndex;
        }
        deepEqual(requestedIndex, 7,
            'Passes the extension filters row index');
        deepEqual(row, sentinel, 'Returns the getFiltersRow result');
    });

test('Show filters fires callbacks and emits filters-toggled', function() {
    var ext = tf.extension('filtersVisibility');
    var filtersRow = tf.dom().rows[tf.getFiltersRowIndex()];
    filtersVisibilityEvents.length = 0;

    ext.show(false);
    deepEqual(filtersRow.style.display, 'none', 'Filters hidden');
    deepEqual(ext.btnEl.firstChild.alt, 'Expand filters',
        'Expand icon when hidden');
    deepEqual(filtersVisibilityEvents,
        ['before-hide', 'after-hide', 'toggled:false'],
        'Hide callbacks and event');

    filtersVisibilityEvents.length = 0;
    ext.show(false);
    deepEqual(filtersRow.style.display, 'none', 'Filters still hidden');
    deepEqual(filtersVisibilityEvents,
        ['before-hide', 'after-hide', 'toggled:false'],
        'Repeated hide callbacks and event');

    filtersVisibilityEvents.length = 0;
    ext.show(true);
    deepEqual(filtersRow.style.display, '', 'Filters displayed');
    deepEqual(ext.btnEl.firstChild.alt, 'Collapse filters',
        'Collapse icon when displayed');
    deepEqual(filtersVisibilityEvents,
        ['before-show', 'after-show', 'toggled:true'],
        'Show callbacks and event');
});

test('Toggle filters while disabled and show-filters emitter', function() {
    var ext = tf.extension('filtersVisibility');
    var filtersRow = tf.dom().rows[tf.getFiltersRowIndex()];

    ext.disable();
    deepEqual(ext.isEnabled(), false, 'Extension disabled');
    filtersVisibilityEvents.length = 0;
    ext.toggle();
    deepEqual(filtersRow.style.display, 'none',
        'Toggle hides filters while disabled');
    deepEqual(filtersVisibilityEvents,
        ['before-hide', 'after-hide', 'toggled:false'],
        'Hide callbacks and event while disabled');
    ext.enable();
    deepEqual(ext.isEnabled(), true, 'Extension enabled');

    filtersVisibilityEvents.length = 0;
    tf.emitter.emit('show-filters', tf, true);
    deepEqual(filtersRow.style.display, '', 'show-filters displays filters');
    deepEqual(filtersVisibilityEvents,
        ['before-show', 'after-show', 'toggled:true'],
        'Show callbacks and event from emitter');
});

test('Remove extension', function() {
    var ext = tf.extension('filtersVisibility');
    var cont = ext.contEl;
    var btn = ext.btnEl;
    var filtersRow = tf.dom().rows[tf.getFiltersRowIndex()];
    ext.destroy();
    deepEqual(ext.contEl, null, 'Container element removed');
    deepEqual(ext.btnEl, null, 'Button element removed');
    deepEqual(ext.initialized, false, 'Extension not initialized');
    deepEqual(document.contains(cont), false,
        'Container element removed from document');
    deepEqual(document.contains(btn), false,
        'Button element removed from document');

    filtersVisibilityEvents.length = 0;
    tf.emitter.emit('show-filters', tf, false);
    deepEqual(filtersRow.style.display, '',
        'show-filters does nothing after destroy');
    deepEqual(filtersVisibilityEvents, [],
        'No callbacks or event after destroy');
});

module('Popup filters with grid layout');
asyncTest('Extension resolves the rendered filters row', function() {
    tf.destroy();
    tf = new TableFilter('demo', {
        base_path: '../dist/tablefilter/',
        grid_layout: true,
        popup_filters: true,
        extensions: [{
            name: 'filtersVisibility'
        }]
    });
    tf.init();

    (function waitForExtension() {
        var ext = tf.extension('filtersVisibility');
        if (!ext) {
            setTimeout(waitForExtension, 10);
            return;
        }
        var gridLayout = tf.feature('gridLayout');
        var filtersRow = gridLayout.headTbl.rows[1];
        var headersRow = gridLayout.headTbl.rows[0];
        deepEqual(tf.getFiltersRow(), filtersRow,
            'Popup filters row element in grid layout');
        deepEqual(ext.filtersRowIndex, 1, 'Extension filters row index');
        deepEqual(ext._filtersRow(), filtersRow,
            'Extension filters row element');
        ext.show(false);
        deepEqual(filtersRow.style.display, 'none',
            'Rendered filters row hidden');
        deepEqual(headersRow.style.display, '', 'Headers row displayed');
        ext.show(true);
        deepEqual(filtersRow.style.display, '',
            'Rendered filters row displayed');
        start();
    })();
});

module('Filters row index override');
asyncTest('Extension resolves its configured filters row index', function() {
    tf.destroy();
    tf = new TableFilter('demo', {
        base_path: '../dist/tablefilter/',
        grid_layout: true,
        extensions: [{
            name: 'filtersVisibility',
            filters_row_index: 1
        }]
    });
    tf.init();

    (function waitForExtension() {
        var ext = tf.extension('filtersVisibility');
        if (!ext) {
            setTimeout(waitForExtension, 10);
            return;
        }
        var gridLayout = tf.feature('gridLayout');
        var row = tf.getFiltersRow(1);
        deepEqual(tf.getHeadersRowIndex(), 0, 'Headers row index');
        deepEqual(row, gridLayout.headTbl.rows[1],
            'Configured filters row element');
        deepEqual(ext.filtersRowIndex, 1, 'Extension filters row index');
        deepEqual(ext._filtersRow(), row,
            'Extension resolves the configured row');
        ext.show(false);
        deepEqual(row.style.display, 'none', 'Configured row hidden');
        ext.show(true);
        deepEqual(row.style.display, '', 'Configured row displayed');
        start();
    })();
});
