// Position of the node an overlay feature's legacy path inserts next to
// the table: before it for the loader, after it for the no-results
// message (src/modules/loader.js, src/modules/noResults.js). The element
// host occupies that position. `leftover` reports whether any other node
// occupies it. The injected step reports the same reading with a <div>
// inserted at that position.
async function legacyOverlayPosition(page, hostSelector, position) {
    return page.evaluate(({ selector, where }) => {
        const host = document.querySelector(selector);
        if (!host) {
            return { leftover: null, leftoverAfterInjection: null };
        }
        const table = where === 'before' ?
            host.nextElementSibling : host.previousElementSibling;
        if (!table) {
            return { leftover: null, leftoverAfterInjection: null };
        }
        const leftover = () => where === 'before' ?
            table.previousElementSibling !== host :
            table.nextElementSibling !== host;
        const reading = leftover();
        const injected = document.createElement('div');
        table.parentNode.insertBefore(injected,
            where === 'before' ? table : host);
        const afterInjection = leftover();
        injected.remove();
        return {
            leftover: reading,
            leftoverAfterInjection: afterInjection
        };
    }, { selector: hostSelector, where: position });
}

module.exports = { legacyOverlayPosition };
