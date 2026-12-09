# Proposal: stage-spine-copy

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

进度条按产物文件（基准·情景·评估·评审·验证）、过程页按八阶段状态机、Lead 自编「第 n/6 步」——同一件事三套说法；进度条只在有待决时显示警示标签，无待决时不回答「现在要不要我」；词典把 Basis 写成「基准」，术语表是「推演依据」。来源卡：`_backlog/issues/2026-12-09-kickoff-briefing-and-stage-spine.md`（本变更为 2/2，前置是 `kickoff-briefing-script`，已落地）。

## 可观察断言

- 入口: 用户在 BizSim 会话里跑一个案件，看输入框上方的进度条与首屏
- 看到: 进度条是五段（确认问题·整理依据·推演测算·专家会审·定案交付），有待决时标签写「等你：<人话决策名>」，无待决时写「推演中 · 暂不需要你」；Basis 一律是「推演依据」；首屏副标题下有一行路线预告
- 反例: 改动 `stage-spine.ts` 里 `reviewed` 的映射或把词典 `step.basis` 改回「基准」；`tests/contracts/stage-spine.spec.ts` 必须红

## What Changes

- 新增纯函数 `client/contract/stage-spine.ts`（五段由 `run.phase`/`run.type`/`process.steps`/`ask.hitl` 推出，未知阶段回退原证据步骤），进度条与未就绪简报改用它。
- 进度条标签：待决 → `等你：<hitl 标签>`；无待决 → `推演中 · 暂不需要你`。
- 词典：五段名、两条标签、首屏路线预告；`phase.basis`/`step.basis`/`hitl.basis_authorize` 的「基准」改「推演依据/依据授权」，中英成对。
- 明确不做：不新增 slot、路由、React 组件、状态文件；不改右栏过程页的八阶段审计视图（只随词典换词）；不改决策台里「基准情景/较基准」（那是另一含义）；不改 `terms` 门禁与 `checks/gates/`；不改阶段机、门禁、HITL 次数。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: ADDED「进度条用同一套五段说法并始终回答是否需要人」，含五段推导、待决/无待决标签、一词一义与首屏路线预告。

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/contract/helpers.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-{zh,en}.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-{zh,en}-intake.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/client/README.md`
- Compatibility: 向后兼容；未知/旧阶段回退到原先的证据步骤；词典键只增不删，`step.*`/`phase.*` 原键保留（仅 zh 的 Basis 三条改词）。
- Acceptance: `tests/contracts/stage-spine.spec.ts`（4）、`cockpit-client-surfaces.spec.ts`（新增 dock 渲染）、`cockpit-client.spec.ts`（词典键完整、无 CJK 字面量）、`client-modules.spec.ts`（构建新鲜）；`pnpm typecheck`、`pnpm verify`、`pnpm test`。真实页面/真浏览器观察：未采集。

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `2026-12-09-kickoff-briefing-and-stage-spine`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: 进度条与词典属 `cockpit/ui`，与 `agent/orchestration` 的话术载体是两条独立能力契约，可独立落地与验证。
- not_split_because: 五段推导、待决标签、词条修正与首屏预告共用同一套五段名，拆开会让进度条与文案互相矛盾。
- landing_order: 1. kickoff-briefing-script（已落地）→ 2. stage-spine-copy

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/stage-spine.ts`
- seam: ui
- bounded question: 不加面的前提下，进度条怎样与 Lead 说同一套五段、并始终回答「现在要不要我」？
- adjacent contracts: `agent/orchestration`（五段名来源，change A）、`cockpit/projection`（只读已有字段，不改）、`cockpit/ui` 的 Ambient 与双语完整性要求
- evidence seam: keyless 纯函数全表 + 组件渲染测试；真实浏览器未观察
- not in scope: 过程页八阶段视图、决策台、Cases、门禁与状态机；Lead 话术（change A）
- triggered policies: none: read-only and adds no surface; R-037/R-038/R-039/R-042 are checked in design.md

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface

## Routing

- class: contract
- single home: `cockpit/ui`
- discovery entry: 输入框上方进度条（`CaseProgressDock`）与右栏未就绪简报
- earliest capture layer: `tests/contracts/stage-spine.spec.ts`（纯函数层）
