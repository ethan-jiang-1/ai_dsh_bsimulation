# Tasks

## 1. RED — 复现失配锚点与 `M23` 盲区

- [x] 1.1 在 `tests/checks/quality/mutants.test.ts` 新增 `every curated mutant anchor resolves uniquely in its target file` 与 `release gate rejects broken mutant anchors when checks/mutants/run.ts exists in root`（不新增顶层导入）
- [x] 1.2 在 `tests/lib/run/failure-rerun.e2e.ts` 新增无 `basis` 快照且 `history` 指向案件内 `history-real` 的符号链接拒绝用例（击杀 `M23`）并确认 `M29`/`M43`/`M57`/`M75` 先红

## 2. GREEN — 修复 5 条变异缺陷并前移静态锚点校验

- [x] 2.1 在 `checks/mutants/run.ts` 修复 `M29`/`M43`/`M57`/`M75` 唯一锚点，导出 `mutantAnchorErrors` 并在 `main()` 建 worktree 前 fail-fast
- [x] 2.2 在 `checks/gates/release.ts` 接入 `mutantAnchorErrors`（仅当 `root` 含 `checks/mutants/run.ts` 时执行，零新增门禁）

## 3. Sighting, prove-red & Closeout

- [x] 3.1 实跑定向测试、`pnpm test:mutants --only M23` 与全量 `pnpm test:mutants`（`89/89 killed`）
- [ ] 3.2 生成纯修复反向补丁并跑 `pnpm backlog:prove-red BUG-1214`，完成 `CI= pnpm verify:closeout`、独立审查与原子归档

## Delivery Record

- 外部行为: 产品运行态行为不变；仓库 `pnpm verify`（`release` 门禁）与 `pnpm test:mutants` 现在实时拦截失配/歧义的 curated mutant 锚点，`M23/M29/M43/M57/M75` 全数恢复击杀
- 影响面: `_backlog/bugs/BUG-1214-full-mutant-suite-drift-m23-and-invalid-sites.md`, `checks/gates/release.ts`, `checks/mutants/run.ts`, `tests/checks/quality/mutants.test.ts`, `tests/lib/run/failure-rerun.e2e.ts`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: runner-gate-selection-gap
- 选层理由: 变异锚点唯一性与 `history/` 无快照符号链接拒绝均为确定性契约，在 `mutants.test.ts`、`failure-rerun.e2e.ts` 与全量 `pnpm test:mutants` 层 100% 可证
- 台阶: 5
- 实际跑了什么: 定向 4 套测试（`mutants.test.ts`, `failure-rerun.e2e.ts`, `artifact-manifest.test.ts`, `install-literals.test.ts` 4/4, 52/52）PASS；`failure-rerun.e2e.ts`（12/12）PASS；`pnpm test:mutants --only M23`（1/1 KILLED）；全量 `pnpm test:mutants`（`89/89 killed`, 0 SURVIVED, 0 INVALID）；`pnpm backlog:prove-red BUG-1214-full-mutant-suite-drift-m23-and-invalid-sites`（RED `× every curated mutant anchor resolves uniquely in its target file` → GREEN）；`CI= pnpm verify:closeout`（full profile：`verify --strict-warnings` 32/32 + `pnpm test` 396/396, 3757/3757 PASS）
- 证据坐标: `checks/mutants/run.ts`, `checks/gates/release.ts`, `tests/checks/quality/mutants.test.ts`, `tests/lib/run/failure-rerun.e2e.ts`
- 先红检查: `tests/checks/quality/mutants.test.ts` 修复前 2/2 失败 RED（`M29: found 2`, `M43: found 0`, `M57: found 0`, `M75: found 0`；`release gate` 断言 `false !== true`）；`backlog:prove-red` 反向补丁复现 RED → GREEN
- 未执行的检查: 本次不重录 `checks/mutants/baseline.json`（保留至发版 `--strict-release`）
- 删除项: 删除 `checks/mutants/run.ts` 中 `M43` 指向旧文件 `charts.tsx` 的失效锚点及 `M29`/`M57`/`M75` 过时字面片段
- 归属文件: `_backlog/bugs/BUG-1214-full-mutant-suite-drift-m23-and-invalid-sites.md`, `checks/gates/release.ts`, `checks/mutants/run.ts`, `tests/checks/quality/mutants.test.ts`, `tests/lib/run/failure-rerun.e2e.ts`

## Deviation Register

- none: 按 `BUG-1214` 范围执行
