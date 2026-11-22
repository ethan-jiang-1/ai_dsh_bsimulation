---
status: 已修
opened: 2026-11-23
severity: P2
fix: case-move-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:5b566b3a-79f8-4a3b-8dcc-234adc34300b
review_note: backlog:prove-red BUG-225-restore-symlink-source RED then GREEN (own reverse patch; see the card). Review PASS (subagent 5b566b3a).
---

# BUG-225: bsim restore moves a symlinked archived case into the run set and writes the audit through it

## 症状

`.archive/<name>` 是指向真实案件的 symlink 时，`bsim restore` 成功，但把 **链接本身**
移回 run set，并把 restore 审计行写进链接目标（原案件）：

```text
$ ln -s /tmp/ws/runs/.archive/real /tmp/ws/runs/.archive/case-x__...
$ bsim restore /tmp/ws/runs/.archive/case-x__...
restored case-c2-e2e -> /tmp/ws/runs/case-x
exit 0
$ ls -ld /tmp/ws/runs/case-x
lrwxr-xr-x  case-x -> /tmp/ws/runs/.archive/real
$ tail -1 /tmp/ws/runs/.archive/real/logs/checks.md
| ... | restore | PASS | to=case-x |
```

恢复出来的“案件”不是自包含的：`bsim list`/`status` 会经链接读原案件，后续
archive/purge 把链接当案件处理；审计证据落在原件里而不是恢复后的目录。这与
BUG-219（archive 的 source）是同一规则在 restore 源侧的另一半。

`openspec/specs/run-protocol/spec.md` 的 “Archive, restore, and purge are explicit
lifecycle commands” 要求 archive 是 “a reversible move under the case's run set”，且
移动与审计行是同一个动作。

## 根因

触发：`bsim restore <archived>` 的 `<archived>` 是一个 symlink。
机制：`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `restoreCase` 用
`fs.statSync(source).isDirectory()`（跟随链接）确认存在，`readState(source)` 跟随读，
`fs.renameSync(source, target)` 只移动链接，`appendCheckLog(target, …)` 再经链接写回
原案件；`assertRealPath` 只加在目标侧（本 change 的 BUG-218），源侧没有同一断言。
owner：`packages/bizsim-pack/src/lib/case-archive.mjs`（`restoreCase` 的 source 检查）。
boundary：真实归档目录仍 restore；非归档、非空目标、run-set 外目标、审计失败回滚均
不变；真实案件字节不变；`.archive` 本身是链接时同样拒绝。
证伪：若 restore 对 symlinked source 拒绝且原案件无 restore 审计行，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws
bsim init --workspace /tmp/ws --slug x --bp tests/fixtures/bp/sample.md --type quick_review
cp -R /tmp/ws/runs/case-x /tmp/real-case        # 任意真实案件，在 run set 外
bsim archive /tmp/ws/runs/case-x --yes
ARCHIVED=$(ls -d /tmp/ws/runs/.archive/case-x__* | grep -v '\.json$')
rm -rf "$ARCHIVED" && ln -s /tmp/real-case "$ARCHIVED"
bsim restore "$ARCHIVED"        # exit 0；runs/case-x 变成链接，审计写进 real-case/logs/checks.md
```

复核 2026-11-23：`runtime/verify-wave/r3` 复现，restore exit 0，恢复出来的
`runs/case-plain` 是 `l`（链接），原案件 `logs/checks.md` 多出 `| restore | PASS |`。

## 本该红的检查

本 change 为 archive 的 source 加了 `archive refuses a symlinked source`，但 restore 的
source 是同一规则的另一侧，没有对应 case；`tests/lib/case/case-archive.spec.mjs` 的
restore 用例都从真实归档目录出发。检查面停在“目标侧”，源侧没有入口。

## 修复编组

- 编组: cluster（carried）
- 共同契约: see BUG-216-archive-destination-symlink — a case command judges only
  the path components it was named; restore may move a real archived directory,
  never a symlink to one.
- 同组: BUG-216-archive-destination-symlink（主）, BUG-217-import-target-parent-symlink,
  BUG-218-restore-target-parent-symlink, BUG-219-archive-symlink-source,
  BUG-224-migrate-target-parent-symlink
- 不并组: BUG-214 is the purge audit leaf; BUG-215 is a renderer output boundary.
- 落地顺序: 1/1（change `case-move-containment`）

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a symlinked source`
  以及 `tests/cli/archive.e2e.mjs` :: `restore leaves a symlinked archived case alone`。
- boundary: 真实归档仍 restore；非空目标/run-set 外/审计失败回滚不变；原案件字节不变；
  `.archive` 本身是链接时同样拒绝（同一断言覆盖）。

## 红绿证据

- 先红: `tests/lib/case/case-archive.spec.mjs` 的 `restore refuses a symlinked source`
  失败（`Missing expected exception`）：链接被移进 run set，restore 行写回原案件。
- 后绿: 同一用例 PASS；`case-archive.spec` 15/15、`archive.e2e` 11/11。
- 变异: `pnpm backlog:prove-red BUG-225-restore-symlink-source` 在下面的反向补丁上 RED
  （`not ok 1 - restore refuses a symlinked source`），HEAD 上 GREEN。
- 反向补丁（删掉 `restoreCase` 的 source 守卫）：

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -121,7 +121,6 @@
   if (!isArchivedDir(source)) throw new Error(`not an archived case (parent must be ${ARCHIVE_DIR}): ${source}`);
   // The archived case it was named is a real directory too: a link here would move
   // the link into the run set and write the restore row into its target.
-  assertRealPath(path.dirname(path.dirname(source)), source, { label: 'restore source' });
   const state = readState(source);
   const sidecarFile = sidecarFor(source);
   let sidecar = null;
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-archive.mjs`（`restoreCase` source）
- guard: `packages/bizsim-pack/src/lib/paths.mjs`（`assertRealPath`）
- 对照: `archiveCase` 的 source 守卫（BUG-219）
- 本地证据: `runtime/verify-wave/r3/`（gitignored）
