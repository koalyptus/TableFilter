// Selector for the filters row built from the configured
// `flts_row_css_class` value: dot-joined class tokens, or null
// when the value carries no token.
function filterRowSelector(cssClass) {
    const tokens = String(cssClass || '').split(/\s+/).filter(Boolean);
    return tokens.length ? '.' + tokens.join('.') : null;
}

module.exports = { filterRowSelector };
