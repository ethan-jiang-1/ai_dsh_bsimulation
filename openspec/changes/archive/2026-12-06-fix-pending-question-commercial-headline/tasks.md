# Tasks

## 1. Unified commercial pendingQuestion headline (BUG-599)

- [x] 1.1 Write red regression tests covering `run.question === null` (`case-notready` / `case-intake-h0`) across `CockpitHub`, `CaseProgressDock`, `SessionHeaderChip`, `DeliverableTurnCard`, and `DecisionView`, confirming RED (`case-notready` leaked instead of `立项待确认`).
- [x] 1.2 Converge `CockpitHub`, `ambient.mjs::caseHeadline`, and `decision-studio.mjs::decisionDocument` onto shared `client/cases.mjs::caseQuestion(t, p.run.question)` with `title={p.run.id}` (including `SurfaceHeader` `levelTitle`), and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Record reverse-patch red→green evidence on `BUG-599-pending-question-leaks-raw-slug-in-cockpit`.

## 2. Sighting

- [x] 2.1 Real entry: 66-plugin real DSH Web runtime (`tests/contracts/dsh-whole-client.vitest.ts`) and real-disk SSR matrix (`tests/contracts/cockpit-surface-parity.spec.mjs`) verify all 5 surfaces display `立项待确认` / `Framing pending` when `run.question` is null while preserving `title="case-notready"`.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-599-pending-question-leaks-raw-slug-in-cockpit` applies the reverse patch in a throwaway worktree, observes RED, then observes GREEN on HEAD.

## Delivery Record

- 外部行为: 立项待确认案件（`run.question === null`）在右栏 `CockpitHub`、输入区 `CaseProgressDock`、`SessionHeaderChip`、`DeliverableTurnCard` 与 `DecisionView` 统一显示「立项待确认 / Framing pending」，不再泄露原始 `case-*` 目录名，悬停 `title` 保留内部 `run.id`。
- 影响面: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `_backlog/bugs/BUG-599-pending-question-leaks-raw-slug-in-cockpit.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI commercial headline regression leaking internal `case-*` slug on pending-H0 runs
- 选层理由: 66 插件真实客户端测试挂载全部 5 个真实 React 表面（含 `useProjection` 与弹层点击），辅以 `cockpit-surface-parity.spec.mjs` 真实磁盘 `case-intake-h0` SSR 校验，是看见所有受影响表面的最低确定性层。
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-surface-parity.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs`, `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "pending-H0 cases display commercial pendingQuestion" tests/contracts/dsh-whole-client.vitest.ts`, `pnpm backlog:prove-red BUG-599-pending-question-leaks-raw-slug-in-cockpit`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts :: pending-H0 cases display commercial pendingQuestion instead of raw case-* slug across CockpitHub, ambient surfaces, and DecisionView`, `tests/contracts/cockpit-surface-parity.spec.mjs`
- 先红检查: 修复前真实 `case-notready` 渲染未出现 `立项待确认` 且暴露 `case-notready`；修复后 Vitest `1 passed`、6 套 cockpit 合约套件全绿。
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants`, `pnpm test:page`, `pnpm verify`（将在本批全部缺陷修复完成后统一跑全量门禁与基线结算）

## Deviation Register

- none: landed as planned
