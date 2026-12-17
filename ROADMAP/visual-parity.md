# Visual Parity Gate (legacy look, zero consumer CSS)

**Status:** active — tracked by the epic [#1049](https://github.com/koalyptus/TableFilter/issues/1049)
and enforced at release by [#1075](https://github.com/koalyptus/TableFilter/issues/1075).
**Scope:** every `tf-*` custom element and the `<table-filter>` shell.

## 1. Goal

A page that adopts a bridged `tf-*` component renders the legacy default look
from the shipped stylesheet (`dist/tablefilter/style/tablefilter.css`) and the
shipped themes, with zero presentation CSS required from the consuming page.
Consumer `::part()` rules remain an optional override surface, never a
requirement.

## 2. Current state

The bridges apply the legacy class to the **host** only
(`src/modules/statusBar.js:240`, `src/modules/rowsCounter.js:141`,
`src/modules/paging.js:419`). `<tf-sort-header>` is the exception: the
shipped stylesheet reaches `::part(trigger)` and `::part(icon)` through
`static/style/sort.styl` (#1128). The sort bridge sets the element's
`inline-indicator` attribute for responsive and grid layouts, so the parts
keep the legacy in-flow positioning without matching legacy layout classes.
`<tf-pager>` also carries shipped `::part()` rules in
`static/style/paging.styl` (#1080) for its nav, buttons, page selector and
indicator text. `<tf-results-per-page>` carries rules in the same file
(#1081) for the label text and selector; `results-label` has no legacy
rule because legacy renders the text as a sibling `span.rspgSpan`.
`<tf-checklist>` carries rules in `static/style/filter-checklist.styl`
(#1082) for the always-visible listbox, options, checkbox and option
text; the element has no trigger or popover, matching the legacy
`.div_checklist` box. `<tf-rows-counter>` carries rules in
`static/style/rows-counter.styl` (#1078) for the `label` and `count`
parts, reproducing the `.tot span` typography; the `.tot` host rules
apply to the element. `<tf-help>` carries rules in
`static/style/help.styl` (#1083) for the `trigger`, `dialog`,
`instructions`, `instructions-text`, `close` and `close-text` parts, plus
the projected instructions and footer. The trigger reproduces `.helpBtn`
and the dialog reproduces `div.helpCont`; the native `<dialog>` renders in
the top layer, so the legacy arrow, offset margin and `z-index` do not
apply. `<tf-status>` carries rules in `static/style/status-bar.styl`
(#1077) for the `label` and `message` parts in the shipped main
stylesheet, reproducing the legacy span layout inside `.status`.
The `.status` host rules, including the `.grd_inf .status` overrides
and any theme `.status` rules, apply to the element; the theme
stylesheets carry no `tf-status` rules of their own.
`<tf-no-results>` carries rules in `static/style/noresults.styl` (#1111)
for the `message-slot` and `message` parts. Projected content renders
through `message-slot` inside the `.no-results` host box from the bridge
class (#919); the `message` part carries the same box for the plain-text
fallback and hides while the host has the `has-content` attribute. The
grid-layout `.grd_Cont .no-results` transparent override reaches the host
and the `message` part.
`<tf-loader>` carries rules in `static/style/loader.styl` (#1102) for the
`message-slot` and `message` parts. The bridge applies the legacy
`.loader` class to the host (#917). The absolute box, the `--tf-*` tokens
and the four theme overrides style the host. Projected `loader.html`
markup renders through `message-slot` inside that box. The `message`
part has no box of its own and inherits the host colour, weight and text
shadow.
`<tf-popup-filter>` carries rules in `static/style/filters.styl` (#1120)
for the host, `trigger`, `trigger-text`, `popup`, `arrow-outer`,
`arrow-inner` and `content-slot` parts. The `popup` part reproduces
`div.popUpFilter` (shadow, 100px width, background, border and
padding) and anchors below the trigger at the column edge; the
`arrow-outer` and `arrow-inner` parts carry the legacy arrow
triangles. The projected container keeps the
`popUpFilter` class from the bridge (#921) and renders inside the popup
box without a second box. The slotted trigger and the `trigger`
fallback button carry no button chrome, reproducing the legacy icon
span. The host is `position: relative` in the shipped rules.
`<tf-dropdown>` carries rules in `static/style/filters.styl` (#1204)
for the `select` part. The bridge applies the configured
`flt_css_class` / `flt_multi_css_class` to the host (#1163); the host
clears the border width and height those classes set on it, and the
part carries the `.flt` declarations (inset border, 35px height, focus
ring) plus the `select.flt_multi` box (solid border, 90px height,
padding) under the `multiple` attribute. Each shipped theme recolours
the part border with its `.flt` border colour. The demo spec gates the
single-select look on the `tf-theme-roller` page and its theme switch
with no page component CSS; the element spec compares the part border
against the legacy `select.flt` and `select.flt_multi` in every theme.
The native select popup list is rendered by the platform, with no
legacy stylesheet equivalent.
`<tf-cols-visibility>` carries rules in
`static/style/extensions/colsVisibility.styl` (#1215) for the host,
`trigger`, `trigger-text`, `popover`, `arrow-outer`, `arrow-inner`,
`intro`, `list`, `item`, `item-checked`, `item-label`, `checkbox`,
`item-text`, `close-wrap`, `close` and `close-text` parts. The
`trigger` part reproduces `a.colVis` and the `popover` part reproduces
`div.colVisCont` (250px width, padding, border, shadow, grid border
token) and anchors below the trigger; the `arrow-outer` and
`arrow-inner` parts carry the legacy arrow triangles instead of the
legacy `::before`/`::after` rules. The list parts reproduce
`ul.cols_checklist`, `li.cols_checklist_item` and
`.cols_checklist_slc_item` on the checked item. The host hides the
element button while a slotted trigger carries the trigger look. The
bridge applies the configured `span_css_class` (default `colVisSpan`)
to the host (#1158); a custom class replaces the default name on the
host. The remaining legacy class options (`btn_css_class`,
`btn_close_css_class`, `cont_css_class`, `list_css_class`,
`checklist_item_css_class`, `checklist_selected_item_css_class`)
select the legacy renderer, whose markup carries them. No shipped
theme (`default`, `mytheme`, `skyblue`,
`transparent`) carries `colVis` rules, so the extension stylesheet is
the only shipped look in every theme. Per-theme screenshots are
recorded under `ROADMAP/evidence/1215/`.
`<tf-filters-visibility>` carries rules in
`static/style/extensions/filtersVisibility.styl` (#1223) for the host,
`button`, `icon` and `text` parts. The `button` part reproduces
`a.btnExpClpFlt` (the 35px box and hover background) and the `icon`
part reproduces its `img` padding. The bridge applies the configured
`cont_css_class` (default `expClpFlt`) to the host (#1159); a
`btn_css_class` other than the default `btnExpClpFlt`, or a configured
`btn_html`, selects the legacy renderer, whose markup carries them.
Each shipped theme (`default`, `mytheme`, `skyblue`, `transparent`)
recolours the `button` part hover to transparent, matching its
`a.btnExpClpFlt` rule. The `content-slot` part has no legacy
equivalent, and parity is not claimed for slotted content. Per-theme
screenshots are recorded under `ROADMAP/evidence/1223/`.
`<tf-active-column>` carries no shipped `::part()` rules: the marker
renders no control, and the bridge applies the configured
`header_css_class` (default `activeHeader`) and `cell_css_class`
(default `activeCell`) tokens to the light-DOM header and cells
(#1162). The `.activeHeader` and `.activeCell` rules in
`static/style/active-header.styl` paint them in the shipped main
stylesheet, and each shipped theme (`default`, `mytheme`, `skyblue`,
`transparent`) recolours `.activeHeader` with its own rule. A custom
class replaces the default name on the header and cells. The
`content-slot` part has no legacy equivalent, and parity is not
claimed for slotted content. Per-theme screenshots are recorded under
`ROADMAP/evidence/1226/`.

`<table-filter>` carries no shadow root and no `::part()` surface
(#1187). The wrapped table stays in the light DOM with the engine
classes `TF`, `resp` and `sticky`, and the shipped `table.TF` rules
in `static/style/table.styl` apply to the table, header cells and
body cells directly. Responsive mode paints the `resp` block layout
with horizontal scrolling; sticky headers mode sticks the header
cells. The engine-built filter row and controls stay in the light
DOM (#1188). The shipped `filters.styl` rules apply to the
`.fltrow` row and cells and to the `.flt`, `select.flt_multi`,
`.flt_s`, `.single_flt`, `.btnflt` and `.btnflt_icon` controls,
including the `:focus` ring from `--tf-focus-ring`. The core class
options `flts_row_css_class`, `flt_css_class`, `flt_multi_css_class`,
`flt_small_css_class`, `single_filter.css_class` and `btn_css_class`
stamp the configured class on the built row and controls. A custom
class name replaces the default name on the built node, and the
shipped rule for the default name no longer applies to that node.
The engine-built toolbar container stays in the light DOM (#1189).
The shipped `toolbar.styl` rules apply to the `.inf` container and
its `.ldiv`, `.mdiv` and `.rdiv` sections, including the
empty-section filler from `empty-content()` and the `.inf a` link
look. The toolbar class options `container_css_class`,
`left_cont_css_class`, `center_cont_css_class` and
`right_cont_css_class` stamp the configured class on the built
container and sections. A custom class name replaces the default
name on the built node, and the shipped rules for the default
names no longer apply to that node.
The engine loader resolves the stylesheet and theme paths from
`base_path` and imports the main stylesheet and each configured theme
stylesheet (`themes`, `enable_default_theme`) as `<link>` elements
(#1190). Each shipped theme (`default`, `mytheme`, `skyblue`,
`transparent`) styles the light-DOM table, filter row and toolbar
through its legacy selectors. The `style_path`, `stylesheet` and
`themes_path` options do not take effect: the loader reads them from
the `config()` method instead of the configuration object (#822,
tracked by #993). Per-theme
screenshots are recorded under `ROADMAP/evidence/1190/`.

`<tf-clear-button>` carries rules in `static/style/reset-button.styl`
(#1079) for the `button` part, reproducing `input.reset` without text and
`a.reset` with it. The bridge routes the clear button through the element
whenever it is registered and no `btn_reset.html` is configured, and passes
an empty `text` when icons are off so the part keeps the text look;
#1048 supplies the default label for that state.

The `<tf-pager>` parts reproduce both paging looks. With `enable_icons`
on (the default) the shipped stylesheet paints the theme GIF backgrounds
on the button parts; with `enable_icons: false` the bridge sets the
`btn_*_page_text` captions. `btn_*_page_html` is user markup and keeps
the legacy button spans (`src/modules/paging.js`).

The `<tf-*>` demos carry no component presentation CSS (the shared
`partials/style.html` partial styles page chrome only); components without
shipped `::part()` rules render unstyled native controls.

Parity is a target, not a property of the current build.

## 3. Work units: one issue per component

Each component has its own parity issue with its own checklist, tests and
closing gate. A parity issue rides the milestone its component's bridge
landed in: milestone 4 for the table-filter, tf-status, tf-rows-counter and
tf-clear-button work, milestone 2 for the pager, results-per-page,
checklist and sort-header work, milestone 3 for tf-help, tf-loader,
tf-no-results and tf-popup-filter. The "Styling modernization (post-1.0)"
milestone tracks only post-v1.0.0 work (#943, #944, #945, #969), not parity.

| Component | Legacy stylesheet | Issue | Milestone |
|---|---|---|---|
| `<table-filter>` | `static/style/table.styl`, `filters.styl`, `toolbar.styl` | [#1076](https://github.com/koalyptus/TableFilter/issues/1076) | 4 — CI maintenance & release |
| `<tf-status>` | `static/style/status-bar.styl` | [#1077](https://github.com/koalyptus/TableFilter/issues/1077) | 4 — CI maintenance & release |
| `<tf-rows-counter>` | `static/style/rows-counter.styl` | [#1078](https://github.com/koalyptus/TableFilter/issues/1078) | 4 — CI maintenance & release |
| `<tf-clear-button>` | `static/style/reset-button.styl` | [#1079](https://github.com/koalyptus/TableFilter/issues/1079) | 4 — CI maintenance & release |
| `<tf-pager>` | `static/style/paging.styl` | [#1080](https://github.com/koalyptus/TableFilter/issues/1080) | 2 — Accessibility pass & feature bridges |
| `<tf-results-per-page>` | `static/style/paging.styl:66` (`select.rspg`), `:72` (`span.rspgSpan`) | [#1081](https://github.com/koalyptus/TableFilter/issues/1081) | 2 — Accessibility pass & feature bridges |
| `<tf-checklist>` | `static/style/filter-checklist.styl` | [#1082](https://github.com/koalyptus/TableFilter/issues/1082) | 2 — Accessibility pass & feature bridges |
| `<tf-sort-header>` | `static/style/sort.styl`, `table.styl`, `grid-layout.styl` | [#1128](https://github.com/koalyptus/TableFilter/issues/1128) | 2 — Accessibility pass & feature bridges |
| `<tf-help>` | `static/style/help.styl` | [#1083](https://github.com/koalyptus/TableFilter/issues/1083) | 3 — Accessible overlays & instructions |
| `<tf-loader>` | `static/style/loader.styl` | [#1102](https://github.com/koalyptus/TableFilter/issues/1102) | 3 — Accessible overlays & instructions |
| `<tf-no-results>` | `static/style/noresults.styl` | [#1111](https://github.com/koalyptus/TableFilter/issues/1111) | 3 — Accessible overlays & instructions |
| `<tf-popup-filter>` | `static/style/filters.styl:98-111` (`.popUpFilter`, `.popUpPlaceholder`) | [#1120](https://github.com/koalyptus/TableFilter/issues/1120) | 3 — Accessible overlays & instructions |
| `<tf-dropdown>` | `static/style/filters.styl` (`.flt`, `select.flt_multi`) | [#1204](https://github.com/koalyptus/TableFilter/issues/1204) | 2 — Accessibility pass & feature bridges |
| `<tf-cols-visibility>` | `static/style/extensions/colsVisibility.styl` | [#1215](https://github.com/koalyptus/TableFilter/issues/1215) | Vite pipeline rollout & legacy bundle |
| `<tf-filters-visibility>` | `static/style/extensions/filtersVisibility.styl` | [#1223](https://github.com/koalyptus/TableFilter/issues/1223) | Vite pipeline rollout & legacy bundle |
| `<tf-active-column>` | `static/style/active-header.styl` | [#1226](https://github.com/koalyptus/TableFilter/issues/1226) | 2 — Accessibility pass & feature bridges |

The epic [#1049](https://github.com/koalyptus/TableFilter/issues/1049) holds
only the cross-cutting work (`::part` naming, host-class to part mapping,
`static/style` plumbing, theme matrix, shared harness) and closes when every
component issue closes.

## 4. Per-component issue template

1. Legacy stylesheet source with `file:line` references and the legacy class
   list.
2. Host class the bridge applies, and the legacy class to `::part` mapping.
3. An explicit statement when a part has **no** legacy equivalent, so "parity"
   is not claimed where it cannot exist (checklist trigger, help modal,
   `results-label`/`results-text` — the legacy label is a sibling `span.rspgSpan`
   with no association to the select, `src/modules/paging.js:833-848`).
4. The demo page that proves the component with zero page CSS.
5. Themes: `default`, `mytheme`, `skyblue`, `transparent`.
6. Bridge-state coupling, e.g. `<tf-pager>` requires `enable_icons: false`
   (`src/modules/paging.js:383-385`), which also moves the clear button onto
   the element path and drops the theme-painted eraser (#1048). The clear
   button routes through the element when it is registered and no custom
   `btn_reset.html` is configured; icons-off passes an empty `text` so the
   part keeps the text look, and #1048 supplies the default label.
7. Evidence lines for the release gate (§6).

## 5. Release gate

The gate is [#1075](https://github.com/koalyptus/TableFilter/issues/1075)
("Release v1.0.0: visual parity gate", milestone "v1.0.0 Release"). It lists
every component issue and cannot be closed without evidence. It also tracks the
non-styling blockers (#1027, #1012, #965) and the closure of milestones 1-4.

"Legacy default look" means the legacy visual language, not pixel identity. A
component may deviate where its accessible implementation requires it — for
example the native `<dialog>` top layer for `<tf-help>` instead of the legacy
absolutely positioned box. Deviations are approved per component and recorded
in that component's issue.

## 6. Evidence tiers

| Tier | What it is | Cost | Role |
|---|---|---|---|
| **A** | One screenshot per component per shipped theme, attached to #1075, plus an explicit sign-off line per component | Minutes per component at release; no tooling | **Mandatory** release evidence |
| **B** | A handful of `getComputedStyle` assertions per component pinning invariants the legacy stylesheet defines (colour, border, padding, width) | An afternoon per component, inside the existing Playwright suite | Optional, opportunistic; **not** a release condition |
| **C** | Screenshot baselines and visual-regression diffing | A project of its own | Out of scope for the gate |

Tier A is the gate because it produces an artefact someone can inspect. Tier B
proves that a shipped rule reaches a part, not that the result looks like
legacy; it cannot judge spacing, hierarchy or alignment. Tier C stays out of
scope: making automated visual verification a precondition would turn a parity
commitment into a tooling project.

## 7. Rules

- Parity work stays additive: no token removal, no class rename. Token
  modernization remains in the "Styling modernization (post-1.0)" milestone.
- The component demos carry no presentation CSS beyond optional consumer
  overrides; a demo rule that styles a part is a gap, not the shipped default.
- A new `tf-*` element adds its parity issue in the same PR that scaffolds the
  element, and adds an evidence line to #1075. Without it the scaffold is not
  done.
