// Scope for the status bar (#1094): the container element behind
// `tf.feature('statusBar')` (the <tf-status> host or the legacy div),
// tagged with a test id in place. `hasMessageNode` reports whether the
// feature's message element sits inside that container, in light DOM
// or in its shadow root (`msgContainer` is the `message` part there).
const STATUS_BAR_SCOPE_ID = 'tf-status-scope';

async function statusBarScope(page) {
    await page.waitForFunction(
        () => Boolean(window.tf && window.tf.isInitialized()),
        null, { timeout: 15000 });
    return page.evaluate((scopeId) => {
        const statusBar = window.tf.feature('statusBar');
        const container = statusBar && statusBar.container;
        const msg = statusBar && statusBar.msgContainer;
        if (!container) {
            return { selector: null, tag: null, hasMessageNode: false };
        }
        container.id = scopeId;
        return {
            selector: '#' + CSS.escape(container.id),
            tag: container.nodeName,
            hasMessageNode: Boolean(msg &&
                (container.contains(msg) ||
                    (container.shadowRoot &&
                        container.shadowRoot.contains(msg))))
        };
    }, STATUS_BAR_SCOPE_ID);
}

module.exports = { statusBarScope };
