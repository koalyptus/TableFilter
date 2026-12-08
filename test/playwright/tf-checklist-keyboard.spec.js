const { test, expect } = require('./coverage');

const FIXTURE = '/test/test-emitter.html';
const COMPONENT = '/src/components/tf-checklist.js';

test.describe('tf-checklist keyboard', () => {
    test('arrow navigation and selection', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            document.body.appendChild(el);
            el.setOptions(['a', 'b', 'c']);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        const wrapped = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(wrapped).toBe('option-0');
        await page.keyboard.press('Space');
        const selected = await page.evaluate(() =>
            document.querySelector('tf-checklist')
                .shadowRoot.querySelector('[part~="option"]')
                .getAttribute('aria-selected'));
        expect(selected).toBe('true');
    });

    test('arrow wrap-around and disabled skip', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            document.body.appendChild(el);
            el.setOptions([
                { value: 'x', text: 'x', disabled: true },
                { value: 'y', text: 'y' },
            ]);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        const focused = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(focused).toBe('option-1');
        await page.keyboard.press('ArrowDown');
        const wrapped = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(wrapped).toBe('option-1');
        const opts = page.locator(
            'tf-checklist [part="listbox"] [role="option"]');
        await expect(opts).toHaveCount(2);
    });

    test('type-ahead selects option', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.addScriptTag({ url: COMPONENT, type: 'module' });
        await page.waitForTimeout(500);
        await page.evaluate(async () => {
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            el.setOptions(['apple', 'banana', 'cherry']);
            document.body.appendChild(el);
        });
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('a');
        await page.keyboard.press('p');
        const focused = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(focused).toBe('option-0');
    });

    test('arrow up navigation', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            el.setOptions(['a', 'b', 'c']);
            document.body.appendChild(el);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        const focused = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(focused).toBe('option-1');
    });

    test('home and end jump', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            el.setOptions(['a', 'b', 'c']);
            document.body.appendChild(el);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('End');
        const end = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(end).toBe('option-2');
        await page.keyboard.press('Home');
        const home = await page.evaluate(() =>
            document.querySelector('tf-checklist').shadowRoot.activeElement.id);
        expect(home).toBe('option-0');
    });

    test('enter toggles the focused option', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            el.setOptions(['a', 'b', 'c']);
            document.body.appendChild(el);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        const selected = await page.evaluate(() =>
            document.querySelector('tf-checklist')
                .shadowRoot.querySelector('[part~="option"]')
                .getAttribute('aria-selected'));
        expect(selected).toBe('true');
        await expect(listbox).toBeVisible();
    });

    test('type-ahead startIndex after disabled options', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            document.body.appendChild(el);
            el.setOptions([
                { value: 'd', text: 'disabled', disabled: true },
                { value: 'a', text: 'apple' },
                { value: 'b', text: 'bear' },
            ]);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('b');
        const activeDesc = await listbox.getAttribute(
            'aria-activedescendant');
        expect(activeDesc).toContain('option-2');
    });

    test('aria-activedescendant syncs on focusin', async ({ page }) => {
        await page.goto(FIXTURE);
        await page.evaluate(async (c) => {
            await import(c);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            document.body.appendChild(el);
            el.setOptions(['apple', 'banana']);
        }, COMPONENT);
        const listbox = page.locator('tf-checklist [part="listbox"]');
        await listbox.focus();
        await page.keyboard.press('ArrowDown');
        const activeDesc = await listbox.getAttribute(
            'aria-activedescendant');
        expect(activeDesc).toBe('option-0');
        await listbox.focus();
        const activeDescAfter = await listbox.getAttribute(
            'aria-activedescendant');
        expect(activeDescAfter).toBeNull();
    });

    test('all-disabled list keeps focus on the listbox', async ({ page }) => {
        await page.goto(FIXTURE);
        const state = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            document.body.appendChild(el);
            el.setOptions([
                { value: 'a', text: 'A', disabled: true },
                { value: 'b', text: 'B', disabled: true }
            ]);
            const listbox = el.shadowRoot.querySelector(
                '[part="listbox"]');
            listbox.focus();
            listbox.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'ArrowDown', bubbles: true
            }));
            const focused = el.shadowRoot.activeElement.id;
            listbox.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Home', bubbles: true
            }));
            const afterHome = el.shadowRoot.activeElement.id;
            el.remove();
            return { focused, afterHome };
        }, COMPONENT);
        expect(state).toEqual({
            focused: 'listbox', afterHome: 'listbox'
        });
    });

    test('type-ahead tolerates malformed options and resets its buffer',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const state = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                document.body.appendChild(el);
                el.setOptions(['apple', 'banana']);
                const options = el.shadowRoot.querySelectorAll(
                    '[part~="option"]');
                options[0].removeAttribute('data-index');
                options[1].setAttribute('data-index', '99');
                el.shadowRoot.querySelector('[part="listbox"]').focus();
                el._onListboxKeydown(new KeyboardEvent('keydown', {
                    key: 'q'
                }));
                const typed = el._searchString;
                await new Promise((resolve) => setTimeout(resolve, 550));
                const reset = el._searchString;
                el.remove();
                return { typed, reset };
            }, COMPONENT);
            expect(state).toEqual({ typed: 'q', reset: '' });
        });
});
