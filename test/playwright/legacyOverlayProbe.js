// Probe of the position an overlay feature's legacy path inserts a node
// at: directly before the table for the loader, directly after it for
// the no-results message (src/modules/loader.js,
// src/modules/noResults.js). The element host occupies that position.
// `displaced` reports whether the host is not the node's immediate
// neighbour of the table. The injected step reports the same reading
// with a <div> inserted at that position.
async function legacyOverlayProbe(page, hostSelector, tableSelector,
    position) {
    if (position !== 'before' && position !== 'after') {
        throw new Error(
            'legacyOverlayProbe position must be \'before\' or \'after\', ' +
            'got \'' + position + '\'');
    }
    return page.evaluate(({ selector, tableSel, where }) => {
        const host = document.querySelector(selector);
        const table = document.querySelector(tableSel);
        if (!host || !table) {
            return { displaced: null, displacedAfterInjection: null };
        }
        const displaced = () => where === 'before' ?
            table.previousElementSibling !== host :
            table.nextElementSibling !== host;
        const reading = displaced();
        const injected = document.createElement('div');
        table.parentNode.insertBefore(injected,
            where === 'before' ? table : table.nextSibling);
        const afterInjection = displaced();
        injected.remove();
        return {
            displaced: reading,
            displacedAfterInjection: afterInjection
        };
    }, { selector: hostSelector, tableSel: tableSelector, where: position });
}

module.exports = { legacyOverlayProbe };
