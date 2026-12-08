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

    test('arrow up from initial focus moves to the last option',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                el.setOptions(['a', 'b', 'c']);
                document.body.appendChild(el);
                const listbox = el.shadowRoot.querySelector('[part="listbox"]');
                listbox.focus();
                listbox.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'ArrowUp', bubbles: true
                }));
                const focused = el.shadowRoot.activeElement.id;
                el.remove();
                return focused;
            }, COMPONENT);
            expect(result).toBe('option-2');
        });

    test('keyboard navigation is a no-op on an empty list',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                document.body.appendChild(el);
                const listbox =
                    el.shadowRoot.querySelector('[part="listbox"]');
                // Hidden when empty; dispatch key events directly.
                for (const key of
                    ['ArrowDown', 'ArrowUp', 'Home', 'End', ' ']) {
                    listbox.dispatchEvent(new KeyboardEvent('keydown', {
                        key, bubbles: true
                    }));
                }
                const values = el.getSelectedValues();
                const hidden = listbox.hidden;
                el.remove();
                return { hidden, values };
            }, COMPONENT);
            expect(result).toEqual({ hidden: true, values: [] });
        });

    test('space on listbox background does not dispatch selection-change',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                el.setOptions(['a', 'b']);
                document.body.appendChild(el);
                let changes = 0;
                el.addEventListener('selection-change', () => { changes++; });
                const listbox = el.shadowRoot.querySelector('[part="listbox"]');
                listbox.focus();
                listbox.dispatchEvent(new KeyboardEvent('keydown', {
                    key: ' ', bubbles: true
                }));
                const values = el.getSelectedValues();
                el.remove();
                return { changes, values };
            }, COMPONENT);
            expect(result).toEqual({ changes: 0, values: [] });
        });

    test('keydown is ignored when disabled', async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            el.setOptions(['a', 'b']);
            el.setAttribute('disabled', '');
            document.body.appendChild(el);
            const listbox = el.shadowRoot.querySelector('[part="listbox"]');
            listbox.focus();
            listbox.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'ArrowDown', bubbles: true
            }));
            listbox.dispatchEvent(new KeyboardEvent('keydown', {
                key: ' ', bubbles: true
            }));
            const values = el.getSelectedValues();
            const active = el.shadowRoot.activeElement
                ? el.shadowRoot.activeElement.id : null;
            el.remove();
            return { values, active };
        }, COMPONENT);
        expect(result).toEqual({ values: [], active: 'listbox' });
    });

    test('type-ahead no match and modifier keys are inert',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                el.setOptions(['apple', 'banana']);
                document.body.appendChild(el);
                const listbox = el.shadowRoot.querySelector('[part="listbox"]');
                listbox.focus();
                // no match
                listbox.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'z', bubbles: true
                }));
                const afterNoMatch = el.shadowRoot.activeElement
                    ? el.shadowRoot.activeElement.id : null;
                // ctrl+key should not trigger type-ahead
                const before = el._searchString;
                listbox.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'a', ctrlKey: true, bubbles: true
                }));
                const afterCtrl = el._searchString;
                // unhandled key
                listbox.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'ArrowLeft', bubbles: true
                }));
                el.remove();
                return { afterNoMatch, before, afterCtrl };
            }, COMPONENT);
            expect(result).toEqual({
                afterNoMatch: 'listbox',
                before: 'z',
                afterCtrl: 'z'
            });
        });

    test('space on a disabled focused option does not toggle it',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                el.setOptions([
                    { value: 'a', text: 'A', disabled: true },
                    { value: 'b', text: 'B' }
                ]);
                document.body.appendChild(el);
                const options = Array.from(
                    el.shadowRoot.querySelectorAll('[part~="option"]'));
                let changes = 0;
                el.addEventListener('selection-change', () => { changes++; });
                // focus the disabled option directly and press Space
                options[0].focus();
                options[0].dispatchEvent(new KeyboardEvent('keydown', {
                    key: ' ', bubbles: true
                }));
                const selected = options[0].getAttribute('aria-selected');
                el.remove();
                return { changes, selected };
            }, COMPONENT);
            expect(result).toEqual({ changes: 0, selected: 'false' });
        });

    test('space on option with missing backing data is a no-op',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                el.setOptions(['a']);
                document.body.appendChild(el);
                const option = el.shadowRoot.querySelector('[part~="option"]');
                option.setAttribute('data-index', '99');
                let changes = 0;
                el.addEventListener('selection-change', () => { changes++; });
                option.focus();
                option.dispatchEvent(new KeyboardEvent('keydown', {
                    key: ' ', bubbles: true
                }));
                el.remove();
                return changes;
            }, COMPONENT);
            expect(result).toBe(0);
        });

    test('type-ahead wraps around to an earlier match', async ({ page }) => {
        await page.goto(FIXTURE);
        const result = await page.evaluate(async (component) => {
            await import(component);
            const el = document.createElement('tf-checklist');
            el.setAttribute('accessible-listbox-label', 'Options');
            el.setOptions(['apple', 'apricot', 'banana']);
            document.body.appendChild(el);
            const options = Array.from(
                el.shadowRoot.querySelectorAll('[part~="option"]'));
            options[1].focus();
            options[1].dispatchEvent(new KeyboardEvent('keydown', {
                key: 'a', bubbles: true
            }));
            const focused = el.shadowRoot.activeElement.id;
            el.remove();
            return focused;
        }, COMPONENT);
        expect(result).toBe('option-0');
    });

    test('keydown with a non-element target is a no-op for toggle',
        async ({ page }) => {
            await page.goto(FIXTURE);
            const result = await page.evaluate(async (component) => {
                await import(component);
                const el = document.createElement('tf-checklist');
                el.setAttribute('accessible-listbox-label', 'Options');
                el.setOptions(['a']);
                document.body.appendChild(el);
                let changes = 0;
                el.addEventListener('selection-change', () => { changes++; });
                el._onListboxKeydown({
                    key: ' ',
                    target: null,
                    preventDefault() {}
                });
                el.remove();
                return changes;
            }, COMPONENT);
            expect(result).toBe(0);
        });
});
