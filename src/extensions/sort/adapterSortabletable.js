import {Feature} from '../../feature';
import {isUndef, isObj, EMPTY_FN} from '../../types';
import {createElm, elm, tag} from '../../dom';
import {addEvt, bound} from '../../event';
import {parse as parseNb} from '../../number';
import {
    NONE, CELL_TAG, HEADER_TAG, STRING, NUMBER, DATE, FORMATTED_NUMBER,
    IP_ADDRESS
} from '../../const';
import {defaultsStr, defaultsFn, defaultsArr} from '../../settings';

const SORT_HEADER_TAG = 'tf-sort-header';

/**
 * SortableTable Adapter module
 */
export default class AdapterSortableTable extends Feature {

    /**
     * Creates an instance of AdapterSortableTable
     * @param {TableFilter} tf TableFilter instance
     * @param {Object} opts Configuration object
     */
    constructor(tf, opts) {
        super(tf, AdapterSortableTable);

        /**
         * Module name
         * @type {String}
         */
        this.name = opts.name;

        /**
         * Module description
         * @type {String}
         */
        this.desc = defaultsStr(opts.description, 'Sortable table');

        /**
         * Indicate whether table previously sorted
         * @type {Boolean}
         * @private
         */
        this.sorted = false;

        /**
         * List of sort type per column basis
         * @type {Array}
         */
        this.sortTypes = defaultsArr(opts.types, tf.colTypes);

        /**
         * Column to be sorted at initialization, ie:
         * sort_col_at_start: [1, true]
         * @type {Array}
         */
        this.sortColAtStart = defaultsArr(opts.sort_col_at_start, null);

        /**
         * Enable asynchronous sort, if triggers are external
         * @type {Boolean}
         */
        this.asyncSort = Boolean(opts.async_sort);

        /**
         * List of element IDs triggering sort on a per column basis
         * @type {Array}
         */
        this.triggerIds = defaultsArr(opts.trigger_ids, []);

        // edit .sort-arrow.descending / .sort-arrow.ascending in
        // tablefilter.css to reflect any path change
        /**
         * Path to images
         * @type {String}
         */
        this.imgPath = defaultsStr(opts.images_path, tf.themesPath);

        /**
         * Blank image file name
         * @type {String}
         */
        this.imgBlank = defaultsStr(opts.image_blank, 'blank.png');

        /**
         * Css class for sort indicator image
         * @type {String}
         */
        this.imgClassName = defaultsStr(opts.image_class_name, 'sort-arrow');

        /**
         * Css class for ascending sort indicator image
         * @type {String}
         */
        this.imgAscClassName = defaultsStr(opts.image_asc_class_name,
            'ascending');

        /**
         * Css class for descending sort indicator image
         * @type {String}
         */
        this.imgDescClassName = defaultsStr(opts.image_desc_class_name,
            'descending');

        /**
         * Cell attribute key storing custom value used for sorting
         * @type {String}
         */
        this.customKey = defaultsStr(opts.custom_key, 'data-tf-sortKey');

        /**
         * Callback fired when sort extension is instanciated
         * @type {Function}
         */
        this.onSortLoaded = defaultsFn(opts.on_sort_loaded, EMPTY_FN);

        /**
         * Callback fired before a table column is sorted
         * @type {Function}
         */
        this.onBeforeSort = defaultsFn(opts.on_before_sort, EMPTY_FN);

        /**
         * Callback fired after a table column is sorted
         * @type {Function}
         */
        this.onAfterSort = defaultsFn(opts.on_after_sort, EMPTY_FN);

        /**
         * SortableTable instance
         * @private
         */
        this.stt = null;

        /**
         * `<tf-sort-header>` hosts, keyed by column index.
         * @type {Array}
         * @private
         */
        this.sortHeaders = [];

        /**
         * Bound sort-header click handlers, keyed by column index.
         * @type {Array}
         * @private
         */
        this.sortHeaderClickEvts = [];

        /**
         * Pre-bridge `aria-sort` values, keyed by column index.
         * @type {Array}
         * @private
         */
        this.sortHeaderAriaSorts = [];

        /**
         * Pre-bridge cursor values, keyed by column index.
         * @type {Array}
         * @private
         */
        this.sortHeaderCursors = [];

        /**
         * Legacy indicator images, keyed by column index.
         * @type {Array}
         * @private
         */
        this.sortHeaderImgs = [];

        this.enable();
    }

    /**
     * Initializes AdapterSortableTable instance
     */
    init() {
        if (this.initialized) {
            return;
        }
        let tf = this.tf;
        let adpt = this;

        // SortableTable class sanity check (sortabletable.js)
        if (isUndef(SortableTable)) {
            throw new Error('SortableTable class not found.');
        }

        // Add any date format if needed
        this.emitter.emit('add-date-type-formats', this.tf, this.sortTypes);

        this.overrideSortableTable();
        this.setSortTypes();

        this.onSortLoaded(tf, this);

        /*** SortableTable callbacks ***/
        this.stt.onbeforesort = function () {
            adpt.onBeforeSort(tf, adpt.stt.sortColumn);

            /*** sort behaviour for paging ***/
            if (tf.paging) {
                tf.feature('paging').disable();
            }
        };

        this.stt.onsort = function () {
            adpt.sorted = true;

            //sort behaviour for paging
            if (tf.paging) {
                let paginator = tf.feature('paging');
                // recalculate valid rows index as sorting may have change it
                tf.getValidRows(true);
                paginator.enable();
                paginator.setPage(paginator.getPage());
            }

            adpt.onAfterSort(tf, adpt.stt.sortColumn, adpt.stt.descending);
            adpt.emitter.emit('column-sorted', tf, adpt.stt.sortColumn,
                adpt.stt.descending);
        };

        // Column sort at start
        let sortColAtStart = adpt.sortColAtStart;
        if (sortColAtStart) {
            this.stt.sort(sortColAtStart[0], sortColAtStart[1]);
        }

        this.emitter.on(['sort'], bound(this.sortByColumnIndexHandler, this));

        /** @inherited */
        this.initialized = true;

        this.emitter.emit('sort-initialized', tf, this);
    }

    /**
     * Sort specified column
     * @param {Number} colIdx Column index
     * @param {Boolean} desc Optional: descending manner
     */
    sortByColumnIndex(colIdx, desc) {
        this.stt.sort(colIdx, desc);
    }

    /** @private */
    sortByColumnIndexHandler(tf, colIdx, desc) {
        this.sortByColumnIndex(colIdx, desc);
    }

    /**
     * Whether the sort headers render through `<tf-sort-header>`.
     * External async triggers keep the legacy trigger path. The
     * `images_path` and `image_*` options style the legacy
     * `<img class="sort-arrow">`; the element path uses the shipped theme
     * images through `::part(icon)`.
     * @returns {Boolean}
     * @private
     */
    canUseCE() {
        // TODO(#965): remove the legacy header path once the legacy
        // webpack pipeline is retired.
        if (this.asyncSort && this.triggerIds.length > 0) {
            return false;
        }
        const SortHeader = typeof customElements === 'undefined' ?
            null : customElements.get(SORT_HEADER_TAG);
        return Boolean(SortHeader &&
            typeof SortHeader.prototype.setSortDirection === 'function' &&
            typeof SortHeader.prototype.getSortDirection === 'function');
    }

    /**
     * Build a sortable header through `<tf-sort-header>`.
     * @param {HTMLElement} cell Header cell
     * @param {Number} colIndex Column index
     * @param {Function} onclick SortableTable click handler
     * @private
     */
    initHeaderCE(cell, colIndex, onclick) {
        if (!(colIndex in this.sortHeaderAriaSorts)) {
            this.sortHeaderAriaSorts[colIndex] =
                cell.getAttribute('aria-sort');
        }
        const sortHeader = document.createElement(SORT_HEADER_TAG);
        sortHeader.style.display = 'block';
        if (this.tf.gridLayout || this.tf.responsive) {
            sortHeader.setAttribute('inline-indicator', '');
        }
        while (cell.firstChild) {
            sortHeader.appendChild(cell.firstChild);
        }
        cell.appendChild(sortHeader);

        this.sortHeaderClickEvts[colIndex] = onclick;
        addEvt(sortHeader, 'click', onclick);
        this.sortHeaders[colIndex] = sortHeader;
    }

    /**
     * Build a sortable header with the legacy indicator image.
     * @param {HTMLElement} cell Header cell
     * @param {Number} colIndex Column index
     * @param {Function} onclick SortableTable click handler
     * @private
     */
    initHeaderLegacy(cell, colIndex, onclick) {
        if (!(colIndex in this.sortHeaderCursors)) {
            this.sortHeaderCursors[colIndex] = cell.style.cursor;
        }
        cell.style.cursor = 'pointer';
        const img = createElm('img',
            ['src', this.imgPath + this.imgBlank]);
        cell.appendChild(img);
        this.sortHeaderImgs[colIndex] = img;
        addEvt(cell, 'click', onclick);
    }

    /**
     * Set SortableTable overrides for TableFilter integration
     */
    overrideSortableTable() {
        let adpt = this,
            tf = this.tf;

        /**
         * Overrides headerOnclick method in order to handle th event
         * @param  {Object} e [description]
         */
        SortableTable.prototype.headerOnclick = function (evt) {
            if (!adpt.initialized) {
                return;
            }

            // find Header element
            let el = evt.target || evt.srcElement;

            while (el.tagName !== CELL_TAG && el.tagName !== HEADER_TAG) {
                el = el.parentNode;
            }

            this.sort(
                SortableTable.msie ?
                    SortableTable.getCellIndex(el) : el.cellIndex
            );
        };

        /**
         * Overrides getCellIndex IE returns wrong cellIndex when columns are
         * hidden
         * @param  {Object} oTd TD element
         * @return {Number}     Cell index
         */
        SortableTable.getCellIndex = function (oTd) {
            let cells = oTd.parentNode.cells,
                l = cells.length, i;
            for (i = 0; cells[i] !== oTd && i < l; i++) { }
            return i;
        };

        /**
         * Overrides initHeader in order to handle filters row position
         * @param  {Array} oSortTypes
         */
        SortableTable.prototype.initHeader = function (oSortTypes) {
            let stt = this;
            if (!stt.tHead) {
                if (tf.gridLayout) {
                    stt.tHead = tf.feature('gridLayout').headTbl.tHead;
                } else {
                    return;
                }
            }

            stt.headersRow = tf.headersRow;
            if (!stt.tHead.rows[stt.headersRow]) {
                stt.headersRow = 0;
            }
            let cells = stt.tHead.rows[stt.headersRow].cells;
            stt.sortTypes = oSortTypes || [];
            let l = cells.length;
            let c;

            for (let i = 0; i < l; i++) {
                c = cells[i];
                if (stt.sortTypes[i] !== null && stt.sortTypes[i] !== 'None') {
                    if (adpt.canUseCE()) {
                        adpt.initHeaderCE(c, i, stt._headerOnclick);
                    } else {
                        adpt.initHeaderLegacy(c, i, stt._headerOnclick);
                    }
                    if (stt.sortTypes[i] !== null) {
                        c.setAttribute('_sortType', stt.sortTypes[i]);
                    }
                } else {
                    c.setAttribute('_sortType', 'None');
                    c._sortType = 'None';
                }
            }
            stt.updateHeaderArrows();
        };

        /**
         * Overrides uninitHeader to restore projected header content and
         * detach sort-header triggers before the base removes the cell's
         * last child.
         */
        SortableTable.prototype.uninitHeader = function () {
            let stt = this;
            if (!stt.tHead) {
                return;
            }
            let row = stt.tHead.rows[stt.headersRow] || stt.tHead.rows[0];
            if (!row) {
                return;
            }
            let cells = row.cells;
            for (let i = 0; i < cells.length; i++) {
                let c = cells[i];
                let sortHeader = adpt.sortHeaders[i];
                if (sortHeader && c.contains(sortHeader)) {
                    const handler = adpt.sortHeaderClickEvts[i];
                    if (handler) {
                        sortHeader.removeEventListener('click', handler);
                    }
                    while (sortHeader.firstChild) {
                        c.insertBefore(sortHeader.firstChild, sortHeader);
                    }
                    c.removeChild(sortHeader);
                    c._sortType = null;
                    c.removeAttribute('_sortType');
                    continue;
                }
                let sortType = c.getAttribute('_sortType');
                if (sortType !== null && sortType !== 'None') {
                    const sortImg = adpt.sortHeaderImgs[i];
                    if (sortImg && sortImg.parentNode === c) {
                        c.removeChild(sortImg);
                    }
                    if (typeof c.removeEventListener !== 'undefined') {
                        c.removeEventListener('click', stt._headerOnclick,
                            false);
                    } else if (typeof c.detachEvent !== 'undefined') {
                        c.detachEvent('onclick', stt._headerOnclick);
                    }
                    if (i in adpt.sortHeaderCursors) {
                        c.style.cursor = adpt.sortHeaderCursors[i];
                    }
                    c._sortType = null;
                    c.removeAttribute('_sortType');
                }
            }
        };

        /**
         * Overrides updateHeaderArrows in order to handle arrows indicators
         */
        SortableTable.prototype.updateHeaderArrows = function () {
            let stt = this;
            let cells, l, img;

            // external headers
            if (adpt.asyncSort && adpt.triggerIds.length > 0) {
                let triggers = adpt.triggerIds;
                cells = [];
                l = triggers.length;
                for (let j = 0; j < l; j++) {
                    cells.push(elm(triggers[j]));
                }
            } else {
                if (!this.tHead) {
                    return;
                }
                const row = stt.tHead.rows[stt.headersRow] || stt.tHead.rows[0];
                if (!row) {
                    return;
                }
                cells = row.cells;
                l = cells.length;
            }
            for (let i = 0; i < l; i++) {
                let cell = cells[i];
                if (!cell) {
                    continue;
                }
                let cellAttr = cell.getAttribute('_sortType');
                if (cellAttr !== null && cellAttr !== 'None') {
                    let sortHeader = adpt.sortHeaders[i];
                    if (sortHeader && cell.contains(sortHeader)) {
                        sortHeader.setSortDirection(
                            i === stt.sortColumn ?
                                (this.descending ? 'descending' : 'ascending') :
                                'none'
                        );
                        continue;
                    }
                    img = cell.lastChild || cell;
                    if (img.nodeName.toLowerCase() !== 'img') {
                        img = createElm('img',
                            ['src', adpt.imgPath + adpt.imgBlank]);
                        cell.appendChild(img);
                    }
                    if (i === stt.sortColumn) {
                        img.className = adpt.imgClassName + ' ' +
                            (this.descending ?
                                adpt.imgDescClassName :
                                adpt.imgAscClassName);
                    } else {
                        img.className = adpt.imgClassName;
                    }
                }
            }
        };

        /**
         * Overrides getRowValue for custom key value feature
         * @param  {Object} oRow    Row element
         * @param  {String} sType
         * @param  {Number} nColumn
         * @return {String}
         */
        SortableTable.prototype.getRowValue = function (oRow, sType, nColumn) {
            let stt = this;
            // if we have defined a custom getRowValue use that
            let sortTypeInfo = stt._sortTypeInfo[sType];
            if (sortTypeInfo && sortTypeInfo.getRowValue) {
                return sortTypeInfo.getRowValue(oRow, nColumn);
            }
            let c = oRow.cells[nColumn];
            let s = SortableTable.getInnerText(c);
            return stt.getValueFromString(s, sType);
        };

        /**
         * Overrides getInnerText in order to avoid Firefox unexpected sorting
         * behaviour with untrimmed text elements
         * @param  {Object} cell DOM element
         * @return {String}       DOM element inner text
         */
        SortableTable.getInnerText = function (cell) {
            if (!cell) {
                return;
            }
            if (cell.getAttribute(adpt.customKey)) {
                return cell.getAttribute(adpt.customKey);
            } else {
                return tf.getCellValue(cell);
            }
        };
    }

    /**
     * Adds a sort type
     */
    addSortType(...args) {
        // Extract the arguments
        let [id, caster, sorter, getRowValue] = args;
        SortableTable.prototype.addSortType(id, caster, sorter, getRowValue);
    }

    /**
     * Sets the sort types on a column basis
     * @private
     */
    setSortTypes() {
        let tf = this.tf,
            sortTypes = this.sortTypes,
            _sortTypes = [];

        tf.eachCol((i) => {
            let colType;
            if (sortTypes[i]) {
                colType = sortTypes[i];
                if (isObj(colType)) {
                    if (colType.type === DATE) {
                        colType = this._addDateType(i, sortTypes);
                    }
                    else if (colType.type === FORMATTED_NUMBER) {
                        let decimal = colType.decimal || tf.decimalSeparator;
                        colType = this._addNumberType(i, decimal);
                    }
                } else {
                    colType = colType.toLowerCase();
                    if (colType === DATE) {
                        colType = this._addDateType(i, sortTypes);
                    }
                    else if (colType === FORMATTED_NUMBER ||
                        colType === NUMBER) {
                        colType = this._addNumberType(i, tf.decimalSeparator);
                    }
                    else if (colType === NONE) {
                        // TODO: normalise 'none' vs 'None'
                        colType = 'None';
                    }
                }
            } else {
                colType = sortTypes[i] === null ? null : STRING;
            }
            _sortTypes.push(colType);
        });

        //Public TF method to add sort type

        //Custom sort types
        this.addSortType('caseinsensitivestring', SortableTable.toUpperCase);
        this.addSortType(STRING);
        this.addSortType(IP_ADDRESS, ipAddress, sortIP);

        this.stt = new SortableTable(tf.dom(), _sortTypes);

        /*** external table headers adapter ***/
        if (this.asyncSort && this.triggerIds.length > 0) {
            let triggers = this.triggerIds;
            for (let j = 0; j < triggers.length; j++) {
                if (triggers[j] === null) {
                    continue;
                }
                let trigger = elm(triggers[j]);
                if (trigger) {
                    trigger.style.cursor = 'pointer';

                    addEvt(trigger, 'click', (evt) => {
                        let elm = evt.target;
                        this.stt.asyncSort(triggers.indexOf(elm.id));
                    });
                    trigger.setAttribute('_sortType', _sortTypes[j]);
                }
            }
        }
    }

    _addDateType(colIndex, types) {
        let tf = this.tf;
        let dateType = tf.feature('dateType');
        let locale = dateType.getOptions(colIndex, types).locale || tf.locale;
        let colType = `${DATE}-${locale}`;

        this.addSortType(colType, (value) => {
            let parsedDate = dateType.parse(value, locale);
            // Invalid date defaults to Wed Feb 04 -768 11:00:00
            return isNaN(+parsedDate) ? new Date(-86400000000000) : parsedDate;
        });
        return colType;
    }

    _addNumberType(colIndex, decimal) {
        let colType = `${FORMATTED_NUMBER}${decimal === '.' ? '' : '-custom'}`;

        this.addSortType(colType, (value) => {
            return parseNb(value, decimal);
        });
        return colType;
    }

    /**
     * Remove extension
     */
    destroy() {
        if (!this.initialized) {
            return;
        }
        let tf = this.tf;
        this.emitter.off(['sort'], bound(this.sortByColumnIndexHandler, this));
        this.sorted = false;
        const sortHeaderCells = this.sortHeaders.map(
            (sortHeader) => sortHeader ? sortHeader.parentNode : null);
        this.stt.destroy();

        const count = Math.max(tf.getFiltersId().length,
            this.sortHeaders.length, this.sortHeaderCursors.length);
        for (let idx = 0; idx < count; idx++) {
            let header = sortHeaderCells[idx] || null;
            if (!header) {
                try {
                    header = tf.getHeaderElement(idx);
                } catch (e) {
                    header = null;
                }
            }
            if (!header) {
                continue;
            }
            const sortHeader = this.sortHeaders[idx];
            if (sortHeader) {
                const handler = this.sortHeaderClickEvts[idx];
                if (handler) {
                    sortHeader.removeEventListener('click', handler);
                }
                if (header.contains(sortHeader)) {
                    while (sortHeader.firstChild) {
                        header.insertBefore(sortHeader.firstChild, sortHeader);
                    }
                    header.removeChild(sortHeader);
                }
                const ariaSort = this.sortHeaderAriaSorts[idx];
                if (ariaSort === null || ariaSort === undefined) {
                    header.removeAttribute('aria-sort');
                } else {
                    header.setAttribute('aria-sort', ariaSort);
                }
                continue;
            }
            if (idx in this.sortHeaderCursors) {
                header.style.cursor = this.sortHeaderCursors[idx];
            }
            const sortImg = this.sortHeaderImgs[idx];
            if (sortImg && sortImg.parentNode === header) {
                header.removeChild(sortImg);
            } else if (idx in this.sortHeaderCursors &&
                !(idx in this.sortHeaderImgs)) {
                let img = tag(header, 'img');
                for (let i = img.length - 1; i >= 0; i--) {
                    if (img[i].parentNode === header &&
                        img[i].className.split(' ').indexOf(
                            this.imgClassName) >= 0) {
                        header.removeChild(img[i]);
                    }
                }
            }
        }
        this.sortHeaders = [];
        this.sortHeaderClickEvts = [];
        this.sortHeaderAriaSorts = [];
        this.sortHeaderCursors = [];
        this.sortHeaderImgs = [];
        this.initialized = false;
    }

}

AdapterSortableTable.meta = {altName: 'sort'};

//Converters
function ipAddress(value) {
    let vals = value.split('.');
    // eslint-disable-next-line no-unused-vars
    for (let x in vals) {
        let val = vals[x];
        while (3 > val.length) {
            val = '0' + val;
        }
        vals[x] = val;
    }
    return vals.join('.');
}

function sortIP(a, b) {
    let aa = ipAddress(a.value.toLowerCase());
    let bb = ipAddress(b.value.toLowerCase());
    if (aa === bb) {
        return 0;
    } else if (aa < bb) {
        return -1;
    } else {
        return 1;
    }
}
