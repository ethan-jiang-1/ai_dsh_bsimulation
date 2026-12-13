---
status: 已落修
opened: 2026-12-13
severity: P0
fix: rerun-decision-ledger-preservation
family: none
---

# BUG-737: bsim rerun 归档清空 decisions/DECISIONS.md 导致 frame/all 门禁永久不可恢复且复用 DEC-001

## 症状

对已通过 `frame`、`basis`、`simulated` 门禁的案件执行 `bsim rerun <run> --reason "updated burn"`（返回退出码 0，阶段退回 `basis`）后：
1. `bsim check <run> --gate frame` 与 `bsim check <run> --gate all` **永久失败**：`FAIL frame - RUN.md decision question is missing or pending H0 confirmation - no frame_run decision at intake`；
2. 尝试通过 `bsim decide <run> --type frame_run --option confirm --owner human` 补录亦被拒绝：`bsim: frame_run is recorded at intake (current: basis)`；
3. 下一次调用 `bsim decide <run> --type basis_authorize --option approve --digest <d> --owner human` 重新输出 **`DEC-001`**，与归档目录 `history/iter-0/decisions/DECISIONS.md` 中已存在的 `DEC-001` 发生 ID 重复与复用。

违反 `openspec/specs/run/protocol/spec.md`（"issue monotonic `DEC-*` IDs that are never duplicated or reused even after deletion"；H0 `frame_run confirm` 绑定 `intake`）与 `openspec/specs/run/lifecycle/spec.md`。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/rerun.ts` 中的 `ARCHIVE_DIRS` 将 `'decisions'` 列入每轮旋转目录，调用 `rotateRunIterationDirs`（`packages/bizsim-pack/src/lib/write.ts`）时把整目录 `decisions/`（含 `DECISIONS.md` 中 H0 的 `frame_run confirm` 与全部历史决策 ID）移走至 `history/iter-<old>/decisions/` 并以空模板覆盖，同时把阶段设为 `'basis'`。结果：
1. `checkFrame`（`packages/bizsim-pack/src/lib/gates/frame.ts`）依赖的 `frame_run confirm`（以及 `decisions/DECISIONS.md` 内的历史决策）被抹除，而当前阶段已是 `basis`，后续再也无法重录 `frame_run`，导致 `--gate frame` / `--gate all` 在所有重跑案件上永久失败；
2. `nextDecisionId`（`packages/bizsim-pack/src/lib/ledger.ts`）仅扫描当前 `decisions/DECISIONS.md` 计算最大序号，忽视 `history/iter-*/decisions/DECISIONS.md`，直接从 `DEC-001` 重新分配 ID。

- 边界（boundary）：各迭代产物目录（`scenarios/`、`assessment/`、`panel/`、`pev/`、`candidates/`、`deliverables/`）在 `bsim rerun` 时仍应完整归档到 `history/iter-<old>/` 并保持原子碰撞回滚。
- 证伪观察：`rerun` 后案件在当前迭代仍可通过 `bsim check --gate frame` 并在补齐授权与产物后通过 `--gate all`，且新录入决策的 ID 严格大于历史最高 `DEC-*`。
- 已查 `openspec/rejected/run.md`：决策账本的唯一性与 H0 provenance 归属全案件生命周期，不应按迭代清空。

## 复现

1. 通过真实 CLI 构建一个已推进至 `reviewed` 的 `decision_review` 案件，运行 `bsim check <run> --gate frame` -> exit 0。
2. 运行 `bsim rerun <run> --reason "updated burn"` -> exit 0。
3. 运行 `bsim check <run> --gate frame` -> exit 1（`FAIL frame - RUN.md decision question is missing or pending H0 confirmation - no frame_run decision at intake`）；`bsim check <run> --gate all` -> exit 1。
4. 运行 `bsim decide <run> --type frame_run --option confirm --owner human` -> exit 2（`bsim: frame_run is recorded at intake (current: basis)`）。
5. 运行 `digest=$(bsim digest <run>) && bsim decide <run> --type basis_authorize --option approve --digest "$digest" --owner human` -> 输出 `DEC-001`（而 `history/iter-0/decisions/DECISIONS.md` 中已有 `DEC-001`）。

## 本该红的检查

`tests/cli/commands.spec.ts` / `tests/lib/run/run.spec.ts` 测试 `bsim rerun` 时只断言了 `state.iteration` 递增、`state.phase === 'basis'` 和目录碰撞回滚，从未在 rerun 后运行 `bsim check --gate frame`、`--gate all` 或核对跨轮次 `DEC-*` 编号单调性。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim rerun preserves H0 frame confirmation for --gate frame/--gate all and keeps DEC-* IDs monotonic across iterations`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts -t "bsim rerun preserves"` -> FAIL `0 !== 1`（`bsim rerun` 后 `bsim check --gate frame` 失败；下一次 `basis_authorize` 重新发出 DEC-001）
- 后绿: 同一命令 -> 1 passed（H0 `frame_run confirm` 行随案件前移、`--gate frame` 仍 PASS、归档账本保留为 history、新决策为 DEC-003 大于全部历史）
- 变异: `pnpm backlog:prove-red BUG-737-rerun-wipes-decisions-breaking-frame-gate-and-recycling-dec-id`（反向补丁见下：不再携带 H0 行、ID 分配器不扫 archive）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index b4bd4577..dfaf26e8 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -35,12 +35,6 @@ export const rerun = {
       const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir())
       let next
       try {
-        // H0 provenance is a whole-case fact: the per-iteration ledger is fresh,
-        // but the confirmed frame row travels with the case so `--gate frame`
-        // and `--gate all` keep meaning what they say (BUG-737).
-        for (const line of archivedDecisionLines(runDir, old, 'frame_run')) {
-          appendContained(runDir, 'decisions/DECISIONS.md', `${line}\n`)
-        }
         next = mutateState(runDir, (draft) => {
           draft.iteration = old + 1
           draft.phase = 'basis'
diff --git a/packages/bizsim-pack/src/lib/ledger.ts b/packages/bizsim-pack/src/lib/ledger.ts
index 7c280937..9c1999ba 100644
--- a/packages/bizsim-pack/src/lib/ledger.ts
+++ b/packages/bizsim-pack/src/lib/ledger.ts
@@ -140,7 +140,7 @@ function highestArchivedDecisionId(runDir: string): number {
 }
 
 function nextDecisionId(runDir: string): string {
-  let highest = highestArchivedDecisionId(runDir)
+  let highest = 0
   for (const row of decisionRows(runDir)) {
     const match = /^DEC-(\d+)$/.exec(row.id)
     if (match?.[1]) highest = Math.max(highest, Number(match[1]))
```

## 修复关联

- 代码: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/gates/frame.ts`, `packages/bizsim-pack/src/lib/write.ts`
- 测试: `tests/cli/commands.spec.ts`, `tests/lib/run/phase-graph.spec.ts`
- 契约: `openspec/specs/run/protocol/spec.md`, `openspec/specs/run/lifecycle/spec.md`
