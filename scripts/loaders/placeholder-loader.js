'use strict';

// Replaces the {VERSION} and {AUTHOR} placeholders in src/ with the values
// from package.json.
const fs = require('fs');
const path = require('path');

const pkg = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')
);

module.exports = function (source) {
    return source
        .replace(/{VERSION}/ig, pkg.version)
        .replace(/{AUTHOR}/ig, pkg.author.name);
};
