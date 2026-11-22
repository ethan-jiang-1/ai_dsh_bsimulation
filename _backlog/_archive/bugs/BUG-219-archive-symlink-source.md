---
status: 已修
opened: 2026-11-23
severity: P2
fix: case-move-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:5b566b3a-79f8-4a3b-8dcc-234adc34300b
review_note: backlog:prove-red BUG-219-archive-symlink-source RED then GREEN (own reverse patch; see the card). Review PASS (subagent 5b566b3a).
---

# BUG-219: bsim archive accepts a symlinked case source, archives the link, and writes the audit into the original case

## 症状

`bsim archive <runs>/case-link --yes`，其中 `case-link` 是指向真实案件的 symlink：

```text
$ ln -s /tmp/src-case /tmp/ws/runs/case-link
$ bsim archive /tmp/ws/runs/case-link --yes
archived case-c2-e2e -> /tmp/ws/runs/.archive/case-link__...
exit 0

$ ls -la /tmp/ws/runs/.archive
lrwxr-xr-x  case-link__... -> /tmp/src-case
-rw-------  case-link__....json
$ tail -1 /tmp/src-case/logs/checks.md
| ... | archive | PASS | to=.archive/case-link__... |
```

`archiveCase` 用 `fs.statSync`（跟随链接）确认目录、`readState` 读源，然后
`fs.renameSync(source,target)` 只移动 **symlink 本身**；`.archive` 里留下一个指向原
案件的链接。之后的 `appendCheckLog(target,...)` 跟随链接，把 archive 审计行写进
**原案件**的 `logs/checks.md`，而不是 archived 目录。原案件仍在原位置；archive 不是
自包含的，purge/restore 会把链接当案件处理。

## 根因

触发：archive 的 `<runDir>` 是一个 symlink 到真实案件。
机制：`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `archiveCase` 先
`fs.statSync(source).isDirectory()`（跟随链接），没有 `lstat` 拒绝 symlink；`renameSync`
移动链接；`appendCheckLog(target)` 又通过链接写回源。`copyCaseInto`/`exportCase` 都
有 symlink source 拒绝，archive 没有。
owner：`packages/bizsim-pack/src/lib/case-archive.mjs`（`archiveCase` 的 source 检查）。
boundary：普通目录仍 archive；source 是 symlink 时应拒绝且不移动、不写任何审计；真实
案件字节不变；`restore`/`purge` 对合法 archive 的行为不变。
证伪：若 archive 拒绝 symlink source、`.archive` 无链接、原案件无 archive 审计行，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws
bsim init --workspace /tmp/ws --slug x --bp tests/fixtures/bp/sample.md --type quick_review
mv /tmp/ws/runs/case-x /tmp/src-case        # 真案件移出 run set
ln -s /tmp/src-case /tmp/ws/runs/case-link
bsim archive /tmp/ws/runs/case-link --yes
ls -la /tmp/ws/runs/.archive       # symlink
tail -1 /tmp/src-case/logs/checks.md  # archive row
```

本轮证据：`runtime/e2e-quality/archive-symlink-ws`、`archive-symlink-src`（gitignored）。
复核 2026-11-23：`runtime/verify-wave/e` 复现，archive exit 0；`.archive/<name>` 是链接，
原案件 `logs/checks.md` 多出 archive 行。

## 本该红的检查

`tests/lib/case/case-archive.spec.mjs` / `tests/cli/archive.e2e.mjs` 用普通目录；没有
“source 是 symlink”case。`copyCaseInto` 的“refuse any symlink”是 adopt 的边界，
archive 没有复用。

## 修复编组

- 编组: cluster（carried）
- 共同契约: see BUG-216-archive-destination-symlink — a case command judges only
  the path components it was named; archive may move a real directory, never a
  symlink to one.
- 同组: BUG-216-archive-destination-symlink（主）, BUG-217-import-target-parent-symlink,
  BUG-218-restore-target-parent-symlink
- 不并组: BUG-216 is the archive destination; this is the source side of the same rule.
- 落地顺序: 1/1（change `case-move-containment`）

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `archive refuses a symlinked source`
  以及 `tests/cli/archive.e2e.mjs` :: `archive leaves a symlinked source untouched`。
- boundary: 普通 archive/restore/purge 不变；`.archive` sidecar/audit 只在 archived 目录内；
  原案件字节不变。

## 红绿证据

- 先红: `tests/lib/case/case-archive.spec.mjs` 的 `archive refuses a symlinked source`
  失败（`Missing expected exception`）：`archiveCase` 移动链接本身并把审计行写回原案件。
- 后绿: 同一用例 PASS；`case-archive.spec` 13/13、`archive.e2e` 10/10。
- 变异: `pnpm backlog:prove-red BUG-219-archive-symlink-source` 在下面的反向补丁上 RED
  （`not ok 1 - archive refuses a symlinked source`），HEAD 上 GREEN。
- 反向补丁（删掉 `archiveCase` 的 source 守卫）：

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -69,7 +69,6 @@
   // A move is judged by the components the caller named: the case itself and the
   // .archive destination. A symlink at either is refused, so neither the case nor
   // its audit row can land outside the run set.
-  assertRealPath(root, source, { label: 'archive source' });
   const state = readState(source);
   if (fs.existsSync(path.join(source, '.bsim.lock'))) {
     throw new Error(`refusing to archive a locked case; wait for bsim to finish: ${path.join(source, '.bsim.lock')}`);
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-archive.mjs`（`archiveCase`）
- 对照: `packages/bizsim-pack/src/lib/case-adopt.mjs`（refuse symlinks）
- 相邻: `packages/bizsim-pack/src/lib/case-export.mjs`（export refuses symlinks）
- 本地证据: `runtime/e2e-quality/archive-symlink-ws/`、`archive-symlink-src/`（gitignored）
