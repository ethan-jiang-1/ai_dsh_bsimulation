# Proposal: fix-cockpit-live-reactivity-and-feedback

## Why

Round 2 DSH `0.2.2-rc.5` exploratory QA uncovered three P1 defects across live cockpit reactivity and compact surface feedback (`BUG-625`, `BUG-626`, `BUG-627`):
1. `useProcess` and `useStudio` never subscribed to `onStoreData(key)`, staying permanently frozen on stale data as an active run advanced through phases until the user switched browser windows; and `ProcessTab` crashed with `TypeError` if `d.checks` or `d.pev.findings` was absent.
2. `ExpertToolCard` read `cachedRunPathOf` and `cachedPanelistVerdict` synchronously without subscribing to projection or studio verdict updates, leaving artifact buttons and verdict badges permanently missing when rendered before cache hydration.
3. `CaseDocActions` compact menu (`<= 480px` / `< 300px` narrow right sidebar) closed immediately on clicking "Copy One-Pager" with zero visual or `role="status"` feedback for `copied`, `copyFailed`, or `emptyFinal`.

## 可观察断言

- 入口: 推演活跃进行中的「过程」Tab 与「决策台」、子智能体专家卡片（`ExpertToolCard`）、窄屏/窄右侧栏文档预览操作栏（`CaseDocActions`）。
- 看到: 主投影阶段或时间推进时 `useProcess` 与 `useStudio` 自动增量刷新且无 2s 轮询风暴、`ProcessTab` 对缺省 `checks`/`pev.findings` 容错不崩；缓存后水合时 `ExpertToolCard` 响应呈现产出文档按钮与评审立场标签；窄栏紧凑菜单点复制后栏内保留 `role="status"` 状态反馈。
- 反例: 回退 `store.mjs` / `studio-store.mjs` / `process.mjs` / `tool-views.mjs` / `doc-actions.mjs` 对应行后，`cockpit-studio.spec.mjs`、`cockpit-expert-onboarding.spec.mjs`、`cockpit-intake-concierge.spec.mjs` 对应回归必须变红。

## What Changes

- Add `projectionFingerprint(key)` in `store.mjs` and subscribe `useProcess` and `useStudio` to `onStoreData(key)` so live projection advances refresh both views without refetch storms on identical 2s polls; guard missing `d.checks` and `d.pev.findings` in `surfaces/process.mjs`.
- Add `onStudioVerdicts` listener registry in `studio-store.mjs` and subscribe `ExpertToolCard` to `onStoreData` and (for panelists) `onStudioVerdicts`.
- Render a `role="status"` feedback span beside the compact `CaseDocActions` trigger whenever `copyStatus !== 'idle'`.
- 明确不做：不新增后台轮询定时器（严格复用既有单 store 2s 投影推送），不触碰 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`
- Compatibility: preserves lazy single-store architecture and direct-call unit tests
- Acceptance: all 53 tests across the three contract suites pass GREEN + `pnpm backlog:prove-red` RED→GREEN on `BUG-625..627`

## Decomposition

- source_issue: `BUG-625-process-and-studio-hooks-frozen-on-live-updates-and-null-crash`
- change_count: 1
- this_change: none
- carried_issues: `BUG-626-expert-tool-card-unreactive-to-projection-and-studio-hydration`, `BUG-627-doc-actions-compact-menu-hides-copy-feedback`
- why_this_many: one contract family governing reactive client data hydration and visible status feedback across secondary cockpit surfaces
- not_split_because: `BUG-625` and `BUG-626` both wire subscriptions onto the same `store.mjs`/`studio-store.mjs` event hooks, and `BUG-627` completes reactive feedback on the document preview bar
- landing_order: 3 of 4 Round 2 bug-fix clusters

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/{store,studio-store,surfaces/process,surfaces/tool-views,surfaces/doc-actions}.mjs`
- seam: ui
- bounded question: keep secondary cockpit surfaces (`ProcessTab`, `DecisionView`, `ExpertToolCard`, compact `CaseDocActions`) reactive to live data changes and action outcomes without polling storms
- adjacent contracts: `cockpit/ui::Live Expert Room renders role-specific subagent tool views`, `cockpit/ui::Blank Lead Quickstart dock and case document actions stay scoped and draft-only`
- evidence seam: `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs` + `pnpm backlog:prove-red`
- not in scope: Cases hub viewer mode, run-settings locale mapping, dock CSS alignment
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: `tests/contracts/cockpit-studio.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-studio.spec.mjs`
