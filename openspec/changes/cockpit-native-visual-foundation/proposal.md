# Proposal: cockpit-native-visual-foundation

<!-- D57 updated in docs/decisions.md alongside this change. -->

## Why

The BizSim cockpit currently looks like an unstyled engineering form nested inside DSH: `shell.mjs` references a nonexistent `--dsw-alias-label-error` token (turning `No-go` black instead of red), cards mix `1px` heavy borders with hand-coded radii instead of DSH's `0.5px` hairline and `--dsw-radius-*` hierarchy, all controls bypass DSH's frozen zero-dependency `@deepseek-ai/dsh-client-ui-primitives` (`PLATFORM_MODULES`), Start-page guide entries omit `icon` (rendering grey cubes), `FINAL.md` and evidence artifacts open raw text in a new browser tab instead of DSH's split-pane `ui-sidebar-documentpreview`, and the blank-session hero mark remains the DSH fish while the sidebar is branded BizSim (D41). Source issue: [2026-11-26-cockpit-native-ux-elevation](../../../_backlog/issues/2026-11-26-cockpit-native-ux-elevation.md).

## 可观察断言

- 入口: DSH 右侧栏 Start 页 / `BizSim` 决策简报 / `Decision` 全屏视图 / 新建空白会话首屏 Hero
- 看到: `No-go` 与错误状态以 `--dsw-alias-state-error-primary` 真实呈红色、卡片采用 `0.5px` 发丝线与 DSH 圆角/语义柔底、`ui-primitives` 通过薄适配层呈现（无宿主回退安全）、Start 页与空白页 Hero 显示 BizSim 罗盘标、点击 `FINAL.md` 与主要证据文档可在会话上下文可用时于原生分屏文档预览器打开
- 反例: 若把 `shell.mjs` 中的 `--dsw-alias-state-error-primary` 改回 `--dsw-alias-label-error`，或删除 Start 页 `icon` / `openResource` 预览调用，`cockpit-surface.spec.mjs` 与 `cockpit-client.spec.mjs` 立即转红报错

## What Changes

- Fix broken/mismatched CSS tokens (`--dsw-alias-state-error-primary`, `color-mix` error fill + `success/warn-tertiary` soft fills, `--dsw-alias-link`, `--dsw-alias-state-business-primary`, `--dsw-alias-bg-module-platform`, `0.5px` neutral hairlines, `--dsw-radius-*`, `corner-shape: round`) and elevate visual hierarchy across Brief, Decision, Process, Cases, and Settings without altering the 4-tab layout or scroll invariants.
- Evolve D57 by adding a thin defensive adapter (`dsh-primitives.mjs`) that consumes DSH's shell-static `require('@deepseek-ai/dsh-client-ui-primitives')` when present (zero runtime npm dependency) and falls back cleanly in keyless tests or when a primitive is absent.
- Upgrade `FINAL` and case evidence links (`BASIS.md`, `SCENARIOS.md`, `ASSESSMENT.md`, `PANEL.md`) to construct `dsh-resource://file/session/<id>/<path>` and open in `ui-sidebar-documentpreview` via `ctx.sidebarRight.openResource(..., { preferNewPane: true })`, preserving `/bizsim/final` fallback.
- Supply `BizSimMark` (`size`, `className`, `currentColor`) on Start-page `guide[0].icon` and root-scoped `conversation.hero.brand.mark` (`priority: -1`, mark-only).
- 明确不做：不编辑 `vendor/dsh`；不引入 runtime npm 依赖或 `@deepseek-ai/dsh-client-ui-dockkit`；不改变 4 个右栏 Tab 数量或左栏导航布局（留待 Change 2/3）；不增加对话流常驻槽位或事件刷新（留待 Change 3/3）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: adopt DSH shell-static `ui-primitives` + corrected token/hairline/radius hierarchy with fallback, open `FINAL` and case evidence in DSH native document preview, and supply Start-page guide icons + mark-only `conversation.hero.brand.mark`.

## Impact

- Owner files: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/` (`dsh-primitives.mjs`, `index.mjs`, `style.mjs`, `shell.mjs`, `helpers.mjs`, `primitives.mjs`, `dictionaries-zh.mjs`, `dictionaries-en.mjs`, `registration.mjs`, `surfaces/brief.mjs`, `surfaces/process.mjs`, `surfaces/cases.mjs`, `surfaces/settings.mjs`, `client.js`, `README.md`), `docs/decisions.md`, `docs/design/40-cockpit.md`, `docs/spec-trace.md`, `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`
- Compatibility: zero `vendor/dsh` edits; zero new runtime npm dependencies; existing sidebar tab contracts, route contracts, and pure hook-free document builders remain intact.
- Acceptance: `AC1` and `AC2` of `2026-11-26-cockpit-native-ux-elevation`.

## Decomposition

- source_issue: `2026-11-26-cockpit-native-ux-elevation`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 按 OpenSpec 独立落地边界与 D49 上限拆为 3 个垂直 `cockpit` 变更：1/3 负责不改 Tab/布局契约的视觉底座、原生控件适配、文档分屏预览与品牌标补全；2/3 负责左栏全宽 Cases 与右栏合一 BizSim 信息架构切换；3/3 负责对话流常驻感知与事件刷新。
- not_split_because: 令牌修复、薄适配层、文档预览与品牌补全共同服务 Change 1/3 的“零结构破坏视觉底座”验收闭环，合并于本变更一次过审，遵守 N <= 3。
- landing_order: `cockpit-native-visual-foundation` (1/3) → `cockpit-native-ia-and-cases-hub` (2/3) → `cockpit-ambient-and-live-sync` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: 如何在零 `vendor/dsh` 修改、零 runtime npm 依赖且不打破既有 Tab/Shell/Document 测试的前提下，安全接入 DSH 原生 `ui-primitives`、修复视觉令牌层级、启用原生分屏文档预览并补齐 Start 页与 Hero 品牌标？
- adjacent contracts: `host-boundary` (`vendor/dsh` read-only + zero runtime dep), `cockpit` bilingual & `CockpitShell` contracts
- evidence seam: `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `probes/e2e/page-replay.mjs`, `probes/e2e/dom-replay.mjs`
- not in scope: 左栏 `sidebar.panellist` / 右栏 4 合 1 架构调整 (`cockpit-native-ia-and-cases-hub`), 对话流增量挂槽 / 一次性展开 / 事件驱动刷新 (`cockpit-ambient-and-live-sync`)
- triggered policies: `docs/design/45-cockpit-copy.md`, `tests/contracts/client-modules.spec.mjs`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/` (`dsh-primitives.mjs`)
- discovery entry: Start-page capsule icon, Hero brand mark, Brief/Decision/Process surfaces & `FINAL`/evidence links
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs` & `tests/contracts/cockpit-surface.spec.mjs`
