---
status: 已修
opened: 2026-11-22
severity: P1
fix: cli-target-integrity
review: agent
reviewed: 2026-11-22
reviewer: subagent:53571a1b-0037-48ed-9dc5-19ad2503a563
review_note: backlog:prove-red BUG-209-restore-target-outside-runset RED then GREEN; cluster carried by BUG-207-cli-target-fallback.
---

# BUG-209: restore-target-outside-runset

## 症状

`bsim restore <archived> --to <path>` 可以把案件还原到**任何路径**，包括不在任何
`<workspace>/runs/` 之下的目录（本轮已复现：`--to /tmp/elsewhere` 成功，案件落在
`/tmp/elsewhere`）。`bsim migrate-case <old> <new>` 同样接受任意目标。
落在外面的案件对 `bsim list --workspace` 和 Cockpit 的 Cases 完全不可见——案件集只有一个索引：
`<workspace>/runs/`。之后只能靠记住绝对路径用 `bsim status <path>` 访问。

## 根因

`packages/bizsim-pack/src/lib/paths.mjs` 的 `assertCaseTarget` 只拒绝 pack/profile/`$DSH_HOME`
等受保护根与文件系统根，不要求目标位于某个 run set 内；`case-archive.restoreCase` 与
`migrateCase` 都用它作为唯一的目标检查。boundary：`--to` 指向 `<runs>/case-*` 仍工作；
`restore`/`migrate-case` 的其它行为（sidecar、迁移记录、原子 rename）不变。

## 复现

1. 建案件并 `bsim archive <case> --yes`；
2. `bsim restore <archived> --to /tmp/elsewhere` → 成功；
3. `bsim list --workspace <project>` 不再列出该案件；`/tmp/elsewhere` 是一个游离 bundle。

## 本该红的检查

`tests/lib/case/case-archive.spec.mjs` 覆盖了 `--to` 的正常目标与非空目标，但没有“目标必须在
run set 内”的用例；`migrate-case` 也没有。

## 修复编组

- 编组: cluster
- 共同契约: a command acts only on the target it was given; a target it creates must be a case under a run set.
- 同组: BUG-207（primary）
- 不并组: BUG-208

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a target outside a run set`
- boundary: `<runs>/case-*` 目标不变；显式 `--to` 仍在受保护根检查之内；迁移的 copy-forward 语义不变。

## 红绿证据

- 先红: `db607c3e`（红测提交）的用例失败——`restoreCase(archived, { to: <not-under-runs> })` 不报错，案件被移到 run set 之外。
- 后绿: 修复 `0f5d8c4c` 后同一用例 PASS；CLI lane 249 测例除 doctor 卡（BUG-208 的 change，尚未落地）外全绿；
  `pnpm verify` 21 gates PASS；`pnpm test` 见 change 的收口记录。
- 变异: `pnpm backlog:prove-red BUG-209-restore-target-outside-runset` 在下面的反向补丁上 RED（`restore refuses a target outside a run set` 红（Missing expected exception）。），HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
index 40fc47a9..50ae0e57 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
@@ -47,3 +47,2 @@ export const migrateCase = {
     assertCaseTarget(target);
-    assertRunSetChild(target);
     if (fs.existsSync(target)) {
diff --git a/packages/bizsim-pack/src/lib/case-archive.mjs b/packages/bizsim-pack/src/lib/case-archive.mjs
index d33e8215..8facdd8a 100644
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -102,3 +102,2 @@ export function restoreCase(archivedDir, { to = null } = {}) {
   assertCaseTarget(target);
-  if (to) assertRunSetChild(target);
   if (fs.existsSync(target)) {
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/paths.mjs`（`assertCaseTarget`）/ `lib/case-archive.mjs`（`restoreCase`）
- 回归: `tests/lib/case/case-archive.spec.mjs`
- change: 待编组（carried，primary BUG-207）
