# Design

## Context

- 涉及平面：deterministic（仓库质量门禁 `checks/mutants/run.ts` / `checks/gates/release.ts` 与回归测试 `tests/checks/quality/mutants.test.ts` / `tests/lib/run/failure-rerun.e2e.ts`）。
- 缺陷类与轮次：`runner-gate-selection-gap` 第 5 轮（`BUG-1214`），必须升格至类级资产（`fault-matrix` → `tests/checks/quality/mutants.test.ts`）。
- Checked rejected: `R-050`, `R-052`, `R-053`, `R-061`
- Supersedes: none

## Goals / Non-Goals

- Goals:
  - 修复 `M29`、`M43`、`M57`、`M75` 四处失配锚点，并在 `tests/lib/run/failure-rerun.e2e.ts` 补齐无 `basis` 快照文件的 `history/` 符号链接拒绝用例击杀 `M23`。
  - 导出 `mutantAnchorErrors(mutants, root)` 并同时接入 `checks/mutants/run.ts` 与 `checks/gates/release.ts`，在不新增第 33 道门禁的前提下前移捕获每次锚点漂移。
  - 在 `tests/checks/quality/mutants.test.ts` 以不新增顶层导入的方式锁死全量锚点唯一性与 `checkRelease` 故障注入，确保 `pnpm backlog:prove-red BUG-1214` 可干净回退修复补丁并打红测试。
- Non-Goals:
  - 不改 `vendor/dsh/` 与产品源码；不删除或弱化任何 curated mutant；不在本次重录 `checks/mutants/baseline.json`。

## Decisions

1. **复用 `applyMutantSource` 作为唯一锚点判定函数**：`mutantAnchorErrors` 不重复手写字符串计数逻辑，直接调用既有 `applyMutantSource` 检查 `from`（及可选 `alsoFrom`）唯一命中。
2. **仅在存在 `checks/mutants/run.ts` 的根目录触发 `checkRelease` 锚点校验**：真实仓库（`verify:fast` / `verify` / `pre-push` / `CI`）必然存在该文件，每次 `<10ms` 执行全量锚点检查；`tests/checks/release/*.test.ts` 与 `mutants.test.ts` 构建的合成夹具根目录不含 `checks/mutants/run.ts`，不会产生误报。
3. **测试文件不新增 `mutantAnchorErrors` 顶层导入**：`tests/checks/quality/mutants.test.ts` 仅复用既有 `MUTANTS`、`applyMutantSource`、`checkRelease`，确保 `backlog:prove-red` 反向回退 `checks/mutants/run.ts` 和 `checks/gates/release.ts` 时触发真断言 RED 而非 ESM `SyntaxError`。
4. **`M23` 保留主校验并补无快照夹具**：不改 `packages/bizsim-pack/src/lib/write.ts`，仅在 `tests/lib/run/failure-rerun.e2e.ts` 移除 `basis/basis.json` 与 `basis/sources.json` 后验证 `bsim rerun` 拒绝符号链接 `history/`。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `mutantAnchorErrors` (`checks/mutants/run.ts` + `checks/gates/release.ts`) | 真实仓库存在 `checks/mutants/run.ts` 时全量校验 `MUTANTS` | 目标文件缺失/不可读、`found 0` 或 `found 2` 时立即返回带 `mutant.id` 的错误 | 合成夹具根不含 `checks/mutants/run.ts` 时跳过，零误报 | 未来新增或重构任何 `MUTANTS` 条目自动纳入校验 | 纯静态无状态 | 修齐唯一锚点后转绿 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `mutantAnchorErrors` | `fs.readFileSync(path.join(root, mutant.file), 'utf8')` 仅读仓库清单内目标文件；异常转为带 `mutant.id` 错误 | `try/catch` 将 `ENOENT`/`EACCES`/`EISDIR` 转为 `${mutant.id}: unreadable target file ${mutant.file}`，fail loud |

## Alternatives

- **新增第 33 道 `mutant-anchors` 门禁**：否决，违背零膨胀收尾预算与现有 `release` 门禁（已导入 `MUTANTS` 和 `baselineProblems`）单一归属原则。
- **删减 `M29/M43/M57/M75` 或放宽 `M23`**：否决，违背 `R-053`。
- Promote to openspec/rejected/: `no (already covered by R-052, R-053, R-061)`

## Risks / Trade-offs

- `checks/mutants/run.ts` 与 `checks/gates/release.ts` 仅增加同步读盘 89 个源文件（本地约 `<10ms`），零外部进程开销。
- 本次不更新 `checks/mutants/baseline.json`（保留至发版 `--strict-release`）。

## Migration Plan

无运行态schema迁移。
