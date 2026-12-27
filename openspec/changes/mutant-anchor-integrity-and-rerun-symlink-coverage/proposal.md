# Proposal: mutant-anchor-integrity-and-rerun-symlink-coverage

## Why

全仓变异测试（`pnpm test:mutants` / `pnpm release:smoke`）在 `fe0e579d` 退出码为 `1`（`84/89 killed`）：`BUG-1214` 查出 1 条真存活变异（`M23`）和 4 条锚点失配（`INVALID M29/M43/M57/M75`）。`suiteConfigErrors(MUTANTS)` 只验 `suite` 文件存在，不验 `file` 与 `from` 锚点是否唯一命中，日常门禁（`verify:fast` / `verify` / `pre-push`）因此无法在重构合入前拦住失配锚点。

## 可观察断言

- 入口: `pnpm test:mutants`、`pnpm verify`（`release` 门禁）、`tests/checks/quality/mutants.test.ts`、`tests/lib/run/failure-rerun.e2e.ts`
- 看到: `M29`/`M43`/`M57`/`M75` 唯一锚点恢复，`tests/lib/run/failure-rerun.e2e.ts` 覆盖无 `basis` 快照文件的 `history/` 符号链接拒绝路径；`pnpm test:mutants` 返回 **`89/89 killed`**（`0 SURVIVED`, `0 INVALID`）；`mutantAnchorErrors` 接入 `checks/gates/release.ts` 与 `checks/mutants/run.ts`，在每次 `pnpm verify` / `verify:fast` / `test:mutants` 前毫秒级拦住缺失或歧义锚点。
- 反例: 若任意 curated mutant 的目标文件缺失/不可读或 `from`（或 `alsoFrom`）匹配次数不为 1，则 `tests/checks/quality/mutants.test.ts`、`checkRelease` 与 `checks/mutants/run.ts` 必须立即变红；若移除 `rotateRunIterationDirs` 的 `history` 符号链接主校验，无 `basis` 快照夹具用例必须变红。

## What Changes

- 修复 `checks/mutants/run.ts` 中 4 处失效锚点：`M29`（扩大 `finalFile(run)` 前缀唯一命中 `finalRoute` catch）、`M43`（迁移目标文件至 `packages/bizsim-pack/src/client/contract/trust-proof.ts`）、`M57`（补 `setActiveScenarioId(null)`）、`M75`（补后续 `const active = clearIfStateChanged(...)` 上下文）。
- 在 `checks/mutants/run.ts` 导出 `mutantAnchorErrors(mutants, root)` 并在 `main()` 建 worktree 前 fail-fast 校验；将其接入 `checks/gates/release.ts`（当 `root` 含 `checks/mutants/run.ts` 时校验，合成夹具无该文件则跳过，零新增 `GATE_LIST` 门禁）。
- 在 `tests/lib/run/failure-rerun.e2e.ts` 新增无 `basis/basis.json`、`basis/sources.json` 且 `history` 指向案件内 `history-real` 的符号链接拒绝回归（穿透 `snapshotFiles` 与 `archivedDecisionLines` 双重遮蔽，直接击杀 `M23`）。
- 在 `tests/checks/quality/mutants.test.ts` 新增 `fault-matrix` 锚点唯一性与 `release` 门禁故障注入测试。
- 明确不做：不改 `vendor/dsh/`；不放宽/删除任何 curated mutant 或 `checks/mutants/baseline.json`；不在本次重录 `baseline.json`（保留至发版 `--strict-release`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none (`skip_specs: true` + `x-conforms-to`)

## Impact

- Owner files: `checks/mutants/run.ts`, `checks/gates/release.ts`, `tests/checks/quality/mutants.test.ts`, `tests/lib/run/failure-rerun.e2e.ts`
- Compatibility: 仅修复变异定义锚点、补齐回归测试与静态锚点校验；不改变产品运行态契约与 `GATE_LIST`（维持 32）。
- Acceptance: `pnpm test:mutants` 全量 `89/89 killed`、`pnpm backlog:prove-red BUG-1214` RED→GREEN、`CI= pnpm verify:closeout` 全绿、独立审查 `VERDICT: APPROVED`。

## Decomposition

- source_issue: `BUG-1214-full-mutant-suite-drift-m23-and-invalid-sites`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 单一 `runner-gate-selection-gap` 缺陷类修复（`skip_specs: true` + `x-conforms-to`，`seam: gate`），同时修齐 5 条变异缺陷并升格静态锚点门禁。
- not_split_because: 4 条失效锚点、1 条存活变异测试与 `mutantAnchorErrors` 守卫必须同次落地，拆分会让 `mutants.test.ts` 或 `pnpm test:mutants` 处于红灯中间态。
- landing_order: mutant-anchor-integrity-and-rerun-symlink-coverage

## Change Focus

- primary owner: `checks/mutants/run.ts`
- seam: gate
- bounded question: 如何一次修清 `BUG-1214` 的 5 条变异失败，并把“变异锚点唯一可解”从发版时延后检查前移到每次 `verify`？
- adjacent contracts: `platform/host-runtime::The host half enforces a non-mutating observe-and-guard retry circuit breaker`, `platform/deployment::Run-set bootstrap files are created without following symlinks`
- evidence seam: `tests/checks/quality/mutants.test.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `pnpm test:mutants`, `pnpm backlog:prove-red BUG-1214`
- not in scope: `vendor/dsh/`、`checks/mutants/baseline.json` 重录、产品代码逻辑变更
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/checks/quality/mutants.test.ts`
- discovery entry: `checks/mutants/run.ts`
- earliest capture layer: `checks/gates/release.ts` + `tests/checks/quality/mutants.test.ts`
