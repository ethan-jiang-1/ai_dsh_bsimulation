# Proposal: cockpit-ui-022-cases-sidebar-and-hero-truthfulness

## Why

Round 2 live exploratory testing on DSH `0.2.2-rc.5` surfaced three related P1 UI/UX truthfulness and state-consistency defects across the sidebar hover card, Cases Hub preview pane, and blank-session Hero pace button (`BUG-614`, `BUG-615`, `BUG-617`):

1. **BUG-614 (P1, sidebar hover card leaks raw case slug)**: When hovering a bound BizSim session row in DSH `0.2.2`'s left sidebar, `SessionRowHover` renders `BizSim: case-whatif` (raw directory slug) instead of the commercial case question (`Should the plan hold?` or localized `立项待确认` / `Framing pending`), violating the zero-raw-slug commercial UI contract.
2. **BUG-615 (P1, Cases preview stale on filter & closes on Escape inside host modals)**: In `Cases`, filtering or searching out the currently selected case leaves `CaseDetailPane` stuck open displaying the excluded case (hiding the list/empty state on narrow screens), and pressing `Escape` inside an open DSH modal (such as Settings) propagates to `Cases`' global `document` `keydown` listener and silently dismisses `CaseDetailPane` underneath.
3. **BUG-617 (P1, HeroOptionsEntry lies on unavailable/errored/unpersisted settings)**: `HeroOptionsEntry` ignores `runView.unavailable` (`dsh-default-workspace`), `runView.error` (HTTP 500), `runView.localeError`, `runView.saveError`, and unpersisted empty `custom` drafts, falsely displaying `推演节奏：自动` or `推演节奏：自定义` instead of truthful settings status.

## 可观察断言

- 入口: DSH `0.2.2` 左侧边栏会话悬停卡片（`SessionRowHover`）、历史案件列表与右侧预览窗格（`Cases` / `CaseDetailPane`）以及空白 Lead 会话 Hero 顶栏（`HeroOptionsEntry`）
- 看到: 悬停卡片展示商业问题标题（缺省时展示「立项待确认」/ `"Framing pending"`）并将原始 `case-*` slug 仅留在 `title` 提示中、长标题单行省略；在 Cases 搜索或筛选排除当前选中案件后右侧预览立即消失且清空搜索不复活，打开宿主弹窗按 `Escape` 不穿透关闭底层预览窗格；`HeroOptionsEntry` 在默认工作区不可保存时显示「推演设置」、读取 500 时显示「推演设置 · 未读取」、未落盘空 `custom` 草稿时显示已落盘档位而非「自定义」。
- 反例: 撤回 `ambient.mjs`/`shell.mjs`、`cases.mjs` 或 `quickstart.mjs` 对应修复后，`tests/contracts/dsh-whole-client.vitest.ts` 对应三条回归用例与 `pnpm backlog:prove-red` 立即转红。

## What Changes

- `packages/bizsim-pack/src/client/surfaces/ambient.mjs` & `packages/bizsim-pack/src/client/shell.mjs`:
  - Render `caseHeadline(t, cached.data, tr(t, 'tab.title'))` in `SessionRowHover`, keep `run.id` on the `title` attribute, and add `.bsim-row-hover-title` single-line ellipsis truncation using pure layout rules (`--dsw-*` tokens only).
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`:
  - Resolve `selectedItem` from `filtered` (instead of unfiltered `joined.cases`) before early returns and clear `selectedPath` via `useEffect` when a non-empty `joined.cases` no longer contains `selectedItem`.
  - Guard `Cases`' global `Escape` listener against `event.defaultPrevented` and active host modals/menus (`[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]`).
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`:
  - Add `heroPaceLabel(t, view, cwd)` in `HeroOptionsEntry` to mirror `settingsEntryLabel`'s truthful precedence (`unavailable`, `error`, `localeError`, `saveError`, persisted-first with empty-`custom` fallback to `auto`), preserving normal loading/hydrated `推演节奏：<pace>` labels.
- Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client` and add 3 permanent regressions in `tests/contracts/dsh-whole-client.vitest.ts`.
- 明确不做：不修改 `vendor/dsh`（守 `R-001`）；不在字典外引入字面量 CJK 或硬编码色值（守 `R-042`、`CHARTER.md` §10）；不修改 `openspec/specs/` 条款（全部严格遵循既有 `cockpit/ui` 契约）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: Pure client-side surface fixes with zero new DSH APIs, zero dictionary key additions, and clean Cordis `dispose()` teardown.
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` (3 new regressions), `tests/contracts/cockpit-*.spec.mjs`, live Chrome re-verification, and per-card `pnpm backlog:prove-red` RED → GREEN.

## Decomposition

- source_issue: `BUG-614-session-row-hover-leaks-raw-case-slug`
- change_count: 1
- this_change: none
- carried_issues: `BUG-615-cases-detail-stale-on-filter-and-modal-escape`, `BUG-617-hero-options-pace-lies-on-error-or-unpersisted-custom`
- why_this_many: one contract family (`cockpit/ui` commercial headline, Cases filter/Escape truthfulness, and Hero settings truthfulness across sidebar/Cases/Hero); 3 cards, 1 client bundle landing
- not_split_because: all three bugs are client surface state/truthfulness defects rebuilt into the single `client/client.js` bundle and verified on the same 66-plugin whole-client harness
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: How do `SessionRowHover`, `Cases`, and `HeroOptionsEntry` stay commercially truthful across hover cards, search/filter/modal transitions, and degraded workspace settings without touching `vendor/dsh`?
- adjacent contracts: `openspec/specs/cockpit/ui/spec.md`, `openspec/rejected/cockpit.md` (`R-037`, `R-042`, `R-043`, `R-046`), `openspec/rejected/platform.md` (`R-001`)
- evidence seam: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-*.spec.mjs` + live Chrome re-verification
- not in scope: `vendor/dsh` edits, read-only viewer isolation or resume drafts (already landed in Cluster 2A), or spec deltas
- triggered policies: UI/UX pre-merge verification contract (`docs/engineering/testing.md`)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- discovery entry: Round 2 live DSH `0.2.2-rc.5` Chrome exploratory testing (sidebar hover card, Cases filter + Settings modal Escape, Hero settings boundaries)
- earliest capture layer: whole-client vitest (`tests/contracts/dsh-whole-client.vitest.ts`)
