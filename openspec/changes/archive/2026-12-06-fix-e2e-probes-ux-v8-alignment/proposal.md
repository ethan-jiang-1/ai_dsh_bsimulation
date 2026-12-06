# Proposal: fix-e2e-probes-ux-v8-alignment

## Why

UX v7 (`a8c19046`, disabling `ui-agent-preset` with `agent-preset-registry.default: lead` and `performanceUsage: compact`) and UX v8 (`12f0f6c6` / `abf6c708` / `8e3b14ef`, converging right-sidebar guide labels to `商业决策简报` / `Decision Brief`, primary CockpitHub tabs to `简报 | 过程`, settings into the secondary `推演设置` popover, Cases 4-element cards with `[title="<slug>"]`, `完整决策简报` FINAL link, and `开始新推演` new-session CTA) updated the shipped product and `page-replay.mjs` / `dsh-page.mjs` / `cockpit-shot.mjs`, but left `probes/e2e/session.mjs` (BUG-600) and `probes/e2e/journey.mjs` (BUG-601) pinned to pre-v7/v8 selectors. As a result, `session.mjs` aborted before sending a prompt, and `journey.mjs` failed 15/19 journeys on valid UX v8 surfaces.

## 可观察断言

- 入口: `node probes/e2e/session.mjs` 与 `node probes/e2e/journey.mjs`（以及回归守卫 `node --test tests/checks/e2e/probe-report.test.mjs`）
- 看到: `session.mjs` 在 `ui-agent-preset` 隐藏时将 `report.presetSeat` 记为 `hidden-default` 并继续以 session log `agentPreset === presetId` 校验、同时兼容中英文工作区选择器与 compact 完成标记；`journey.mjs` 按 UX v8 商业化文案、`[title="<slug>"]` 卡片与头部锚点、以及 `推演设置` 二级入口驱动 19 条旅程且保持 `R-037` / `G18` / `symlink` / 写盘安全断言不降级。
- 反例: 回退 `probes/e2e/session.mjs` 或 `probes/e2e/journey.mjs` 任一改动后，`node --test tests/checks/e2e/probe-report.test.mjs` 对应测试必须翻红（由 `pnpm backlog:prove-red` 逐卡验证）。

## What Changes

- `probes/e2e/session.mjs`：兼容中英文 preset 触发器选择器，未挂载 `ui-agent-preset` 时记录 `hidden-default` 并依赖强制 session log `agentPreset === presetId` 校验；兼容中英文工作区选择器与 `performanceUsage: compact` 紧凑回合完成标记。
- `probes/e2e/journey.mjs`：对齐 UX v8 右栏 Guide 入口（`[data-sidebar-right-guide-entry="bizsim-cockpit"]` / `商业决策简报` / `Decision Brief`）、主分段（仅 `简报 | 过程` 且断言不含 `设置` Tab）、`focusSection('设置')` 通过头部 `推演设置` 弹层或 hero 节奏入口进入、`Cases` 卡片与头部以 `[title="<slug>"]` 匹配、`FINAL` 链接兼容 `完整决策简报` / `Full Decision Brief` / `/bizsim/final?`、`J6`/`J7`/`J12` 对齐 UX v8 文案，完整保留 `R-037` / `G18` / `symlink` / `settings-write` / `corrupt-settings` 断言。
- `tests/checks/e2e/probe-report.test.mjs`：新增两条浏览器无关回归断言锁定 `session.mjs` 与 `journey.mjs` 对 UX v7/v8 契约的对齐。
- 明确不做：不改动 `packages/bizsim-pack/**` 运行时行为，不把 live Chrome 执行塞入 `pnpm test`（遵守 `R-046`），不修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/e2e/session.mjs`, `probes/e2e/journey.mjs`, `tests/checks/e2e/probe-report.test.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible with profiles that explicitly re-enable `ui-agent-preset` or render English labels; preserves all existing CLI flags and report schemas.
- Acceptance: `node --test tests/checks/e2e/probe-report.test.mjs`, `pnpm backlog:prove-red` for both `BUG-600` and `BUG-601`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `BUG-600-session-probe-requires-hidden-preset-chip`
- change_count: 1
- this_change: fix-e2e-probes-ux-v8-alignment
- carried_issues: `BUG-601-journey-probe-broken-by-ux-v8`
- why_this_many: 1 change covering the `e2e-probe-ux-sync` contract family (browser E2E probes matching shipped UX v7/v8 UI anchors)
- not_split_because: both bugs are selector/anchor drift in `probes/e2e/` from the same UX v7/v8 transition and share the same deterministic test harness `tests/checks/e2e/probe-report.test.mjs`
- landing_order: 1/1

## Change Focus

- primary owner: `probes/e2e/`
- seam: gate
- bounded question: how to keep `probes/e2e/session.mjs` and `probes/e2e/journey.mjs` synchronized with UX v7/v8 DOM anchors and bilingual copy without relaxing provenance or safety assertions
- adjacent contracts: `docs/engineering/evaluation.md`, `probes/e2e/README.md`, `packages/bizsim-pack/cordis.patch.yml`
- evidence seam: `tests/checks/e2e/probe-report.test.mjs`
- not in scope: product UI changes under `packages/bizsim-pack/**`, live model runs during `pnpm test` (`R-046`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/`
- discovery entry: `probes/e2e/README.md`
- earliest capture layer: `tests/checks/e2e/probe-report.test.mjs`
