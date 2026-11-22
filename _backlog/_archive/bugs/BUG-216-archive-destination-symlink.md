---
status: 已修
opened: 2026-11-23
severity: P1
fix: case-move-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:5b566b3a-79f8-4a3b-8dcc-234adc34300b
review_note: backlog:prove-red BUG-216-archive-destination-symlink RED then GREEN. Review PASS (subagent 5b566b3a) after a FAIL round: the restore-source sibling is guarded and carded as BUG-225. Contains: one assertRealPath guard on the G18 walker, applied to archive source/.archive, restore source/target, import parent, migrate target.
---

# BUG-216: bsim archive follows a symlinked .archive directory and moves the case outside the run set

## 症状

`<runs>/.archive` 是指向 run set 外目录的 symlink 时，`bsim archive` 把案件移出项目：

```text
$ mkdir -p /tmp/ws/runs /tmp/outside
$ cp -R <case> /tmp/ws/runs/case-x
$ ln -s /tmp/outside /tmp/ws/runs/.archive
$ bsim archive /tmp/ws/runs/case-x --yes
archived case-c2-e2e -> /tmp/ws/runs/.archive/case-x__...
exit 0

$ ls /tmp/outside
case-x__...    case-x__....json
$ ls /tmp/ws/runs
(no case-x)
```

`archiveCase` 的 `fs.mkdirSync(archiveDir)`、sidecar 写入、`appendCheckLog(target)` 和
`fs.renameSync(source, target)` 全部跟随 `.archive` symlink；案件数据落在 run set 外。
`bsim restore`/`bsim archive` 后续按 lexical `.archive` 读，可能再也找不到/看不到真实位置。

## 根因

触发：run set 的 `.archive` 子目录是 symlink（用户为迁移/共享卷而建，或误建）。
机制：`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `archiveCase` 用
`path.join(root, '.archive')`，没有对 `archiveDir` 做 `lstat`/`assertContainedPath`；
`mkdirSync`/`writeFileSync`/`renameSync` 都跟随链接。`purge` 的 audit 已在 BUG-214 修过，
但 archive 的目标目录本身没有同类边界。
owner：`packages/bizsim-pack/src/lib/case-archive.mjs`（`archiveCase` 的目标目录）。
boundary：普通 `.archive` 目录仍创建/使用；`.archive` 是 symlink/非目录时应拒绝，且
案例不移动、无 sidecar；`restore`/`purge` 对合法 archive 的行为不变；run set 外不能
出现新案件。
证伪：若 archive 对 symlinked `.archive` 拒绝且 `/tmp/outside` 无新文件，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws
bsim init --workspace /tmp/ws --slug x --bp tests/fixtures/bp/sample.md --type quick_review
mkdir -p /tmp/outside
ln -s /tmp/outside /tmp/ws/runs/.archive
bsim archive /tmp/ws/runs/case-x --yes
ls /tmp/outside        # case-x__... + sidecar
```

本轮证据：`runtime/e2e-quality/archive-link-ws`、`archive-link-out`（gitignored）。
复核 2026-11-23：同一命令在 `runtime/verify-wave/b` 复现，exit 0，案件与 sidecar 落在
`outside/`，run set 里只剩 `.archive` 链接。

## 本该红的检查

`tests/lib/case/case-archive.spec.mjs` 测了正常 archive/restore/purge 与 sidecar，
没有“`.archive` 是 symlink/非目录”的 case；`tests/cli/archive.e2e.mjs` 用普通目录。
BUG-214 只覆盖 purge audit 的叶节点，不覆盖 archive 的目标目录。

## 修复编组

- 编组: cluster（主卡）
- 共同契约: a case command judges only the path components it was named, and every
  named component must be a real directory — no symlink may relocate a case's
  source, destination, or destination parent. One owner: `lib/paths.mjs`; callers:
  `archiveCase`, `restoreCase`, `importCase`.
- 同组: BUG-217-import-target-parent-symlink, BUG-218-restore-target-parent-symlink,
  BUG-219-archive-symlink-source, BUG-224-migrate-target-parent-symlink,
  BUG-225-restore-symlink-source
- 不并组: BUG-214 (purge audit leaf) is fixed by its own leaf guard; BUG-215 is a
  renderer's output boundary (`pack`), not a case move; BUG-221 is imported
  identity, not a path.
- 落地顺序: 1/1（change `case-move-containment`）

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `archive refuses a symlinked .archive destination`
  以及 `tests/cli/archive.e2e.mjs` :: `archive leaves the case in place when .archive is a symlink`。
- boundary: 普通 `.archive` 仍工作；`restore`/`purge` 不受影响；sidecar/audit 不写到 run set 外。

## 红绿证据

- 先红: `tests/lib/case/case-archive.spec.mjs` 的 `archive refuses a symlinked .archive destination`
  失败（`Missing expected exception`）：`archiveCase` 沿 `.archive` 链接把案件与 sidecar 移到 run set 外。
- 后绿: 同一用例 PASS；`case-archive.spec` 13/13、`archive.e2e` 10/10。
- 变异: `pnpm backlog:prove-red BUG-216-archive-destination-symlink` 在下面的反向补丁上 RED
  （`not ok 1 - archive refuses a symlinked .archive destination`），HEAD 上 GREEN。
- 反向补丁（删掉 `archiveCase` 的 `.archive` 守卫）：

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -75,7 +75,6 @@
     throw new Error(`refusing to archive a locked case; wait for bsim to finish: ${path.join(source, '.bsim.lock')}`);
   }
   const archiveDir = path.join(root, ARCHIVE_DIR);
-  assertRealPath(root, archiveDir, { label: 'archive destination' });
   const archiveExisted = fs.existsSync(archiveDir);
   fs.mkdirSync(archiveDir, { recursive: true, mode: 0o700 });
   const base = path.basename(source);
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-archive.mjs`
- 对照: `packages/bizsim-pack/src/lib/paths.mjs`（`assertContainedPath`）
- 相邻: `packages/bizsim-pack/src/lib/present-receipt.mjs`（BUG-211/214 的边界）
- 本地证据: `runtime/e2e-quality/archive-link-ws/`、`archive-link-out/`（gitignored）
