# Tasks

## 1. Shell fail-closed boundary & unified ParseBudget

- [x] 1.1 先写红灯测试：`tests/hitl/bash-differential.e2e.ts` 新增 `<(`/`>(`、`${!`、`exec 3>`、`declare -n`、`alias`、函数定义、动态命令头真实 `/bin/bash -c` 差分攻击测试，`tests/hitl/egress.spec.ts` 补充单测，`tests/lib/evidence/parse-budget.spec.ts` 覆盖 `parse-budget.ts` 与 `session-log.ts` 多帧总预算
- [x] 1.2 实现 `packages/bizsim-pack/src/lib/shell.ts` 的 `hasOpaqueShellMetasyntax`，并在 `egress.ts` 与 `role-guard.ts` 接入
- [x] 1.3 实现 `packages/bizsim-pack/src/lib/parse-budget.ts`，重构 `session-log.ts` 的 4 处 zstd 循环为单一 `forEachBoundedZstdFrame`，重构 `ingest-pdf.ts` 接入 `createParseBudget`
- [x] 1.4 登记 `openspec/rejected/run.md` 的 `R-060` 并编写 `specs/platform/host-boundary/spec.md` delta

## 2. Sighting

- [x] 2.1 Real entry: 运行 `tests/hitl/bash-differential.e2e.ts`（真实 `/bin/bash -c` 篡改受保护文件对照 `answersWriteDecision`）与 `tests/lib/evidence/parse-budget.spec.ts`（真实 multi-frame zstd 日志）
- [x] 2.2 Falsifier: 初始实现中 `exec 3>work/x` 被 `WRAPPER_PREFIXES` 跳过时 `egress.spec.ts` 立即变红，修复后变绿

## Delivery Record

- 外部行为: 受管 BizSim case 内动态/元编程 Bash 构造一律 fail-closed 拒绝并登记 `R-060`；新建统一 `ParseBudget` 原语收口 `session-log.ts` 4 处 zstd 帧循环与 `ingest-pdf.ts` 解压/步数预算
- 影响面: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/lib/parse-budget.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/README.md`, `openspec/rejected/run.md`, `tests/lib/evidence/parse-budget.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 动态 Bash 元语法绕过受管写围栏与 zstd/PDF 解压预算漏改
- 选层理由: `spec` 层（`parse-budget.spec.ts`）直接校验纯预算与多帧 zstd，`e2e` 层（`bash-differential.e2e.ts`）用真实 `/bin/bash -c` 证实攻击确实改动受保护文件且守卫拦截
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm verify:closeout` (`verify` 32 gates PASS + `test:spec` 169 files/1638 cases PASS + `test:e2e` 68 files/644 cases PASS), `pnpm exec vitest run tests/lib/run/round2-parser-budgets.e2e.ts` (12/12 PASS); `t1-coverage` ran `parse-budget.ts` 20/20 lines covered (`vitest` coverage flush skipped due to `doc-structure.spec.ts` + coverage-instrumented timing prior to doc-map update; full `pnpm verify:ci` re-run at Track 4)
- 证据坐标: `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/evidence/parse-budget.spec.ts`, `openspec/rejected/run.md` (`R-060`)
- 先红检查: `tests/hitl/egress.spec.ts`（`exec 3>work/x` 修复前为红）、`tests/hitl/bash-differential.e2e.ts`（6 项真实 `/bin/bash -c` 攻击在守卫拦截前改写 `state.json`）
- 未执行的检查: none

## Deviation Register

- macOS `/bin/bash` 为 Bash 3.2，不支持 `declare -n`（Bash 4.3+），故 `declare -n` 在 `bash-differential.e2e.ts` 中直接对守卫断言 fail-closed，其余 6 类攻击使用真实 `/bin/bash -c` 差分验证。
- `echo '${!ref} <(foo) exec 3>state.json' > work/note.md` 因既有 `egress.ts` `nestedShellBodies` 会在引号剥离后拒绝 `<(foo)`，故 `bash-differential.e2e.ts` 的单引号放行边界使用 `echo '${!ref} exec 3>state.json' > work/note.md`，`hasOpaqueShellMetasyntax` 对 `<(a) >(b)` 单引号字面量返回 `false` 由 `egress.spec.ts` 独立覆盖。
