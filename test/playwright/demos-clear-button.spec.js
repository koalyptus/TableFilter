// Every tf-* demo routes its clear button through <tf-clear-button>
// (#1079). Legacy clear markup is a <span> holding a
// `javascript:void(0)` anchor or an empty-value button input; paging
// buttons carry Next/Previous/Last/First titles. The element renders
// its <button> in the shadow root.
const { test, expect } = require('@playwright/test');
const fs = require('fs');

const DEMOS = fs.readdirSync('demos')
    .filter((f) => f.endsWith('.html') && f.startsWith('tf-'));

for (const demo of DEMOS) {
    test(`${demo} routes its clear button through tf-clear-button`,
        async ({ page }) => {
            // The tf demos load several modules; allow cold-start time.
            test.setTimeout(120000);
            await page.goto(`/demos/${demo}`, { waitUntil: 'commit' });
            await page.waitForTimeout(2500);
            const result = await page.evaluate(() => {
                const host = document.querySelector('tf-clear-button');
                const pagingTitles = ['Next', 'Previous', 'Last', 'First'];
                const isLegacyClear = (node) => {
                    if (node.nodeName === 'A') {
                        return node.getAttribute('href') ===
                            'javascript:void(0);';
                    }
                    return node.nodeName === 'INPUT' &&
                        node.type === 'button' && node.value === '' &&
                        !pagingTitles.includes(node.getAttribute('title'));
                };
                const legacyCount = () => {
                    // Host absent: the toolbar sits in the table caption.
                    const scope = host ? host.parentElement :
                        (document.querySelector('caption') || document);
                    return Array.from(scope.querySelectorAll(
                        'span > input, span > a')).filter(isLegacyClear)
                        .length;
                };
                const legacy = legacyCount();
                let legacyAfterInjection = legacy;
                if (host) {
                    // A legacy-shaped <span>/<input> beside the host is
                    // counted, whatever classes it carries.
                    const injected = document.createElement('span');
                    const input = document.createElement('input');
                    input.type = 'button';
                    input.title = 'Clear filters';
                    injected.appendChild(input);
                    host.parentElement.appendChild(injected);
                    legacyAfterInjection = legacyCount();
                    injected.remove();
                }
                return {
                    ce: document.querySelectorAll('tf-clear-button').length,
                    legacy,
                    legacyAfterInjection
                };
            });
            if (result.ce + result.legacy === 0) {
                return; // no clear button on this page
            }
            expect(result.ce, `${demo}: tf-clear-button`).toBeGreaterThan(0);
            expect(result.legacy, `${demo}: legacy clear markup`).toBe(0);
            expect(result.legacyAfterInjection,
                `${demo}: injected legacy clear markup`).toBe(1);
        });
}
