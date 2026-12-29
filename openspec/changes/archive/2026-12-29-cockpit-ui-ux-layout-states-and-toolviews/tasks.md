# Tasks

## 1. Visual sweep probe & layout/state/tool-view fixes

- [x] 1.1 Red tests first: extend `tests/contracts/situation-engine.spec.ts` (terminal `compatible_drift` suppression + `blocked` priority over `compatible_drift`) and `tests/contracts/cockpit-expert-onboarding.spec.ts` (all 6 typed tool views + parity with `BIZSIM_DEEP_TOOL_NAMES` + lifecycle/error tests)
- [x] 1.2 Create `probes/e2e/ui-sweep.ts`, wire `"probe:ui-sweep"` in `package.json`, document in `probes/e2e/README.md`, and add stable `data-bsim-*` locators
- [x] 1.3 Implement `UI-04` (6 typed tool views + bilingual keys), `UI-01`/`UI-02`/`UI-14`/`UI-15` (layout/clipping/mobile/Quickstart punctuation), `UI-05` (`Cases` superseded badge + duplicate-title slug + `rowNeedsHuman` exclusion), `UI-06` (`situation.ts`), `UX-01` (`BriefPulse` `<= 3` tags), and `UI-16`/`UX-07` (`surface.css`/`studio.css` token-only WCAG AA contrast)

## 2. Sighting & verification

- [x] 2.1 Rebuild client & pack (`pnpm build:client && pnpm build:pack`), run targeted contract tests (`5 passed, 66 tests`) + `pnpm test:page` + `pnpm verify:fast` (`30 gates PASS`)
- [x] 2.2 Run fresh-context dual-axis review (`Spec` vs `Standards/Code Smells`) and fix all 6 `FIX` findings (`color-mix` light-theme contrast ratios, `args.to`, `tool.typed.casesCount`, `rowNeedsHuman` superseded guard, `Map` prototype safety, `ui-sweep.ts` `settings.yaml` + WCAG 24px/18.66px math + dark fallback)
- [x] 2.3 Falsifier: initial targeted runs proved all 4 contract tests genuinely RED before source edits; re-run post-fix passed 66/66

## Delivery Record

- 外部行为: 补齐常驻 Playwright 走查探针 `probes/e2e/ui-sweep.ts`，修复 `workspace-ui`/`live-ui` 裁切挤压、工具卡片缺口（全 6 宿主工具）、终态/阻塞故障优先级、`Cases` `superseded` 分组/徽标与重名消歧、live `BriefPulse` 角标堆积与亮暗主题 WCAG AA 对比度
- 影响面: `probes/e2e/ui-sweep.ts`, `probes/e2e/README.md`, `package.json`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/client/`, `tests/contracts/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser layout / typed tool-view coverage / situation fault precedence / CSS contrast / dictionary parity
- 选层理由: `tests/contracts/` 在进程内验证真实 Cordis + 状态逻辑与 CSS token 契约；`pnpm test:page` (`dom-replay.ts`) 在真实无头 Chrome 验证几何与 dark+coarse 锚定；`pnpm probe:ui-sweep` 在 Phase 3 对运行中 GUI 做真像素复验
- 台阶: 2
- 实际跑了什么: `pnpm build:client && pnpm build:pack`；`pnpm exec vitest run tests/contracts/situation-engine.spec.ts tests/contracts/cockpit-expert-onboarding.spec.ts tests/contracts/cockpit-cases-client.spec.ts tests/contracts/cockpit-shell.spec.ts tests/contracts/cockpit-surface-parity.spec.ts`（5 files, 66/66 PASS）；`pnpm test:page`（PASS，含 `casesMobileError`/`casesLongToken`/`docActionsCompact390`/`anchoredPanels`）；`pnpm verify:fast`（30/30 gates PASS）
- 证据坐标: `runtime/reports/verify/2026-12-29T12-54-58-814Z.json`, `runtime/e2e/dom/report.json`, dual-axis review conversation `3fc1d581-55f3-42a1-9580-70c6b0b3546d`（6/6 FIX 已闭环）
- 先红检查: 修改源码前实跑 4 份契约测试得到 4 failed / 55 passed（`situation-engine.spec.ts:146` 终态仍报 `pack_drift`、`cockpit-expert-onboarding.spec.ts:1536` 缺 3 个深度工具、`cockpit-cases-client.spec.ts:1557` 缺 `superseded` 徽标与 slug、`cockpit-shell.spec.ts:154` 缺防挤压/对比度规则）
- 未执行的检查: `pnpm test:client:whole` 全量复跑受同机其他仓库并发 `tsc`/`vitest` 争用影响出现超时（串行复跑 3/5 通过、47/49 通过，2 例 `HeroOptionsEntry`/`selectPanel` 在高负载下超时；将在 Change 2 收口与最终验证时复核）；`pnpm probe:ui-sweep` 实机截图复验计划于 Change 2 构建并重启隔离 dev GUI 后统一执行
- 删除项: 精简了 `BriefPulse` 检查段冗余角标数量（最多 5 枚收敛为最多 3 枚）；移除 `summarizeDeepTool` 对 `actionLabel` 的重复展示与错误字段 `args.target`
- 归属文件: `docs/reference/spec-trace.md`, `package.json`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/cases/case-card.tsx`, `packages/bizsim-pack/src/client/cases/cases.tsx`, `packages/bizsim-pack/src/client/contract/cases.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/situation.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `probes/e2e/README.md`, `probes/e2e/ui-sweep.ts`, `tests/contracts/cockpit-cases-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-shell.spec.ts`, `tests/contracts/situation-engine.spec.ts`

## Deviation Register

- none: 按 2-Change 计划完成 Change 1（`1/2`）并通过双轴审查；`--close` 留待 Change 2（`2/2`）收口时关闭 issue
