# Tasks: closeout-proof-ratchet

## 1. Governance & Proof-Seam Guardrails

- [x] 1.1 先写失败测试（`tests/checks/openspec-flow.test.mjs`、`tests/checks/archive-change.test.mjs`、`tests/contracts/spec-trace.spec.mjs`）：覆盖（a）触碰 `packages/bizsim-pack/src/` 的 `skip_specs: true` 必红，（b）已应用 change 的 `Delivery Record.影响面` 虚报未改文件或漏报核心改动文件必红，（c）含 `AC1..ACn` 的卡 `--close` 未逐条给出证据坐标或 `gate` 类新卡用裸 `agent` 自审必红，（d）`run-gates` 证明行或 mutant `suite` 指向 `tests/lib/core/*` 必红
- [x] 1.2 实现 `checks/gates/openspec.mjs`、`checks/backlog/card.mjs`、`checks/backlog/move.mjs`、`checks/openspec/archive-change.mjs` 四项机械守卫及 git 变更集解析器
- [x] 1.3 在 `tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/cli/workspace-resolve.spec.mjs` 补齐公开入口级断言，将 `docs/spec-trace.md`（`The artifact grammar is one contract`）与 `checks/mutants/run.mjs`（M1–M7、M9）全部对齐到非 `tests/lib/core/*` 套件
- [x] 1.4 更新 `CHARTER.md`（单一产物通道条款 + §4 公开入口证明对齐）、`_backlog/AGENTS.md`、`openspec/AGENTS.md` 与 `docs/decisions.md`

## 2. Sighting

- [x] 2.1 Real entry: 运行 `pnpm openspec:check`、`pnpm verify:fast`、`pnpm test:checks`、`pnpm test:spec` 与 `pnpm test:mutants`，确认新守卫对当前树全绿且 10/10 变异在公开入口套件全杀；由独立验证子代理完成对抗审查
- [x] 2.2 Falsifier: 临时将 `docs/spec-trace.md` 的 `The artifact grammar is one contract` 改指 `tests/lib/core/document.spec.mjs`，运行 `pnpm openspec:check` 观察必红报错后恢复

## Delivery Record

- 外部行为: `pnpm openspec:check` 与 `pnpm openspec:archive` 机械拦截越权 `skip_specs`、`Delivery Record.影响面` 账实失配、结卡未逐条核销 `AC1..ACn` / 同会话自审、以及 `run-gates` / mutant 指向 `tests/lib/core/*` 内部单测；`CHARTER.md` 确立单一产物通道与入口对齐证明。
- 影响面: `CHARTER.md`, `_backlog/AGENTS.md`, `openspec/AGENTS.md`, `docs/decisions.md`, `docs/spec-trace.md`, `checks/gates/openspec.mjs`, `checks/backlog/card.mjs`, `checks/backlog/move.mjs`, `checks/openspec/archive-change.mjs`, `checks/mutants/run.mjs`, `tests/checks/openspec-flow.test.mjs`, `tests/checks/archive-change.test.mjs`, `tests/contracts/spec-trace.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/cli/workspace-resolve.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:checks`、`pnpm test:spec`、`pnpm openspec:check`、`pnpm verify:fast`、`pnpm test:mutants`（10/10 killed）及独立子代理对抗复核（修复 C1/C2/M1/M2/M3/m1/m2 绕过路径）
- 证据坐标: `tests/checks/openspec-flow.test.mjs`、`tests/checks/archive-change.test.mjs`、`tests/contracts/spec-trace.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/cli/workspace-resolve.spec.mjs`
- 先红检查: 实现守卫前执行 `node --test tests/checks/openspec-flow.test.mjs tests/checks/archive-change.test.mjs tests/contracts/spec-trace.spec.mjs` 观察 3 项新增断言必红；实现后临时将 `docs/spec-trace.md` `The artifact grammar is one contract` 改指 `tests/lib/core/document.spec.mjs`，`seamProofErrors` 立即报红拦截并恢复。
- 未执行的检查: `pack-artifact` 与 `pack-install`（本 change 未触碰 `packages/bizsim-pack/`，将在 3/3 结卡前跑完整 `pnpm verify`）

## Deviation Register

- none: 严格按源卡 1/3 范围执行，无偏离
