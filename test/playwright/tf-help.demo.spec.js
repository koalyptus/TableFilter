// Component demo gate: the demo page mounts <tf-help> through the Help
// bridge in a real TableFilter page — the dedicated template — with the
// trigger, the instructions slot and the native dialog working from
// config. The page lives in static/templates/ and is built into the
// gitignored demos/ by grunt build-demos; the Vite dev server that
// serves the repo root compiles the element module it imports. Fails
// CI on regression.
const { test, expect } = require('./coverage');
const { legacyOverlayProbe } = require('./legacyOverlayProbe');

const DEMO_PAGE = 'demos/tf-help.html';

test(`help mounts through the bridge: ${DEMO_PAGE}`, async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(`/${DEMO_PAGE}`);

    // Waits until the deferred module registers the element.
    await page.waitForFunction(
        () => Boolean(customElements.get('tf-help'))
    );

    await page.waitForSelector('tf-help [part="trigger"]', {
        timeout: 15000
    });

    // The rows counter routes through the element as well.
    await expect(page.locator('tf-rows-counter')).toHaveCount(1);

    // The status bar routes through the element as well.
    await expect(page.locator('tf-status')).toHaveCount(1);

    // The no-results message routes through the element as well
    // (#1111): the host carries the legacy class and the default
    // content through the slot, and sits directly after the table
    // where the legacy div would be.
    await expect(page.locator('tf-no-results')).toHaveCount(1);
    const noResults = await page.evaluate(() => {
        const host = document.querySelector('tf-no-results');
        return {
            className: host.className,
            hasContent: host.hasAttribute('has-content'),
            text: host.textContent.trim()
        };
    });
    expect(noResults).toEqual({
        className: 'no-results',
        hasContent: true,
        text: 'No results'
    });
    expect(await legacyOverlayProbe(page, 'tf-no-results', '#demo', 'after'))
        .toEqual({ displaced: false, displacedAfterInjection: true });

    // The activity indicator routes through the element as well
    // (#1102): the host carries the legacy class and its message
    // part, and sits directly before the table where the legacy div
    // would be.
    await expect(page.locator('tf-loader')).toHaveCount(1);
    const loader = await page.evaluate(() => {
        const host = document.querySelector('tf-loader');
        return {
            className: host.className,
            hasMessage: Boolean(host.shadowRoot &&
                host.shadowRoot.querySelector('[part="message"]'))
        };
    });
    expect(loader).toEqual({
        className: 'loader',
        hasMessage: true
    });
    expect(await legacyOverlayProbe(page, 'tf-loader', '#demo', 'before'))
        .toEqual({ displaced: false, displacedAfterInjection: true });

    const result = await page.evaluate(() => {
        const host = document.querySelector('tf-help');
        const sr = host.shadowRoot;
        const trigger = sr.querySelector('[part="trigger"]');
        const dialog = sr.querySelector('[part="dialog"]');
        const slot = sr.querySelector('slot[name="instructions"]');
        const instructions = slot.assignedElements()[0];

        const initial = {
            defined: Boolean(customElements.get('tf-help')),
            legacyHelp: !document.querySelector('tf-help'),
            toolbarPlaced: Boolean(host.parentElement) &&
                host.parentElement.parentElement.children.length === 3,
            toolbarOrder: (() => {
                const right = host.parentElement;
                return {
                    helpBeforeClear: Boolean(host.nextElementSibling),
                    clearIsLast:
                        right.lastElementChild === host.nextElementSibling
                };
            })(),
            triggerText:
                sr.querySelector('[part="trigger-text"]').textContent,
            triggerLabel: trigger.getAttribute('aria-label'),
            dialogLabelledby: dialog.getAttribute('aria-labelledby'),
            closeText:
                sr.querySelector('[part="close-text"]').textContent,
            instructions: instructions.textContent
                .replace(/\s+/g, ' ').trim().length > 0,
            footer: instructions.textContent.includes('TableFilter v') &&
                instructions.textContent.includes('www.tablefilter.com'),
            open: dialog.open
        };

        trigger.click();
        const opened = {
            open: dialog.open,
            modal: dialog.matches(':modal'),
            attr: host.hasAttribute('open')
        };

        // Clicking content inside the dialog body keeps it open.
        sr.querySelector('slot[name="instructions"]')
            .assignedElements()[0].querySelector('b').click();
        const contentKeptOpen = { open: dialog.open };

        trigger.click();
        sr.querySelector('[part="close"]').click();
        const closed = {
            open: dialog.open,
            attr: host.hasAttribute('open')
        };

        // The projected footer keeps no close link; the element close
        // control is the only one in the dialog.
        const footerLink = Array.from(instructions.querySelectorAll('a'))
            .some((a) => a.textContent.trim() === 'Close');

        return { initial, opened, contentKeptOpen, closed, footerLink };
    });

    expect(result.initial.defined).toBe(true);
    expect(result.initial.legacyHelp).toBe(false);
    expect(result.initial.toolbarPlaced).toBe(true);
    expect(result.initial.toolbarOrder).toEqual({
        helpBeforeClear: true, clearIsLast: true
    });
    expect(result.initial.triggerText).toBe('?');
    expect(result.initial.triggerLabel).toBe('Help');
    expect(result.initial.dialogLabelledby).toBe('trigger');
    expect(result.initial.closeText).toBe('Close');
    expect(result.initial.instructions).toBe(true);
    expect(result.initial.footer).toBe(true);
    expect(result.initial.open).toBe(false);
    expect(result.opened).toEqual({
        open: true, modal: true, attr: true
    });
    expect(result.contentKeptOpen).toEqual({ open: true });
    expect(result.closed).toEqual({ open: false, attr: false });
    expect(result.footerLink).toBe(false);
    expect(pageErrors).toEqual([]);
});

// The shipped stylesheet reaches the help parts in the toolbar context
// (#1083): the trigger reproduces `.helpBtn`, the dialog reproduces
// `div.helpCont`, the instructions reset the `.rdiv` right alignment,
// and the close control matches the legacy footer link.
test(`help parity: shipped stylesheet reaches the parts: ${DEMO_PAGE}`,
    async ({ page }) => {
        await page.goto(`/${DEMO_PAGE}`);
        await page.waitForFunction(
            () => Boolean(customElements.get('tf-help'))
        );
        await page.waitForSelector('tf-help [part="trigger"]', {
            timeout: 15000
        });

        const result = await page.evaluate(() => {
            const host = document.querySelector('tf-help');
            const sr = host.shadowRoot;
            const trigger = sr.querySelector('[part="trigger"]');
            const dialog = sr.querySelector('[part="dialog"]');
            const instructions = sr.querySelector('[part="instructions"]');
            const instructionsText =
                sr.querySelector('[part="instructions-text"]');
            const close = sr.querySelector('[part="close"]');
            const closeText = sr.querySelector('[part="close-text"]');
            const toolbar = host.parentElement;

            const style = (node, props) => {
                const computed = getComputedStyle(node);
                return props.reduce((out, prop) => {
                    out[prop] = computed[prop];
                    return out;
                }, {});
            };

            return {
                toolbarAlign: getComputedStyle(toolbar).textAlign,
                toolbarClass: toolbar.className,
                trigger: style(trigger, ['display', 'boxSizing', 'height',
                    'padding', 'verticalAlign', 'backgroundColor', 'color',
                    'fontWeight', 'cursor']),
                dialog: style(dialog, ['width', 'padding',
                    'borderTopWidth', 'borderTopColor', 'backgroundColor',
                    'color', 'lineHeight', 'textAlign']),
                instructions: style(instructions,
                    ['textAlign', 'lineHeight', 'color']),
                instructionsText: style(instructionsText,
                    ['lineHeight', 'color']),
                close: style(close, ['color', 'fontWeight', 'lineHeight',
                    'textDecorationLine', 'cursor']),
                closeText: style(closeText,
                    ['color', 'fontWeight', 'lineHeight'])
            };
        });

        expect(result.toolbarClass).toContain('rdiv');
        expect(result.toolbarAlign).toBe('right');
        expect(result.trigger).toEqual({
            display: 'inline-flex',
            boxSizing: 'content-box',
            height: '27px',
            padding: '8px 15px 0px',
            verticalAlign: 'top',
            backgroundColor: 'rgba(0, 0, 0, 0)',
            color: 'rgb(51, 51, 51)',
            fontWeight: '700',
            cursor: 'pointer'
        });
        expect(result.dialog).toEqual({
            width: '300px',
            padding: '10px',
            borderTopWidth: '1px',
            borderTopColor: 'rgb(204, 204, 204)',
            backgroundColor: 'rgb(255, 255, 255)',
            color: 'rgb(51, 51, 51)',
            lineHeight: '20px',
            textAlign: 'left'
        });
        expect(result.instructions).toEqual({
            textAlign: 'left',
            lineHeight: '20px',
            color: 'rgb(51, 51, 51)'
        });
        expect(result.instructionsText.lineHeight).toBe('20px');
        expect(result.instructionsText.color).toBe('rgb(51, 51, 51)');
        expect(result.close).toEqual({
            color: 'rgb(51, 51, 51)',
            fontWeight: '700',
            lineHeight: '20px',
            textDecorationLine: 'none',
            cursor: 'pointer'
        });
        expect(result.closeText.lineHeight).toBe('20px');
        expect(result.closeText.fontWeight).toBe('700');
        expect(result.closeText.color).toBe('rgb(51, 51, 51)');
    });

