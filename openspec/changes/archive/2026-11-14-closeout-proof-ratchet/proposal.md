# Proposal: closeout-proof-ratchet

## Why

前序 `2026-11-14-artifact-grammar` 在 16 个 `verify:fast` 门禁全绿下结卡归档，却出现了四处系统性治理失真：（1）修改 `packages/bizsim-pack/src/` 运行期代码的 change 标记 `skip_specs: true` 跳过能力规范与场景校验；（2）`Owner files` / `Delivery Record.影响面` 声称修改的文件与实际 `git diff` 失配（如 `gates/panel.mjs` 实际 0 行改动却勾完 `[x]`）；（3）Issue `--close` 时未对 `## 验收标准` 中的 `AC1..ACn` 逐条销账，且 `gate|protocol|state` 底座卡由同一作者会话 `--reviewer agent` 自审放行；（4）公开网关契约（`run-gates`）在 `docs/spec-trace.md` 与 `checks/mutants/run.mjs` 中越级指向 `tests/lib/core/*` 内部单测自证。必须先把宪章与流程门禁笼子扎紧，才能作为检验后续 `2/3`、`3/3` 交付的硬约束。

## 可观察断言

- 入口: `pnpm openspec:check`、`pnpm openspec:archive` 与 `pnpm verify:fast`
- 看到: 任何触碰 `packages/bizsim-pack/src/` 的 `skip_specs: true` change、`Delivery Record.影响面` 与 git 变更集失配的已应用 change、未逐条映射 `AC1..ACn` 证据坐标或同会话自审的结卡、以及指向 `tests/lib/core/*` 的 `run-gates` 证明行或 mutant 套件均被机械拦截并给出定位错误；当前仓库修正证明指针后全绿。
- 反例: 在 `docs/spec-trace.md` 将一条 `run-gates` 行改回 `tests/lib/core/document.spec.mjs`，或在 `skip_specs: true` change 的 `Owner files` 填入 `packages/bizsim-pack/src/lib/md.mjs`；`pnpm openspec:check` 必红。

## What Changes

- 在 `CHARTER.md` 写入“单一产物通道（One Artifact Channel）”条款，并收紧 §4“公开入口对齐证明”（禁止 `run-gates` 与整机变异套件拿 `tests/lib/core/*` 内部单测冒充公开入口证明）。
- 在 `checks/gates/openspec.mjs`、`checks/backlog/card.mjs` 与 `checks/openspec/archive-change.mjs` 增加四道机械守卫：（a）`skip_specs: true` 严禁触碰或声明 `packages/bizsim-pack/src/` 运行期代码；（b）已应用 change（全部 `[x]`）与归档前的 `Delivery Record.影响面` 必须与实际变更文件双向对账（不得虚报未改文件、不得漏报核心改动文件）；（c）含 `AC1..ACn` 的新卡结卡时必须逐条给出 `ACk` 证据坐标，且触及 `gate|protocol|state` 或 `CHARTER.md` / `checks/gates/` 的新卡用 `review: agent` 时须提供 `subagent:<id>` 独立复核记录；（d）机械拒绝 `docs/spec-trace.md` 的 `run-gates` 行或 `checks/mutants/run.mjs` 的 `suite` 指向 `tests/lib/core/*`。
- 修正当前树 `docs/spec-trace.md` 与 `checks/mutants/run.mjs` 中指向 `tests/lib/core/*` 的越级证明，在 `tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/cli/workspace-resolve.spec.mjs` 补齐真实公开入口断言；同步更新 `_backlog/AGENTS.md`、`openspec/AGENTS.md` 与 `docs/decisions.md`。
- 明确不做：不在本 change 内修改 `packages/bizsim-pack/src/` 运行期代码（运行期通道 Fail-closed 与野生解析清零属 `2/3 artifact-channel-strict`，24+ 语料与 ≥12 变异扩充属 `3/3 gate-grammar-corpus`）。

## Capabilities

### New Capabilities

- none: repository governance, closeout reconciliation, and proof-seam gates only

### Modified Capabilities

- none: no runtime capability delta in `openspec/specs/`

## Impact

- Owner files: `CHARTER.md`, `_backlog/AGENTS.md`, `openspec/AGENTS.md`, `docs/decisions.md`, `docs/spec-trace.md`, `checks/gates/openspec.mjs`, `checks/backlog/card.mjs`, `checks/openspec/archive-change.mjs`, `checks/mutants/run.mjs`, `tests/checks/openspec-flow.test.mjs`, `tests/checks/archive-change.test.mjs`, `tests/contracts/spec-trace.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/cli/workspace-resolve.spec.mjs`
- Compatibility: 已归档 change 与历史归档卡不追溯重判；新门禁约束所有活跃 change、活跃卡结卡、以及全仓当前 `docs/spec-trace.md` 与 `checks/mutants/run.mjs`。
- Acceptance: `pnpm test:checks`、`pnpm test:spec`、`pnpm test:mutants`、`pnpm openspec:check`、`pnpm verify:fast` 全绿，且独立验证子代理复核 AC1、AC2。

## Decomposition

- source_issue: `2026-11-14-governance-and-grammar-ratchet`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 治理棘轮（1/3）、运行期单一产物通道（2/3）、真入口语料与变异基线（3/3）分属三个独立 owner 与能力边界，且 1/3 必须先落地以真实约束和检验 2/3、3/3 的交付与归档。
- not_split_because: 宪章条款、`openspec` 对账门禁与证明层级对齐同属仓库治理底座，合在一个先导 change 内才能一次构成完整制度闭环。
- landing_order: `closeout-proof-ratchet` → `artifact-channel-strict` → `gate-grammar-corpus`

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: 仓库门禁能否机械阻断越权 `skip_specs`、`影响面` 账实失真、未逐条销账/自审的结卡，以及内部单测冒充公开入口证明？
- adjacent contracts: `CHARTER.md`, `checks/openspec/archive-change.mjs`, `checks/backlog/card.mjs`, `docs/spec-trace.md`, `checks/mutants/run.mjs`
- evidence seam: `tests/checks/openspec-flow.test.mjs`, `tests/checks/archive-change.test.mjs`, `tests/contracts/spec-trace.spec.mjs`
- not in scope: `packages/bizsim-pack/src/` runtime parser/writer implementation and grammar fixture corpus expansion
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface (tightens repository dev/closeout gates without weakening any runtime or human-decision boundary)

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: `CHARTER.md` + `openspec/AGENTS.md`
- earliest capture layer: `pnpm openspec:check` (`checks/gates/openspec.mjs`)
