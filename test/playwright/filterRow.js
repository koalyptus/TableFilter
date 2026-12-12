// Selector for the filters row built from the configured
// `flts_row_css_class` value: dot-joined CSS-escaped class tokens,
// or null when the value carries no token.
function escapeClassToken(token) {
    const chars = Array.from(token);
    return chars.map((char, index) => {
        const code = char.codePointAt(0);
        const isDigit = code >= 0x30 && code <= 0x39;
        if (code === 0x00) {
            return '\uFFFD';
        }
        if ((code >= 0x01 && code <= 0x1f) || code === 0x7f ||
            (index === 0 && isDigit) ||
            (index === 1 && isDigit && chars[0] === '-')) {
            return '\\' + code.toString(16) + ' ';
        }
        if (index === 0 && chars.length === 1 && char === '-') {
            return '\\-';
        }
        if (code >= 0x80 || isDigit || char === '-' || char === '_' ||
            (code >= 0x41 && code <= 0x5a) ||
            (code >= 0x61 && code <= 0x7a)) {
            return char;
        }
        return '\\' + char;
    }).join('');
}

function filterRowSelector(cssClass) {
    const tokens = String(cssClass || '').split(/\s+/).filter(Boolean);
    return tokens.length ?
        '.' + tokens.map(escapeClassToken).join('.') : null;
}

module.exports = { filterRowSelector };
