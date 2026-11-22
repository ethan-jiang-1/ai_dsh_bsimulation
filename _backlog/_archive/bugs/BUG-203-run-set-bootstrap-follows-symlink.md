---
status: 已修
opened: 2026-11-22
severity: P2
fix: run-set-bootstrap-write
review: agent
reviewed: 2026-11-22
reviewer: subagent:453ae729-43f1-46d2-b4d5-ad5695b86035
review_note: backlog:prove-red BUG-203-run-set-bootstrap-follows-symlink RED then GREEN; REVIEW PASS (subagent 453ae729): both bootstrap leaves open with wx, EEXIST+lstat refuses a symlink by name, a regular file is kept, and a normal first init writes both once. Finding addressed after PASS: the keep-boundary (existing regular file kept; a second init rewrites neither) is permanently asserted.
---

# BUG-203: run-set bootstrap writes follow a dangling symlink

## 症状

`bsim init` / `bsim cases new` 在 workspace 的 `runs/` 里写两个一次性引导文件
（`.gitignore`、`.bizsim.json`）。如果它们是**悬空 symlink**，`existsSync` 返回 false，
`writeFileSync` 会跟随链接，把内容写到案件外的目标文件。

本轮已最小复现：`runs/.gitignore -> /tmp/victim`（目标不存在），调用 `ensureRunsDir`
后 `/tmp/victim` 出现内容 `*`。契约：产品写入保持在 workspace 内（W1 的 run set 包含、
write channel G17–G20 拒绝 symlink 叶子）。

## 根因

`packages/bizsim-pack/src/lib/case-create.mjs` 的 `ensureRunsDir` / `writeRunSetMarker`
用 `fs.existsSync` + `fs.writeFileSync`，没有 `wx`/`lstat` 判定；悬空 symlink 让
`existsSync` 为 false，写就跟随链接。`checks/gates/document-only.mjs` 的
`raw file write` 规则把 storage-channel 文件整体豁免，所以这条裸写不会被 gate 抓到。
boundary：正常首次引导仍各写一次；已有普通文件不重写；marker 仍不重写。

## 复现

1. `mkdir -p ws/runs && ln -s /tmp/victim ws/runs/.gitignore`（victim 不存在）；
2. `bsim init --workspace ws ...`（或调用 `ensureRunsDir(ws)`）；
3. 期望：不创建/不写 `/tmp/victim`，或明确拒绝 symlink；实际：写入 `*`。

## 本该红的检查

没有测试在引导文件名上放 symlink；静态规则的豁免是文件级，没有“一次性创建也要 wx”的断言。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199/200/201/204（读路径）；BUG-202（谓词）

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `a dangling run-set bootstrap symlink is not followed`
- boundary: 正常首次引导仍写一次；已有普通文件不重写；marker 不重写；`runs/` 的 W1 拒绝不变。

## 红绿证据

- 先红: `e86e0252^` 的 `node --test --test-name-pattern="a dangling run-set bootstrap symlink is not followed" tests/cli/init-workspace.e2e.mjs`：
  `bsim init` 成功并跟随悬空 symlink，`.gitignore` 目标出现 `*`、marker 目标被创建。
- 后绿: 同一用例 PASS；init/adopt/new-case/cockpit 五个 suite 98/98；`pnpm verify` 21 gates PASS；
  `pnpm test` 全 lane 仅两条 release-record（重切 `e89e2bb3` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-203-run-set-bootstrap-follows-symlink` 在下面的反向补丁上 RED
  （`not ok 1 - a dangling run-set bootstrap symlink is not followed`），HEAD 上 GREEN。
- 反向补丁（`ensureRunsDir`/`writeRunSetMarker` 恢复裸写）：

```diff
diff --git a/packages/bizsim-pack/src/lib/case-create.mjs b/packages/bizsim-pack/src/lib/case-create.mjs
index 423d60e5..4f7c962c 100644
--- a/packages/bizsim-pack/src/lib/case-create.mjs
+++ b/packages/bizsim-pack/src/lib/case-create.mjs
@@ -33,22 +33,3 @@ export function assertRunType(runType) {
 
-/** The bootstrap leaf's state, or null when it does not exist (a dangling link exists). */
-function leafOf(target) {
-  try {
-    return fs.lstatSync(target);
-  } catch {
-    return null;
-  }
-}
-
-function refuseBootstrapSymlink(target, leaf) {
-  if (leaf?.isSymbolicLink()) {
-    throw new Error(`refusing to write through a symlinked ${target}; replace it with a regular file`);
-  }
-}
-
-/**
- * Create `runs/` and its one-shot `*` gitignore; never touches an existing file.
- * The leaf is opened with `wx` and a symlink is refused by name, so a dangling
- * link can never redirect the write outside the workspace.
- */
+/** Create `runs/` and its one-shot `*` gitignore; never touches an existing file. */
 export function ensureRunsDir(workspace) {
@@ -57,7 +38,4 @@ export function ensureRunsDir(workspace) {
   const gitignore = path.join(runs, '.gitignore');
-  try {
-    fs.writeFileSync(gitignore, '*\n', { encoding: 'utf8', mode: 0o600, flag: 'wx' });
-  } catch (error) {
-    if (error.code !== 'EEXIST') throw error;
-    refuseBootstrapSymlink(gitignore, leafOf(gitignore));
+  if (!fs.existsSync(gitignore)) {
+    fs.writeFileSync(gitignore, '*\n', { encoding: 'utf8', mode: 0o600 });
   }
@@ -73,7 +51,3 @@ export function writeRunSetMarker(runs) {
   const marker = path.join(runs, RUN_SET_MARKER);
-  const existing = leafOf(marker);
-  if (existing) {
-    refuseBootstrapSymlink(marker, existing);
-    return marker;
-  }
+  if (fs.existsSync(marker)) return marker;
   // `packRoot()` resolves with `fileURLToPath`; deriving it again from
@@ -81,12 +55,7 @@ export function writeRunSetMarker(runs) {
   const pack = JSON.parse(fs.readFileSync(path.join(packRoot(), 'package.json'), 'utf8'));
-  try {
-    fs.writeFileSync(marker, `${JSON.stringify({
-      schema: 1,
-      created_at: new Date().toISOString(),
-      pack: { name: pack.name, version: pack.version },
-    }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
-  } catch (error) {
-    if (error.code !== 'EEXIST') throw error;
-    refuseBootstrapSymlink(marker, leafOf(marker));
-  }
+  fs.writeFileSync(marker, `${JSON.stringify({
+    schema: 1,
+    created_at: new Date().toISOString(),
+    pack: { name: pack.name, version: pack.version },
+  }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
   return marker;
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/case-create.mjs`（`ensureRunsDir` / `writeRunSetMarker`：
  `wx` 打开，EEXIST 后再 `lstat`——symlink 按名拒绝，普通文件保留）
- 契约: `openspec/specs/deployment/spec.md` “Run-set bootstrap files are created, never followed”
  （ADDED；spec-trace 行随 change 加）
- 回归: `tests/cli/init-workspace.e2e.mjs`
- change: `run-set-bootstrap-write`
- 同类扫描: `lib/case-archive.mjs` 的 `_audit.jsonl` append（同一 symlink 跟随模式；本卡修复未覆盖，
  已记入 research 残差）
