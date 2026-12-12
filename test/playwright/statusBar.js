// Scope for the status bar (#1094): the container element behind
// `tf.feature('statusBar')` (the <tf-status> host or the legacy div).
// A container without an id gets a per-call unique `tf-status-scope`
// id in place; an existing id stays on the container and becomes the
// scope. `hasMessageNode` reports whether the feature's message
// element sits inside that container, in light DOM or in its shadow
// root (`msgContainer` is the `message` part there).
let scopeCounter = 0;

async function statusBarScope(page) {
    await page.waitForFunction(
        () => Boolean(window.tf && window.tf.isInitialized()),
        null, { timeout: 15000 });
    scopeCounter += 1;
    const scopeId = 'tf-status-scope-' + scopeCounter;
    return page.evaluate((newScopeId) => {
        const statusBar = window.tf.feature('statusBar');
        const container = statusBar && statusBar.container;
        const msg = statusBar && statusBar.msgContainer;
        if (!container) {
            return {
                selector: null, tag: null, className: null,
                hasMessageNode: false
            };
        }
        if (!container.id) {
            container.id = newScopeId;
        }
        return {
            selector: '#' + CSS.escape(container.id),
            tag: container.nodeName,
            className: container.className,
            hasMessageNode: Boolean(msg &&
                (container.contains(msg) ||
                    (container.shadowRoot &&
                        container.shadowRoot.contains(msg))))
        };
    }, scopeId);
}

module.exports = { statusBarScope };
