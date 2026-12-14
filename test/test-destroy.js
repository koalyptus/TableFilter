(function(win, TableFilter){

    var tf = new TableFilter('demo', {
        base_path: '../dist/tablefilter/'
    });
    tf.init();

    function hiddenRows(tableId) {
        var rows = win.document.getElementById(tableId).rows;
        var hidden = [];
        for (var i = 0; i < rows.length; i++) {
            if (rows[i].style.display === 'none') {
                hidden.push(i);
            }
        }
        return hidden;
    }

    module('Destroy');
    test('destroy restores every filtered row', function() {
        deepEqual(tf instanceof TableFilter, true, 'TableFilter instanciated');
        deepEqual(tf.refRow, 2, 'Reference row index');
        deepEqual(tf.nbFilterableRows, 6, 'Nb of filterable rows');

        // setup
        tf.setFilterValue(0, 'Sydney');
        tf.filter();

        // assert
        deepEqual(tf.getValidRows(), [2], 'Filtered row');
        deepEqual(hiddenRows('demo'), [3, 4, 5, 6, 7],
            'Filtered-out rows hidden');

        // act
        tf.destroy();

        // assert
        deepEqual(hiddenRows('demo'), [], 'No hidden rows after destroy');
        deepEqual(tf.isInitialized(), false, 'TableFilter destroyed');
    });

    test('destroy restores filtered rows on a small table', function() {
        // setup
        var tfSmall = new TableFilter('demo2', {
            base_path: '../dist/tablefilter/'
        });
        tfSmall.init();
        tfSmall.setFilterValue(0, 'Sydney');
        tfSmall.filter();

        // assert
        deepEqual(tfSmall.getValidRows(), [2], 'Filtered row');
        deepEqual(hiddenRows('demo2'), [3], 'Filtered-out row hidden');

        // act
        tfSmall.destroy();

        // assert
        deepEqual(hiddenRows('demo2'), [], 'No hidden rows after destroy');
        deepEqual(tfSmall.isInitialized(), false, 'TableFilter destroyed');
    });

})(window, TableFilter);
