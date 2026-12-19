# Proposal: 2026-12-20-cockpit-route-input-boundary

## Why

Round 1 动态审计发现 2 个同一「P0 Host route 输入边界」契约的缺陷：`/bizsim/projection`、`/bizsim/final`、`POST /bizsim/case/accept-pack` 把 NUL 字节路径直接送进 Node fs/path 抛 `ERR_INVALID_ARG_VALUE`，`/bizsim/cases` 还把原始 Node 错误和绝对路径直出；同时 `createCase` 在完整 question 预校验前就写 `runs/.gitignore`，`isDshDefaultWorkspace` 漏掉默认工作区子目录，`/bizsim/cases` 一个 EACCES workspace 拖垮整批，projection 的 `errors` 数组泄漏绝对 runDir，相对 `?run=runs` 被误认成 workspace。共同规则是：**Cockpit read/write routes 必须先校验不安全的路径与输入，在任何 fs/写入副作用之前给出 coded、portable 的拒绝，并让批量读取按 workspace 降级。**

## 可观察断言

- 入口: Cockpit HTTP routes (`/bizsim/projection`、`/bizsim/final`、`/bizsim/cases`、`/bizsim/case/accept-pack`)、`createCase`、`isDshDefaultWorkspace`、`buildProjection()`.
- 看到: NUL 输入全部结构化 400 且含 code、不出现 `Received ... null bytes`；一个 EACCES workspace 的 cases batch 仍 200 并带 `runs directory is unreadable` 行；createCase 拒绝时不留下 runs/.gitignore；默认 workspace 的子目录为 true；projection 错误只含相对 artifact 名；相对 run 值是 `not-a-run`。
- 反例: 去掉 NUL 守卫、per-workspace catch、relative label、pre-validation 调用或 default-workspace 祖先扫描，命名回归先红。

## What Changes

- 在 projection/final/accept-pack/cases 入口对 NUL path 做早期拒绝（`invalid-run` / `invalid-path`，no raw Node text）；`runSetRefusal` 只对绝对路径生效，relative `run` 走 `not-a-run`。
- `readCases` 对每个 workspace 单独捕获 EACCES/EPERM/EIO 产生 `runs directory is unreadable` 行；`buildProjection.selectLatestPevLane` 的 error 用 `pev/a/<iter>/VALIDATE.md` 相对 label。
- `createCase` 调用共享 `validateRunMdQuestion`（`init.ts` 导出）在 `ensureRunsDir` 之前完整校验问题，避免 `.gitignore` 残留；`isDshDefaultWorkspace` 沿祖先路径识别 `deepseek-harness/default-workspace` 子目录。
- 明确不做：projection 状态字段/派生语义（见 `2026-12-20-cockpit-projection-truth`）、takeover rollback（见 `2026-12-20-session-takeover-atomicity`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/new-case.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/default-workspace.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/init.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- Compatibility: 仅把未捕获异常/原始 errno 换为 coded 4xx 或降级行；合法路径/workspace/Case 创建保持。
- Acceptance: 命名 route/input 回归；既有 cockpit 路由、cases 与 `tests/lib/cockpit` 套件。

## Decomposition

- source_issue: `BUG-830-cockpit-route-nul-byte-crash`
- change_count: 1
- this_change: none
- carried_issues: `BUG-836-create-case-side-effect-and-cases-batch-abort`
- why_this_many: One route-input boundary rule: unsafe path input is refused before fs/side effects with a portable coded response, and one bad workspace degrades only its row.
- not_split_because: both are the same host-route entry validation/output boundary, sharing the route harness and source root.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.ts`
- seam: gate
- bounded question: Does every Cockpit route validate unsafe path input and return a coded, contained refusal before any fs access or partial write?
- adjacent contracts: `cockpit/projection`, `run/lifecycle`
- evidence seam: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- not in scope: projection truth derivation, session takeover transaction
- triggered policies: `openspec/rejected/cockpit.md`, `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.ts`
- discovery entry: `openspec/specs/cockpit/projection/spec.md`
- earliest capture layer: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
