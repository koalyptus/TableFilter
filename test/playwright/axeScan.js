// Accessibility scanner (#896 report-only, #897 scoped enforcement):
// runs AxeBuilder against a loaded page, logs a summary and attaches
// the violation report. Callers decide whether to assert.
const { AxeBuilder } = require('@axe-core/playwright');

// Full WCAG 2.x A/AA tag set; the AA target needs the A levels too.
const WCAG_TAGS = [
    'wcag2a', 'wcag2aa',
    'wcag21a', 'wcag21aa',
    'wcag22a', 'wcag22aa'
];

// `include` narrows the audit to a CSS scope (per-component gates,
// e.g. the `tf-status-scope` id from statusBarScope in #1094); omit
// it to scan the whole page.
async function scanAccessibility(page, testInfo, label, { include } = {}) {
    const builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
    if (include) {
        builder.include(include);
    }
    const results = await builder.analyze();
    const summary = results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.length,
        description: violation.description
    }));
    await testInfo.attach(`${label} axe report`, {
        body: JSON.stringify(
            { page: label, failures: summary.length, summary },
            null,
            2
        ),
        contentType: 'application/json'
    });
    console.log(
        `axe ${label}: ${summary.length} violation(s) ` +
        `(${summary.map((item) => item.id).join(', ') || 'none'})`
    );
    return results.violations;
}

// Overlay components share one projection contract: a `text` fallback, a
// slotted message and an empty live region. `scanOverlayVariants()`
// mounts the three variants and scans each in its own scope, so a
// violation names the variant that produced it.
async function scanOverlayVariants(page, testInfo, {
    component, tag, text, projected
}) {
    await page.evaluate(async (config) => {
        await import(config.component);
        const scope = document.createElement('div');
        scope.id = `${config.tag}-scope`;
        document.body.appendChild(scope);

        const textEl = document.createElement(config.tag);
        textEl.id = `${config.tag}-text`;
        textEl.setAttribute('text', config.text);
        scope.appendChild(textEl);

        const projectedEl = document.createElement(config.tag);
        projectedEl.id = `${config.tag}-projected`;
        const message = document.createElement(config.projected.tag);
        message.appendChild(document.createTextNode(config.projected.lead));
        const strong = document.createElement('strong');
        strong.textContent = config.projected.strong;
        message.appendChild(strong);
        projectedEl.appendChild(message);
        scope.appendChild(projectedEl);

        const emptyEl = document.createElement(config.tag);
        emptyEl.id = `${config.tag}-empty`;
        scope.appendChild(emptyEl);

        await new Promise((resolve) => setTimeout(resolve, 0));
    }, { component, tag, text, projected });

    const rendered = await page.evaluate((elementTag) => {
        const read = (name) => {
            const el = document.getElementById(`${elementTag}-${name}`);
            const part = el.shadowRoot &&
                el.shadowRoot.querySelector('[part="message"]');
            return {
                upgraded: Boolean(el.shadowRoot),
                text: part ? part.textContent : null,
                hidden: part ? part.hidden : null
            };
        };
        return {
            text: read('text'),
            projected: read('projected'),
            empty: read('empty')
        };
    }, tag);

    const violations = {};
    for (const name of ['text', 'projected', 'empty']) {
        violations[name] = await scanAccessibility(
            page, testInfo, `${tag} ${name}`,
            { include: `#${tag}-${name}` }
        );
    }
    return { rendered, violations };
}

module.exports = { WCAG_TAGS, scanAccessibility, scanOverlayVariants };
