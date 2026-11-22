---
status: 已修
opened: 2026-11-22
severity: P2
fix: archive-audit-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:a0a6616f-eccc-4b42-8fd5-505e9f401a50
review_note: backlog:prove-red BUG-214-purge-audit-follows-symlink RED then GREEN. REVIEW PASS (subagent a0a6616f): the leaf is refused by name before any write for a symlink and a non-regular file, a regular/absent file still appends, the audit-first-then-delete order is intact, and no other behavior changed. Findings addressed after PASS: the audit leaf is opened with O_NOFOLLOW so a swap between check and write cannot follow a link, and a directory at the path is asserted. User authorised the agent to stand in for human review on this round.
---

# BUG-214: purge writes its audit row through a symlink, outside the run set

## 症状

`bsim purge` 先把审计行写进 `<workspace>/runs/.archive/_audit.jsonl`（作为删除前的证据），再删案件。
该文件若是一个 symlink，`fs.appendFileSync` 会跟随它：

本轮已复现——把 `.archive/_audit.jsonl` 指向 `/tmp/victim.jsonl` 后 `bsim purge … --id … --yes`：

1. 审计行被写进**工作区之外**的 `/tmp/victim.jsonl`；
2. 案件照常被删除；
3. 结果是“证据在别处，案件已销毁”，恰好违反 purge 自己的设计注释
   （“The audit row is the purge's evidence: write it first”）。

契约：`docs/design/80-case-data.md` 的 purge-audit 行把该路径的所有者定为 `bsim`、
位置为 `<workspace>/runs/.archive/_audit.jsonl`；`openspec/specs/run-protocol/spec.md` 说
“a successful purge appends a row to `.archive/_audit.jsonl`”。

## 根因

`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `appendAudit` 用
`fs.mkdirSync` + `fs.appendFileSync`，没有 leaf 检查；悬空 symlink 让 append 跟随链接。
这与 BUG-203（引导文件 `wx` + `lstat`）同一类，但当时按“同类扫描”记为残留，未一并修。
boundary：正常 purge 行为不变（行仍写在 run set 内、先写再删）；非 symlink 的既有文件仍追加；
`--id` 不匹配仍拒绝。

## 复现

1. 建案件、`bsim archive <case> --yes`；
2. `ln -s /tmp/victim.jsonl <runs>/.archive/_audit.jsonl`；
3. `bsim purge <archived> --id <run_id> --yes`；
4. 期望：拒绝并点名 `.archive/_audit.jsonl`，案件保留；实际：写到 `/tmp/victim.jsonl` 并删除案件。

## 本该红的检查

`tests/lib/case/case-archive.spec.mjs` 只测正常 purge 与 `--id` 不匹配；没有 symlink leaf 用例。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: 其余

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `purge refuses a symlinked audit file and keeps the case`
- boundary: 正常 audit 行不变；`--id` 不匹配仍拒绝；失败时案件保留（先写后删的顺序不变）。

## 红绿证据

- 先红: `tests/lib/case/case-archive.spec.mjs` 的 `purge refuses a symlinked audit file and keeps the case`
  失败（`Missing expected exception`）：审计行被写到 `/tmp` 的 victim 文件、案件照删。
- 后绿: 同一用例 PASS（case-archive 10/10、archive e2e 7/7）；`pnpm verify` 21 gates PASS。
- 评审跟进（2026-11-23）：审计叶子改为 `O_NOFOLLOW` 打开，关掉 lstat 与写入之间的换链窗口
  （POSIX；Windows 无该 flag 时保留 lstat 检查）；新增“审计路径是目录”的断言。
- 变异: `pnpm backlog:prove-red BUG-214-purge-audit-follows-symlink` 在下面的反向补丁上 RED
  （`not ok 1 - purge refuses a symlinked audit file and keeps the case`），HEAD 上 GREEN。
- 反向补丁（`appendAudit` 恢复裸 append）：

```diff
diff --git a/packages/bizsim-pack/src/lib/case-archive.mjs b/packages/bizsim-pack/src/lib/case-archive.mjs
index 6ec7b687..7a4a42ec 100644
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -26,35 +26,3 @@ function appendAudit(archiveDir, row) {
   fs.mkdirSync(archiveDir, { recursive: true, mode: 0o700 });
-  const file = path.join(archiveDir, AUDIT_FILE);
-  // A symlink at the audit leaf would send the only evidence outside the run
-  // set while the case is deleted; refuse it by name before writing. The leaf is
-  // then opened with O_NOFOLLOW, so a swap between the check and the write still
-  // cannot follow a link (POSIX; the flag is absent on Windows).
-  let leaf = null;
-  try {
-    leaf = fs.lstatSync(file);
-  } catch {
-    leaf = null;
-  }
-  if (leaf?.isSymbolicLink()) {
-    throw new Error(`refusing to write the purge audit through a symlinked ${AUDIT_FILE}; replace it with a regular file`);
-  }
-  if (leaf && !leaf.isFile()) {
-    throw new Error(`refusing to write the purge audit: ${file} is not a regular file`);
-  }
-  const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants;
-  const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0);
-  let fd;
-  try {
-    fd = fs.openSync(file, flags, 0o600);
-  } catch (error) {
-    if (error.code === 'ELOOP' || error.code === 'EMLINK') {
-      throw new Error(`refusing to write the purge audit through a symlinked ${AUDIT_FILE}; replace it with a regular file`);
-    }
-    throw error;
-  }
-  try {
-    fs.writeSync(fd, `${JSON.stringify(row)}\n`);
-  } finally {
-    fs.closeSync(fd);
-  }
+  fs.appendFileSync(path.join(archiveDir, AUDIT_FILE), `${JSON.stringify(row)}\n`, { encoding: 'utf8', mode: 0o600 });
 }
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-archive.mjs`（`appendAudit`：`lstat` leaf，symlink /
  非普通文件按名拒绝；`AUDIT_FILE` 单一常量）
- 契约: `openspec/specs/deployment/spec.md` 新增 “The purge audit lands in the run set or the purge fails”
- 回归: `tests/lib/case/case-archive.spec.mjs`
- change: `archive-audit-containment`
- 同类扫描: `lib/case-archive` 其余写入（sidecar、rename）固定路径、不经 symlink 声明；`_audit.jsonl`
  是唯一 append 目标
