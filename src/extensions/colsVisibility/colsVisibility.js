import {Feature} from '../../feature';
import {
    addClass, removeClass, createCheckItem, createElm, elm, removeElm,
    getText, tag
} from '../../dom';
import {isUndef, EMPTY_FN, isNull} from '../../types';
import {addEvt, targetEvt, removeEvt} from '../../event';
import {root} from '../../root';
import {NONE} from '../../const';
import {
    defaultsBool, defaultsStr, defaultsFn, defaultsNb, defaultsArr
} from '../../settings';
import {RIGHT} from '../../modules/toolbar';
import {sanitizeHtml} from '../../sanitize';
import {
    FOCUSABLE as FOCUSABLE_TRIGGER
} from '../../components/focusable.js';

/**
 * Default CSS class names of the legacy columns manager markup. The
 * element reproduces these looks in its shadow parts, so a configured
 * value other than the default keeps the legacy structure.
 * @type {Object}
 */
const LEGACY_CSS_CLASSES = {
    btn: 'colVis',
    span: 'colVisSpan',
    cont: 'colVisCont',
    list: 'cols_checklist',
    item: 'cols_checklist_item',
    selectedItem: 'cols_checklist_slc_item'
};

/**
 * Columns Visibility extension
 */
export default class ColsVisibility extends Feature {

    /**
     * Creates an instance of ColsVisibility
     * @param {TableFilter} tf TableFilter instance
     * @param {Object} Configuration object
     */
    constructor(tf, f) {
        super(tf, ColsVisibility);

        // Configuration object
        let cfg = this.config;

        /**
         * Module name
         * @type {String}
         */
        this.name = f.name;

        /**
         * Module description
         * @type {String}
         */
        this.desc = defaultsStr(f.description, 'Columns visibility manager');

        /**
         * show/hide columns container element
         * @private
         */
        this.spanEl = null;

        /**
         * show/hide columns button element
         * @private
         */
        this.btnEl = null;

        /**
         * show/hide columns main container element
         * @private
         */
        this.contEl = null;

        /**
         * `<tf-cols-visibility>` host element
         * @type {DOMElement}
         * @private
         */
        this.el = null;

        /**
         * Bound `<tf-cols-visibility>` event handlers
         * @private
         */
        this.ceEvt = null;

        /**
         * Bound `hide-column` emitter handler
         * @private
         */
        this._onHideColumn = (tf, colIndex) => this.hideCol(colIndex);

        /**
         * Enable tick to hide a column, defaults to true
         * @type {Boolean}
         */
        this.tickToHide = defaultsBool(f.tick_to_hide, true);

        /**
         * Enable columns manager UI, defaults to true
         * @type {Boolean}
         */
        this.manager = defaultsBool(f.manager, true);

        /**
         * Headers HTML table reference only if headers are external
         * @type {DOMElement}
         */
        this.headersTbl = f.headers_table || null;

        /**
         * Headers row index only if headers are external
         * @type {Number}
         */
        this.headersIndex = defaultsNb(f.headers_index, 1);

        /**
         * ID of main container element
         * @type {String}
         */
        this.contElTgtId = defaultsStr(f.container_target_id, null);

        /**
         * Alternative text for column headers in column manager UI
         * @type {Array}
         */
        this.headersText = defaultsArr(f.headers_text, []);

        /**
         * ID of button's container element
         * @type {String}
         */
        this.btnTgtId = defaultsStr(f.btn_target_id, null);

        /**
         * Button's text, defaults to Columns&#9660;
         * @type {String}
         */
        this.btnText = defaultsStr(f.btn_text, 'Columns&#9660;');

        /**
         * Button's inner HTML
         * @type {String}
         */
        this.btnHtml = defaultsStr(f.btn_html, null);

        /**
         * Css class for button
         * @type {String}
         */
        this.btnCssClass = defaultsStr(f.btn_css_class,
            LEGACY_CSS_CLASSES.btn);

        /**
         * Columns manager UI close link text, defaults to 'Close'
         * @type {String}
         */
        this.btnCloseText = defaultsStr(f.btn_close_text, 'Close');

        /**
         * Columns manager UI close link HTML
         * @type {String}
         */
        this.btnCloseHtml = defaultsStr(f.btn_close_html, null);

        /**
         * Css for columns manager UI close link
         * @type {String}
         */
        this.btnCloseCssClass = defaultsStr(f.btn_close_css_class,
            this.btnCssClass);

        /**
         * Extension's stylesheet filename
         * @type {String}
         */
        this.stylesheet = defaultsStr(f.stylesheet, 'colsVisibility.css');

        /**
         * Css for columns manager UI span
         * @type {String}
         */
        this.spanCssClass = defaultsStr(f.span_css_class,
            LEGACY_CSS_CLASSES.span);

        /**
         * Css for columns manager UI main container
         * @type {String}
         */
        this.contCssClass = defaultsStr(f.cont_css_class,
            LEGACY_CSS_CLASSES.cont);

        /**
         * Css for columns manager UI checklist (ul)
         * @type {String}
         */
        this.listCssClass = defaultsStr(cfg.list_css_class,
            LEGACY_CSS_CLASSES.list);

        /**
         * Css for columns manager UI checklist item (li)
         * @type {String}
         */
        this.listItemCssClass = defaultsStr(cfg.checklist_item_css_class,
            LEGACY_CSS_CLASSES.item);

        /**
         * Css for columns manager UI checklist item selected state (li)
         * @type {String}
         */
        this.listSlcItemCssClass = defaultsStr(
            cfg.checklist_selected_item_css_class,
            LEGACY_CSS_CLASSES.selectedItem
        );

        /**
         * Text preceding the columns list, defaults to 'Hide' or 'Show'
         * depending on tick mode (tick_to_hide option)
         * @type {String}
         */
        this.text = defaultsStr(f.text, this.tickToHide ? 'Hide: ' : 'Show: ');

        /**
         * List of columns indexes to be hidden at initialization
         * @type {Array}
         */
        this.atStart = defaultsArr(f.at_start, []);

        /**
         * Enable hover behaviour on columns manager button/link
         * @type {Boolean}
         */
        this.enableHover = Boolean(f.enable_hover);

        /**
         * Enable select all option, disabled by default
         * @type {Boolean}
         */
        this.enableTickAll = Boolean(f.enable_tick_all);

        /**
         * Text for select all option, defaults to 'Select all:'
         * @type {String}
         */
        this.tickAllText = defaultsStr(f.tick_all_text, 'Select all:');

        /**
         * Default position in toolbar ('left'|'center'|'right')
         * @type {String}
         */
        this.toolbarPosition = defaultsStr(f.toolbar_position, RIGHT);

        /**
         * List of indexes of hidden columns
         * @private
         */
        this.hiddenCols = [];

        /**
         * Bound mouseup wrapper
         * @private
         */
        this.boundMouseup = this.onMouseup.bind(this);

        /**
         * Callback fired when the extension is initialized
         * @type {Function}
         */
        this.onLoaded = defaultsFn(f.on_loaded, EMPTY_FN);

        /**
         * Callback fired before the columns manager is opened
         * @type {Function}
         */
        this.onBeforeOpen = defaultsFn(f.on_before_open, EMPTY_FN);

        /**
         * Callback fired after the columns manager is opened
         * @type {Function}
         */
        this.onAfterOpen = defaultsFn(f.on_after_open, EMPTY_FN);

        /**
         * Callback fired before the columns manager is closed
         * @type {Function}
         */
        this.onBeforeClose = defaultsFn(f.on_before_close, EMPTY_FN);

        /**
         * Callback fired after the columns manager is closed
         * @type {Function}
         */
        this.onAfterClose = defaultsFn(f.on_after_close, EMPTY_FN);

        /**
         * Callback fired before a column is hidden
         * @type {Function}
         */
        this.onBeforeColHidden = defaultsFn(f.on_before_col_hidden, EMPTY_FN);

        /**
         * Callback fired after a column is hidden
         * @type {Function}
         */
        this.onAfterColHidden = defaultsFn(f.on_after_col_hidden, EMPTY_FN);

        /**
         * Callback fired before a column is displayed
         * @type {Function}
         */
        this.onBeforeColDisplayed = defaultsFn(f.on_before_col_displayed,
            EMPTY_FN);

        /**
         * Callback fired after a column is displayed
         * @type {Function}
         */
        this.onAfterColDisplayed = defaultsFn(f.on_after_col_displayed,
            EMPTY_FN);

        //Grid layout support
        if (tf.gridLayout) {
            this.headersTbl = tf.feature('gridLayout').headTbl; //headers table
            this.headersIndex = 0; //headers index
        }

        //Loads extension stylesheet
        tf.import(f.name + 'Style', tf.getStylePath() + this.stylesheet, null,
            'link');

        this.enable();
    }

    /**
     * Mouse-up event handler handling popup auto-close behaviour
     * @private
     */
    onMouseup(evt) {
        let targetElm = targetEvt(evt);

        while (targetElm && targetElm !== this.contEl
            && targetElm !== this.btnEl) {
            targetElm = targetElm.parentNode;
        }

        if (targetElm !== this.contEl && targetElm !== this.btnEl) {
            this.toggle();
        }

        return;
    }

    /**
     * Toggle columns manager UI
     */
    toggle() {
        if (!this.isEnabled()) {
            return;
        }
        if (this.el) {
            this.el.setOpen(!this.el.hasAttribute('open'));
            return;
        }
        // ensure mouseup event handler is removed
        removeEvt(root, 'mouseup', this.boundMouseup);

        let contDisplay = this.contEl.style.display;

        if (contDisplay !== 'inline') {
            this.onBeforeOpen(this);
        }
        if (contDisplay === 'inline') {
            this.onBeforeClose(this);
        }

        this.contEl.style.display = contDisplay === 'inline' ?
            NONE : 'inline';

        if (contDisplay !== 'inline') {
            this.onAfterOpen(this);
            addEvt(root, 'mouseup', this.boundMouseup);
        }
        if (contDisplay === 'inline') {
            this.onAfterClose(this);
        }
    }

    /**
     * Disable colsVisibility and reflect the state on the
     * `<tf-cols-visibility>` host
     */
    disable() {
        super.disable();
        if (this.el) {
            this.el.setAttribute('disabled', '');
        }
    }

    /**
     * Enable colsVisibility and reflect the state on the
     * `<tf-cols-visibility>` host
     */
    enable() {
        super.enable();
        if (this.el) {
            this.el.removeAttribute('disabled');
        }
    }

    /**
     * Check an item in columns manager UI
     * @private
     */
    checkItem(lbl) {
        let li = lbl.parentNode;
        if (!li || !lbl) {
            return;
        }
        let isChecked = lbl.firstChild.checked;
        let colIndex = lbl.firstChild.getAttribute('id').split('_')[1];
        colIndex = parseInt(colIndex, 10);
        if (isChecked) {
            addClass(li, this.listSlcItemCssClass);
        } else {
            removeClass(li, this.listSlcItemCssClass);
        }

        this.setHidden(colIndex, this._hideForChecked(isChecked));
    }

    /**
     * Initializes ColsVisibility instance
     */
    init() {
        if (this.initialized || !this.manager) {
            return;
        }

        this.emitter.emit('initializing-extension', this,
            !isNull(this.btnTgtId));

        this.emitter.on(['hide-column'], this._onHideColumn);

        // TODO(#965): remove once the legacy webpack pipeline is retired.
        if (this.canUseCE()) {
            this.buildCE();
        } else {
            this.buildBtn();
            this.buildManager();
        }

        /** @inherited */
        this.initialized = true;

        this.emitter.emit('columns-visibility-initialized', this.tf, this);
        this.emitter.emit('extension-initialized', this);

        // Hide columns at start at very end of initialization, do not move
        // as order is important
        this._hideAtStart();
    }

    /**
     * Whether the extension renders through `<tf-cols-visibility>`.
     * A definition is accepted when it exposes the bridge methods and
     * the shadow parts the bridge renders into. Targets, hover mode,
     * custom close HTML and a CSS class other than the legacy default
     * keep the legacy structure. The span class is applied to the host,
     * so the element carries the configured value.
     * @returns {Boolean} True when the bridge renders through the element
     * @private
     */
    canUseCE() {
        const El = typeof customElements === 'undefined' ? null :
            customElements.get('tf-cols-visibility');
        if (!El ||
            typeof El.prototype.setOptions !== 'function' ||
            typeof El.prototype.setOpen !== 'function' ||
            typeof El.prototype.setColumnChecked !== 'function' ||
            typeof El.prototype.setText !== 'function' ||
            typeof El.prototype.setIntroText !== 'function' ||
            typeof El.prototype.setCloseText !== 'function' ||
            typeof El.prototype.setTickAllText !== 'function') {
            return false;
        }
        let probe;
        try {
            probe = document.createElement('tf-cols-visibility');
        } catch (e) {
            return false;
        }
        const shadow = probe.shadowRoot;
        if (!shadow ||
            !shadow.querySelector('slot[name="trigger"]') ||
            !shadow.querySelector('[part="trigger"]') ||
            !shadow.querySelector('[part="trigger-text"]') ||
            !shadow.querySelector('[part="popover"]') ||
            !shadow.querySelector('[part="intro"]') ||
            !shadow.querySelector('[part="list"]') ||
            !shadow.querySelector('[part="item-text"]') ||
            !shadow.querySelector('[part="close-text"]')) {
            return false;
        }
        return !this.btnTgtId && !this.contElTgtId && !this.enableHover &&
            !this.btnCloseHtml &&
            this.btnCssClass === LEGACY_CSS_CLASSES.btn &&
            this.btnCloseCssClass === this.btnCssClass &&
            this.contCssClass === LEGACY_CSS_CLASSES.cont &&
            this.listCssClass === LEGACY_CSS_CLASSES.list &&
            this.listItemCssClass === LEGACY_CSS_CLASSES.item &&
            this.listSlcItemCssClass === LEGACY_CSS_CLASSES.selectedItem;
    }

    /**
     * Read a configured HTML string as text.
     * @param {String} html Markup
     * @returns {String} Text content
     * @private
     */
    _htmlText(html) {
        const temp = createElm('div');
        temp.innerHTML = sanitizeHtml(html || '');
        return temp.textContent;
    }

    /**
     * Whether a checked state hides its column under the tick mode.
     * @param {Boolean} checked Checkbox state
     * @returns {Boolean} True when the column is hidden
     * @private
     */
    _hideForChecked(checked) {
        return Boolean((this.tickToHide && checked) ||
            (!this.tickToHide && !checked));
    }

    /**
     * Drive the `before` bridge callbacks from `<tf-cols-visibility>`
     * state changes, before the popover visibility changes
     * @param {CustomEvent} event Element `before-open-change` event
     * @private
     */
    _onCEBeforeOpenChange(event) {
        if (!event.detail) {
            return;
        }
        if (event.detail.open) {
            this.onBeforeOpen(this);
        } else {
            this.onBeforeClose(this);
        }
    }

    /**
     * Drive the `after` bridge callbacks from `<tf-cols-visibility>`
     * state changes, after the popover visibility changed
     * @param {CustomEvent} event Element `open-change` event
     * @private
     */
    _onCEOpenChange(event) {
        if (!event.detail) {
            return;
        }
        if (event.detail.open) {
            this.onAfterOpen(this);
        } else {
            this.onAfterClose(this);
        }
    }

    /**
     * Hide or show columns from `<tf-cols-visibility>` selections
     * @param {CustomEvent} event Element `selection-change` event
     * @private
     */
    _onCESelectionChange(event) {
        const detail = event.detail;
        if (!detail) {
            return;
        }
        const hide = this._hideForChecked(detail.checked);
        if (detail.tickAll) {
            this.tf.eachCol((i) => {
                if (this.isColHidden(i) !== hide) {
                    this.setHidden(i, hide);
                }
            });
            return;
        }
        const colIndex = parseInt(detail.value, 10);
        if (!isNaN(colIndex)) {
            this.setHidden(colIndex, hide);
        }
    }

    /**
     * Append the sanitised `btn_html` to the trigger slot, wrapping
     * non-focusable markup in a button.
     * @param {DOMElement} host `<tf-cols-visibility>` host
     * @private
     */
    _appendTriggerCE(host) {
        const wrapper = createElm('span');
        wrapper.innerHTML = sanitizeHtml(this.btnHtml);
        const nodes = [];
        while (wrapper.firstChild) {
            nodes.push(wrapper.removeChild(wrapper.firstChild));
        }
        if (!nodes.length) {
            host.setText(this._htmlText(this.btnText));
            return;
        }
        const focusable = nodes.some((node) =>
            node.nodeType === 1 &&
            (node.matches(FOCUSABLE_TRIGGER) ||
                node.querySelector(FOCUSABLE_TRIGGER)));
        if (!focusable) {
            const button = createElm('button');
            button.type = 'button';
            button.slot = 'trigger';
            nodes.forEach((node) => button.appendChild(node));
            host.appendChild(button);
        } else {
            nodes.forEach((node) => {
                if (node.nodeType === 1) {
                    node.slot = 'trigger';
                    host.appendChild(node);
                } else if (node.nodeType === 3 &&
                    node.textContent.trim()) {
                    const text = createElm('span');
                    text.slot = 'trigger';
                    text.appendChild(node);
                    host.appendChild(text);
                }
            });
        }
        if (!this._ceTriggerName(host)) {
            this._applyCETriggerLabel(host);
        }
    }

    /**
     * Read the accessible name of the first slotted trigger
     * @param {DOMElement} host `<tf-cols-visibility>` host
     * @returns {String} Trigger name, or an empty string
     * @private
     */
    _ceTriggerName(host) {
        const triggers = host.querySelectorAll('[slot="trigger"]');
        for (let i = 0; i < triggers.length; i++) {
            const el = triggers[i];
            const label = (el.getAttribute('aria-label') || '').trim();
            if (label) {
                return label;
            }
            const text = (el.textContent || '').trim();
            if (text) {
                return text;
            }
            const image = el.querySelector('img[alt]') ||
                (el.matches('img[alt]') ? el : null);
            const alt = image ?
                (image.getAttribute('alt') || '').trim() : '';
            if (alt) {
                return alt;
            }
        }
        return '';
    }

    /**
     * Name the first slotted trigger without an accessible name
     * @param {DOMElement} host `<tf-cols-visibility>` host
     * @private
     */
    _applyCETriggerLabel(host) {
        const label = this._htmlText(this.btnText);
        if (!label) {
            return;
        }
        const triggers = host.querySelectorAll('[slot="trigger"]');
        for (let i = 0; i < triggers.length; i++) {
            const el = triggers[i];
            const target = el.matches(FOCUSABLE_TRIGGER) ?
                el : el.querySelector(FOCUSABLE_TRIGGER);
            if (target && !target.hasAttribute('aria-label')) {
                target.setAttribute('aria-label', label);
                return;
            }
        }
    }

    /**
     * Build the columns manager UI using `<tf-cols-visibility>`
     * @private
     */
    buildCE() {
        const tf = this.tf;
        const host = document.createElement('tf-cols-visibility');
        host.className = this.spanCssClass;
        host.setAttribute('tooltip', this.desc);
        if (!this.btnHtml) {
            host.setText(this._htmlText(this.btnText));
        } else {
            this._appendTriggerCE(host);
        }
        host.setIntroText(this._htmlText(this.text));
        host.setCloseText(this._htmlText(this.btnCloseText));
        if (this.enableTickAll) {
            host.setAttribute('enable-tick-all', '');
            host.setTickAllText(this.tickAllText);
        }

        const tbl = this.headersTbl || tf.dom();
        const headerIndex = this.headersTbl ?
            this.headersIndex : tf.getHeadersRowIndex();
        const headerRow = tbl.rows[headerIndex];
        const entries = [];
        tf.eachCol((i) => {
            const cell = headerRow.cells[i];
            if (!cell) {
                return;
            }
            const cellText = this.headersText[i] || this._getHeaderText(cell);
            entries.push({
                value: i,
                text: cellText,
                checked: this.tickToHide ?
                    this.isColHidden(i) : !this.isColHidden(i)
            });
        });
        host.setOptions(entries);

        this.ceEvt = {
            beforeOpenChange: (event) =>
                this._onCEBeforeOpenChange(event),
            openChange: (event) => this._onCEOpenChange(event),
            selectionChange: (event) => this._onCESelectionChange(event)
        };
        addEvt(host, 'before-open-change', this.ceEvt.beforeOpenChange);
        addEvt(host, 'open-change', this.ceEvt.openChange);
        addEvt(host, 'selection-change', this.ceEvt.selectionChange);

        // Container element (rdiv) in the legacy position
        const targetEl = tf.feature('toolbar').container(this.toolbarPosition);
        const firstChild = targetEl.firstChild;
        firstChild.parentNode.insertBefore(host, firstChild);

        this.el = host;
        this.spanEl = host;
        this.btnEl = host;
        this.contEl = host;

        this.onLoaded(this);
    }

    /**
     * Build main button UI
     */
    buildBtn() {
        if (this.btnEl) {
            return;
        }
        let tf = this.tf;
        let span = createElm('span');
        span.className = this.spanCssClass;

        // Container element (rdiv or custom element)
        let targetEl = !this.btnTgtId ?
            tf.feature('toolbar').container(this.toolbarPosition) :
            elm(this.btnTgtId);

        if (!this.btnTgtId) {
            let firstChild = targetEl.firstChild;
            firstChild.parentNode.insertBefore(span, firstChild);
        } else {
            targetEl.appendChild(span);
        }

        if (!this.btnHtml) {
            let btn = createElm('a', ['href', 'javascript:;']);
            btn.className = this.btnCssClass;
            btn.title = this.desc;

            btn.innerHTML = sanitizeHtml(this.btnText);
            span.appendChild(btn);
            if (!this.enableHover) {
                addEvt(btn, 'click', (evt) => this.toggle(evt));
            } else {
                addEvt(btn, 'mouseover', (evt) => this.toggle(evt));
            }
        } else { // Custom html
            span.innerHTML = sanitizeHtml(this.btnHtml);
            let colVisEl = span.firstChild;
            if (!this.enableHover) {
                addEvt(colVisEl, 'click', (evt) => this.toggle(evt));
            } else {
                addEvt(colVisEl, 'mouseover', (evt) => this.toggle(evt));
            }
        }

        this.spanEl = span;
        this.btnEl = this.spanEl.firstChild;

        this.onLoaded(this);
    }

    /**
     * Build columns manager UI
     */
    buildManager() {
        let tf = this.tf;

        let container = !this.contElTgtId ?
            createElm('div') :
            elm(this.contElTgtId);
        container.className = this.contCssClass;

        //Extension description
        let extNameLabel = createElm('p');
        extNameLabel.innerHTML = sanitizeHtml(this.text);
        container.appendChild(extNameLabel);

        //Headers list
        let ul = createElm('ul');
        ul.className = this.listCssClass;

        let tbl = this.headersTbl || tf.dom();
        let headerIndex = this.headersTbl ?
            this.headersIndex : tf.getHeadersRowIndex();
        let headerRow = tbl.rows[headerIndex];

        //Tick all option
        if (this.enableTickAll) {
            let li = createCheckItem('col__' + tf.id, this.tickAllText,
                this.tickAllText);
            addClass(li, this.listItemCssClass);
            ul.appendChild(li);
            li.check.checked = !this.tickToHide;

            addEvt(li.check, 'click', () => {
                tf.eachCol((h) => {
                    let itm = elm('col_' + h + '_' + tf.id);
                    if (itm && li.check.checked !== itm.checked) {
                        itm.click();
                        itm.checked = li.check.checked;
                    }
                });
            });
        }

        tf.eachCol((i) => {
            let cell = headerRow.cells[i];
            if (!cell) {
                return;
            }
            let cellText = this.headersText[i] || this._getHeaderText(cell);
            let liElm = createCheckItem('col_' + i + '_' + tf.id, cellText,
                cellText);
            addClass(liElm, this.listItemCssClass);
            liElm.check.checked = this.tickToHide ?
                this.isColHidden(i) : !this.isColHidden(i);
            if (liElm.check.checked) {
                addClass(liElm, this.listSlcItemCssClass);
            }
            ul.appendChild(liElm);

            addEvt(liElm.check, 'click', (evt) => {
                let elm = targetEvt(evt);
                let lbl = elm.parentNode;
                this.checkItem(lbl);
            });
        });

        //separator
        let p = createElm('p', ['align', 'center']);
        let btn;
        //Close link
        if (!this.btnCloseHtml) {
            btn = createElm('a', ['href', 'javascript:;']);
            btn.className = this.btnCloseCssClass;
            btn.innerHTML = sanitizeHtml(this.btnCloseText);
            addEvt(btn, 'click', (evt) => this.toggle(evt));
            p.appendChild(btn);
        } else {
            p.innerHTML = sanitizeHtml(this.btnCloseHtml);
            btn = p.firstChild;
            addEvt(btn, 'click', (evt) => this.toggle(evt));
        }

        container.appendChild(ul);
        container.appendChild(p);

        this.btnEl.parentNode.insertBefore(container, this.btnEl);
        this.contEl = container;
    }

    /**
     * Hide or show specified columns
     * @param {Number} colIndex Column index
     * @param {Boolean} hide    Hide column if true or show if false
     */
    setHidden(colIndex, hide) {
        let tf = this.tf;
        let tbl = tf.dom();

        if (hide) {
            this.onBeforeColHidden(this, colIndex);
        } else {
            this.onBeforeColDisplayed(this, colIndex);
        }

        this._hideElements(tbl, colIndex, hide);
        if (this.headersTbl) {
            this._hideElements(this.headersTbl, colIndex, hide);
        }

        let hiddenCols = this.hiddenCols;
        let itemIndex = hiddenCols.indexOf(colIndex);
        if (hide) {
            if (itemIndex === -1) {
                this.hiddenCols.push(colIndex);
            }
        } else {
            if (itemIndex !== -1) {
                this.hiddenCols.splice(itemIndex, 1);
            }
        }

        if (hide) {
            this.onAfterColHidden(this, colIndex);
            this.emitter.emit('column-hidden', tf, this, colIndex,
                this.hiddenCols);
        } else {
            this.onAfterColDisplayed(this, colIndex);
            this.emitter.emit('column-shown', tf, this, colIndex,
                this.hiddenCols);
        }
    }

    /**
     * Show specified column
     * @param  {Number} colIndex Column index
     */
    showCol(colIndex) {
        if (isUndef(colIndex) || !this.isColHidden(colIndex)) {
            return;
        }
        if (this.el) {
            this.el.setColumnChecked(colIndex, !this.tickToHide);
            this.setHidden(colIndex, false);
            return;
        }
        if (this.manager && this.contEl) {
            let itm = elm('col_' + colIndex + '_' + this.tf.id);
            if (itm) {
                itm.click();
            }
        } else {
            this.setHidden(colIndex, false);
        }
    }

    /**
     * Hide specified column
     * @param  {Number} colIndex Column index
     */
    hideCol(colIndex) {
        if (isUndef(colIndex) || this.isColHidden(colIndex)) {
            return;
        }
        if (this.el) {
            this.el.setColumnChecked(colIndex, this.tickToHide);
            this.setHidden(colIndex, true);
            return;
        }
        if (this.manager && this.contEl) {
            let itm = elm('col_' + colIndex + '_' + this.tf.id);
            if (itm) {
                itm.click();
            }
        } else {
            this.setHidden(colIndex, true);
        }
    }

    /**
     * Determine if specified column is hidden
     * @param  {Number} colIndex Column index
     */
    isColHidden(colIndex) {
        if (this.hiddenCols.indexOf(colIndex) !== -1) {
            return true;
        }
        return false;
    }

    /**
     * Toggle visibility of specified column
     * @param  {Number} colIndex Column index
     */
    toggleCol(colIndex) {
        if (isUndef(colIndex) || this.isColHidden(colIndex)) {
            this.showCol(colIndex);
        } else {
            this.hideCol(colIndex);
        }
    }

    /**
     * Return the indexes of the columns currently hidden
     * @return {Array} column indexes
     */
    getHiddenCols() {
        return this.hiddenCols;
    }

    /**
     * Remove the columns manager
     */
    destroy() {
        if (!this.initialized) {
            return;
        }
        this.emitter.off(['hide-column'], this._onHideColumn);
        removeEvt(root, 'mouseup', this.boundMouseup);
        if (this.el) {
            if (this.ceEvt) {
                removeEvt(this.el, 'before-open-change',
                    this.ceEvt.beforeOpenChange);
                removeEvt(this.el, 'open-change', this.ceEvt.openChange);
                removeEvt(this.el, 'selection-change',
                    this.ceEvt.selectionChange);
            }
            removeElm(this.el);
            this.el = null;
            this.ceEvt = null;
            this.spanEl = null;
            this.btnEl = null;
            this.contEl = null;
            this.initialized = false;
            return;
        }
        if (elm(this.contElTgtId)) {
            elm(this.contElTgtId).innerHTML = '';
        } else {
            this.contEl.innerHTML = '';
            removeElm(this.contEl);
            this.contEl = null;
        }
        this.btnEl.innerHTML = '';
        removeElm(this.btnEl);
        this.btnEl = null;

        this.initialized = false;
    }

    _getHeaderText(cell) {
        if (!cell.hasChildNodes) {
            return '';
        }

        for (let i = 0; i < cell.childNodes.length; i++) {
            let n = cell.childNodes[i];
            if (n.nodeType === 3) {
                return n.nodeValue;
            } else if (n.nodeType === 1) {
                if (n.id && n.id.indexOf('popUp') !== -1) {
                    continue;
                } else {
                    return getText(n);
                }
            }
            continue;
        }
        return '';
    }

    _hideElements(tbl, colIdx, hide) {
        this._hideCells(tbl, colIdx, hide);
        this._hideCol(tbl, colIdx, hide);
    }

    _hideCells(tbl, colIdx, hide) {
        for (let i = 0; i < tbl.rows.length; i++) {
            let row = tbl.rows[i];
            let cell = row.cells[colIdx];
            if (cell) {
                cell.style.display = hide ? NONE : '';
            }
        }
    }

    _hideCol(tbl, colIdx, hide) {
        let colElms = tag(tbl, 'col');
        if (colElms.length === 0) {
            return;
        }
        colElms[colIdx].style.display = hide ? NONE : '';
    }

    _hideAtStart() {
        this.atStart.forEach((colIdx) => {
            this.hideCol(colIdx);
        });
    }
}
