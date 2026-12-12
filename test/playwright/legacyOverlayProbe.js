// Probe of the position an overlay feature's legacy path inserts a node
// at: directly before the table for the loader, directly after it for
// the no-results message (src/modules/loader.js,
// src/modules/noResults.js). The element host occupies that position.
// `leftover` reports whether the host is not the node's immediate
// neighbour of the table. The injected step reports the same reading
// with a <div> inserted at that position.
async function legacyOverlayProbe(page, hostSelector, tableSelector,
    position) {
    return page.evaluate(({ selector, tableSel, where }) => {
        const host = document.querySelector(selector);
        const table = document.querySelector(tableSel);
        if (!host || !table) {
            return { leftover: null, leftoverAfterInjection: null };
        }
        const leftover = () => where === 'before' ?
            table.previousElementSibling !== host :
            table.nextElementSibling !== host;
        const reading = leftover();
        const injected = document.createElement('div');
        table.parentNode.insertBefore(injected,
            where === 'before' ? table : table.nextSibling);
        const afterInjection = leftover();
        injected.remove();
        return {
            leftover: reading,
            leftoverAfterInjection: afterInjection
        };
    }, { selector: hostSelector, tableSel: tableSelector, where: position });
}

module.exports = { legacyOverlayProbe };
