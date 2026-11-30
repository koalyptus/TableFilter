'use strict';

const {spawnSync} = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.join(__dirname, '..');
const PLAYWRIGHT_CLI = require.resolve('@playwright/test/cli');

fs.rmSync(path.join(REPO_ROOT, '.nyc_output'), {
    recursive: true,
    force: true
});

const result = spawnSync(
    process.execPath,
    [PLAYWRIGHT_CLI, ...process.argv.slice(2)],
    {
        cwd: REPO_ROOT,
        env: Object.assign({}, process.env, {COVERAGE: 'true'}),
        stdio: 'inherit'
    }
);

if (result.error) {
    console.error(result.error.message);
    process.exit(1);
}
process.exit(result.status === null ? 1 : result.status);
