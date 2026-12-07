# Proposal: fix-dsh-022-cockpit-round3

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Live DSH `0.2.2-rc.5` Round 3 exploratory UI/UX QA exposed 12 P0/P1 defects (`BUG-630` through `BUG-641`) across three coupled cockpit surfaces:
1. **Viewer host-link & session isolation (`BUG-630`–`BUG-632`)**: View-mode `enterSession` triggers `installSessionLink` ownership warnings / `state.json` hijack and startup blank sessions emit spurious `session.link.refused`; `findPersistedBinding` still reads removed `projectionValues` instead of DSH `0.2.2` `projections.values.workingDirectory`; and `openCase` leaks unarchived blank sessions on `session/enter` failure or supersede.
2. **Cases Hub error attribution, mobile visibility, empty state & doc links (`BUG-633`–`BUG-636`)**: Mobile `CaseDetailPane` hides `openError` inside `display: none` master pane; unreadable cases group into `active` and trigger HTTP 400 projection losing `state.json` vs `DECISIONS.md` attribution; empty custom workspaces show competing primary CTAs, ignore the custom workspace in favor of `default-bsim-workspace`, and leak `cases.notRun` jargon; and `CaseDetailPane` document links call unmounted `sidebarRight.openResource` before `openWithDoc`.
3. **Narrow popovers, settings draft hygiene, What-If accessibility, readonly chrome & session scoping (`BUG-637`–`BUG-641`)**: Compact `CaseDocActions` menu and inline copy status clip off-screen and blow out `PreviewFrame` header at `390×820`; `SettingsTab` retains abandoned empty `custom` drafts on unmount, breaking cross-tab sync; `WhatIfLab` nests interactive `BasisRefChip` buttons inside `<label>`; readonly historical viewers show the new-simulation `hero.subtitle` and desktop-only `ambient.readonlyHint`; and `retainDecisionView` uses a global refcount instead of per-session scoping.

## 可观察断言

- 入口: 在已安装 `dsh-bizsim-pack` 的 DSH Web `0.2.2-rc.5` 中打开 `Cases`（桌面与 `390×820` 窄屏）、只读查看器、文档预览 `FINAL.md` 头部、推演设置及决策台 `WhatIfLab` 滑块，并对照 `bizsim-host.jsonl` 与磁盘 `state.json`。
- 看到: 只读查看器不改写磁盘 `state.json`、不记虚假链接告警且收敛新建引导副标题；休眠绑定读取 `projections.values.workingDirectory`；失败或被取代的 `openCase` 回收空白会话；`Cases` 将损坏案件分入独立组并在预览无 400 归因，空自定义工作区呈单主按钮，移动端详情直接展示打开错误，文档链接直走 `openWithDoc`；`390×820` 下 `CaseDocActions` 菜单与浮层状态完整落在视口内；卸载放弃的空自定义草稿自动恢复；`WhatIfLab` `<label>` 不再嵌套 `<button>`；多会话打开决策台互不压制 `CaseProgressDock`。
- 反例: 撤销上述任一源修复 hunk 并运行 `pnpm backlog:prove-red BUG-630..641`，对应永久回归测试立即变红。

## What Changes

- Host session isolation (`workspace.mjs`, `session-link.mjs`) & client `openCase` cleanup (`actions.mjs`) for `BUG-630`–`BUG-632`.
- Cases Hub grouping/filtering, mobile detail `openError`, unreadable `CaseDetailPane` attribution without HTTP 400, single-CTA custom workspace empty state, and `openWithDoc`-first document navigation (`cases.mjs`, `surfaces/cases.mjs`, `surfaces/case-card.mjs`, `dictionaries-{zh,en}.mjs`) for `BUG-633`–`BUG-636`.
- Compact `CaseDocActions` viewport-clamped menu and floating status badge (`doc-actions.mjs`, `studio-styles.mjs`), `SettingsTab` unmount cleanup for abandoned empty custom drafts (`settings.mjs`, `surfaces/settings.mjs`), accessible `WhatIfLab` `<label htmlFor>` + sibling `BasisRefChip` (`decision-studio.mjs`), readonly hero/hint convergence (`helpers.mjs`, `registration.mjs`, `shell.mjs`, `dictionaries-{zh,en}-intake.mjs`), and session-scoped `retainDecisionView(sessionId)` (`store.mjs`, `decision-studio.mjs`, `ambient.mjs`) for `BUG-637`–`BUG-641`, plus rebuilt `packages/bizsim-pack/client/client.js`.
- 明确不做：不修改 `vendor/dsh/`（遵守只读铁律），不改变既有规格边界或新增独立写文件路由，不放宽任何门禁基线。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/case-card.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: backward compatible with existing test fixtures and DSH `0.2.2` Cordis client/host contracts while preserving zero non-custom breaks and bilingual dictionary parity.
- Acceptance: `tests/lib/host/host-session-link.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, plus live DSH `0.2.2-rc.5` CDP verification and `pnpm backlog:prove-red` 12/12.

## Decomposition

- source_issue: `BUG-630-unlinked-view-mode-session-link-hijack-and-warn`
- change_count: 1
- this_change: none
- carried_issues: `BUG-631-dormant-session-observation-wrong-projection-field`, `BUG-632-open-case-leaks-orphan-blank-session-on-enter-error-or-supersede`, `BUG-633-cases-mobile-detail-hides-open-error`, `BUG-634-cases-unreadable-misgrouped-and-preview-loses-attribution`, `BUG-635-cases-empty-state-competing-primaries-and-workspace-jargon`, `BUG-636-cases-detail-doc-link-throws-unmounted-sidebar-warning`, `BUG-637-doc-actions-compact-menu-and-status-clip-offscreen-at-390px`, `BUG-638-settings-custom-draft-sticks-error-and-locks-cross-tab-sync`, `BUG-639-whatif-slider-nests-interactive-basis-chip-inside-label`, `BUG-640-readonly-viewer-leaks-new-sim-hero-and-desktop-only-hint`, `BUG-641-decision-view-active-global-refcount-hides-dock-in-other-sessions`
- why_this_many: All 12 P0/P1 defects belong to one exploratory QA campaign hardening `dsh-bizsim-pack` cockpit/host fidelity on DSH `0.2.2-rc.5` under existing `cockpit/ui` and `cockpit/projection` contracts (`x-conforms-to` without changing main specs).
- not_split_because: Bundling into one coherent `x-conforms-to` bugfix change rebuilds `client/client.js`, validates the whole 66-plugin client and Chromium `390×820` geometry together, and runs settlement (`export-dist` + `test:mutants --record-baseline`) once rather than paying redundant multi-change overhead.
- landing_order: 1 of 1 consolidated Round 3 DSH 0.2.2 regression fix change.

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: How must DSH `0.2.2` host session linking, dormant observation, Cases Hub states, compact header popovers, settings drafts, What-If accessibility, readonly hero/hints, and DecisionView tracking uphold existing `cockpit/ui` and `cockpit/projection` contracts?
- adjacent contracts: `cockpit/ui`, `cockpit/projection`, `enterSession`, `installSessionLink`, `openCase`, `Cases`, `CaseDocActions`, `SettingsTab`, `WhatIfLab`, `BizSimHeroMark`, `retainDecisionView`.
- evidence seam: Host unit specs (`tests/lib/host/host-{session-link,workspace}.spec.mjs`), SSR parity (`tests/contracts/cockpit-surface-parity.spec.mjs`), whole-client 66-plugin Vitest (`tests/contracts/dsh-whole-client.vitest.ts`), and real Chromium `390×820` (`probes/e2e/dom-replay.mjs`).
- not in scope: Modifying `vendor/dsh/`, altering non-cockpit skills/methodology, or relaxing any test/lint/complexity baseline.
- triggered policies: `docs/engineering/testing.md`, `openspec/rejected/cockpit.md`, `openspec/rejected/platform.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/ui/spec.md`, `openspec/specs/cockpit/projection/spec.md`
- discovery entry: Live DSH `0.2.2-rc.5` exploratory CDP, Cordis Inspector, and `bizsim-host.jsonl` inspection
- earliest capture layer: `tests/lib/host/host-session-link.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
