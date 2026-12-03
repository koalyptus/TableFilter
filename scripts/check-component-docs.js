'use strict';

// Guard for #1149: public classes, exported utilities and public members
// under src/components must carry an ESDoc description and a concrete type.
// Usage: npm run esdoc && node scripts/check-component-docs.js
// (exit 0 = complete, exit 1 = missing documentation or types).

const fs = require('fs');
const path = require('path');

const INDEX_FILE = path.join(__dirname, '..', 'docs', 'docs', 'index.json');
const COMPONENT_DOC = /^src\/components\/[^/]+\.js(?:~|$)/;

const fail = (message) => {
    const prefix = process.env.GITHUB_ACTIONS ? '::error::' : '';
    console.error(`${prefix}${message}`);
    process.exit(1);
};

if (!fs.existsSync(INDEX_FILE)) {
    fail('docs/docs/index.json is missing - run `npm run esdoc` first');
}

const index = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));

const isPublicApi = (doc) => {
    if (doc.access !== 'public' || !COMPONENT_DOC.test(doc.memberof || '')) {
        return false;
    }
    if (doc.kind === 'class' || doc.kind === 'variable' ||
        doc.kind === 'function' || doc.kind === 'method') {
        return doc.export === true;
    }
    return doc.kind === 'member' || doc.kind === 'get';
};

const hasDescription = (doc) =>
    typeof doc.description === 'string' && doc.description.trim() !== '';

const hasConcreteType = (doc) =>
    (doc.type && doc.type.types && doc.type.types.indexOf('*') === -1) ||
    (doc.return && doc.return.types && doc.return.types.indexOf('*') === -1);

const failures = index.filter((doc) => {
    if (!isPublicApi(doc)) {
        return false;
    }
    if (!hasDescription(doc)) {
        return true;
    }
    return (doc.kind === 'member' || doc.kind === 'get') &&
        !hasConcreteType(doc);
});

if (failures.length > 0) {
    const byOwner = new Map();
    for (const doc of failures) {
        if (!byOwner.has(doc.memberof)) {
            byOwner.set(doc.memberof, []);
        }
        const problems = [];
        if (!hasDescription(doc)) {
            problems.push('missing description');
        }
        if ((doc.kind === 'member' || doc.kind === 'get') &&
            !hasConcreteType(doc)) {
            problems.push('unknown type');
        }
        byOwner.get(doc.memberof).push(
            `${doc.kind} ${doc.name}: ${problems.join(', ')}`
        );
    }
    for (const [owner, problems] of [...byOwner].sort()) {
        console.error(owner);
        for (const problem of problems.sort()) {
            console.error(`  - ${problem}`);
        }
    }
    fail(`${failures.length} public component API members lack a ` +
        'description or concrete type');
}

console.log('OK: every public component API member has an ESDoc ' +
    'description and concrete type');
