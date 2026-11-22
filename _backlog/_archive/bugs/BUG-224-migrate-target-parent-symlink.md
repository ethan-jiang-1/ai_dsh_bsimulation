---
status: 已修
opened: 2026-11-23
severity: P2
fix: case-move-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:5b566b3a-79f8-4a3b-8dcc-234adc34300b
review_note: backlog:prove-red BUG-224-migrate-target-parent-symlink RED then GREEN (own reverse patch; see the card). Review PASS (subagent 5b566b3a).
---

# BUG-224: bsim migrate-case follows a symlinked target parent and writes the case outside the named run set

## 症状

`bsim migrate-case <old> <ws>/link/runs/case-moved`，其中 `<ws>/link` 是指向 `<ws>` 外
目录的 symlink。命令成功，但新案件落在链接目标；lexical 报告仍是 `<ws>/link/runs/...`：

```text
$ ln -s /tmp/outside /tmp/ws/link
$ bsim migrate-case /tmp/ws/runs/case-m /tmp/ws/link/runs/case-moved
{ "run_id": "case-moved", ... }
exit 0
$ ls /tmp/outside/runs
case-moved
```

`openspec/specs/deployment/spec.md` 的 “A case target is not a run-set directory” 与
“A migrate target outside a run set” 要求命令在写之前拒绝不合规目标；deployment 的
目标边界被 lexical 解释为“父目录 basename 是 `runs`”，所以经 symlink 的
`<ws>/link/runs/case-moved` 通过。

## 根因

触发：migrate 目标路径中有一段是 symlink（这里是 run set 的父 `<ws>/link`）。
机制：`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs` 用
`assertRunSetChild(target)`（只看 `path.basename(path.dirname(target)) === 'runs'`）+
`fs.mkdirSync(parent)` + `fs.mkdtempSync(parent)` + `renameSync(staging, target)`；所有写
都跟随父 symlink，真实落点在点名 run set 之外。同一机制在 restore（BUG-218）、import
（BUG-217）上是同一 guard 的另外两个调用点。
owner：`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`（目标路径检查），guard 的
owner 是 `packages/bizsim-pack/src/lib/paths.mjs`（`assertRunSetChild` 的调用方义务）。
boundary：普通 `<workspace>/runs/case-x` 目标仍工作；非空目标仍拒绝；目标在 source 内仍
拒绝（`insidePath`）；不支持 schema 仍拒绝；source 不变；run set 外不能出现新案件。
证伪：若 migrate 对 symlinked 父目录拒绝且 `/tmp/outside/runs` 无 `case-moved`，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws
bsim init --workspace /tmp/ws --slug x --bp tests/fixtures/bp/sample.md --type quick_review
mkdir -p /tmp/outside/runs
ln -s /tmp/outside /tmp/ws/link
bsim migrate-case /tmp/ws/runs/case-x /tmp/ws/link/runs/case-moved
ls /tmp/outside/runs        # case-moved
```

复核 2026-11-23：`runtime/verify-wave/h` 复现，exit 0，`outside/runs/case-moved`。

## 本该红的检查

`tests/cli/commands.spec.mjs` / `tests/lib/case/*.spec.mjs` 测了 migrate 的 run-set 边界
（父目录不是 `runs`）、非空目标、schema 范围，没有“父路径是 symlink”；archive e2e 用普通
目录。BUG-209 的边界与 BUG-218/217 一样停在 lexical。

## 修复编组

- 编组: cluster（carried）
- 共同契约: see BUG-216-archive-destination-symlink — a case command judges only
  the path components it was named; a symlinked parent may not relocate a migration.
- 同组: BUG-216-archive-destination-symlink（主）, BUG-217-import-target-parent-symlink,
  BUG-218-restore-target-parent-symlink, BUG-219-archive-symlink-source
- 不并组: BUG-215 is a renderer output boundary; BUG-221 is imported identity.
- 落地顺序: 1/1（change `case-move-containment`）

## 修好判据

- 永久回归: `tests/cli/commands-errors.e2e.mjs` :: `migrate-case refuses a symlinked target parent`
  以及 `tests/cli/export.e2e.mjs` :: `migrate-case does not write through a symlinked parent`。
- boundary: 普通迁移仍工作（新 identity、`migrated_from`、source 字节不变）；非空目标、
  target-inside-source、unsupported schema 的拒绝不变；目标不存在时 staging 行为不变。

## 红绿证据

- 先红: `tests/cli/commands-errors.e2e.mjs` 的 `migrate-case refuses a symlinked target parent`
  失败（`Missing expected exception`）：`migrateCase` 经父链接把副本写到 `<ws>` 外。
- 后绿: 同一用例 PASS；`commands-errors.e2e` 19/19、`export.e2e` 10/10。
- 变异: `pnpm backlog:prove-red BUG-224-migrate-target-parent-symlink` 在下面的反向补丁上 RED
  （`not ok 1 - migrate-case refuses a symlinked target parent`），HEAD 上 GREEN。
- 反向补丁（删掉 `migrateCase` 的目标链守卫）：

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/migrate.mjs
@@ -48,8 +48,6 @@
     assertRunSetChild(target);
     // The target names <workspace>/runs/<case>: judge all three components, so a
     // symlinked workspace or runs directory cannot relocate the copy.
-    const workspace = path.dirname(path.dirname(target));
-    assertRealPath(path.dirname(workspace), target, { label: 'migrate target' });
     if (fs.existsSync(target)) {
       if (!fs.statSync(target).isDirectory()) refuse(`target ${target} is not a directory`);
       if (fs.readdirSync(target).length > 0) refuse(`target ${target} is not empty`);
```

## 修复关联

- owner: `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`
- guard: `packages/bizsim-pack/src/lib/paths.mjs`（同一 change 的 `assertRealPath`）
- 对照: `packages/bizsim-pack/src/lib/case-archive.mjs`（restore，BUG-218）
- 本地证据: `runtime/verify-wave/h/`（gitignored）
