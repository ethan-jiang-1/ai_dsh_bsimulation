---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-route-containment-and-errors
review: agent
reviewed: 2026-12-02
reviewer: subagent:11e67be0-221b-4059-b4ee-0394bd8276c0
review_note: independent review PASS; backlog:prove-red BUG-380 RED then GREEN
---

# BUG-380: POST /bizsim/run-settings overwrites symlinked, corrupt, or non-object _run-settings.json instead of refusing

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C2（`runtime/explore/c2-r2-2026-12-02/`）。

## 症状

当 `<ws>/runs/_run-settings.json` 是指向外部文件的 **symlink**、**JSON 数组**（`["not-an-object"]`）或**损坏 JSON**（`{not-valid-json`）时：
- `GET /bizsim/run-settings?workspace=<ws>` 正确拒绝并返回 `500 {"code":"settings-unreadable",...}`。
- **`POST /bizsim/run-settings`**（`writeRunSettings`）却返回 **HTTP 200**，通过 `fs.renameSync(tmp, file)` **静默替换掉磁盘上的 symlink / 数组 / 损坏文件**（`after isSymlink: false, isFile: true`）。

预期行为出处：`openspec/specs/cockpit/projection/spec.md`（"WHEN a settings POST carries an unknown enum, `_run-settings.json` is a symlink/`null`/array ... THEN invalid POSTs and symlinks/non-objects fail closed leaving disk unchanged"）；`_backlog/_archive/bugs/BUG-234-run-settings-accepts-null-and-symlink.md` 边界要求。

## 根因

- **trigger**：`<ws>/runs/_run-settings.json` 是指向外部文件的 symlink、目录/非普通文件，或 `<ws>/runs/` 不可读（`lstat` 抛 `EACCES`），此时收到 `POST /bizsim/run-settings`。
- **mechanism**：`packages/bizsim-pack/src/lib/run-settings.mjs::writeRunSettings` 在写入前未对 `_run-settings.json` 做 `lstatOrNull` 检查，直接 `fs.mkdirSync` 并用 `fs.renameSync(tmp, file)` 覆盖磁盘上的 symlink 或非普通文件；同时 `packages/bizsim-pack/src/cockpit/routes.mjs::runSettingsRoute` 未将 `settings-unreadable` 映射为 500。注：普通损坏 JSON 文件允许显式 POST Save 覆盖修复，由已归档契约 `2026-11-22-read-failure-attribution` 与 `tests/lib/run/run-settings.spec.mjs` 明确定义，不得破坏。
- **symptom**：`POST /bizsim/run-settings` 返回 HTTP 200 并把磁盘上的 symlink 替换为普通文件，而非 fail-closed 返回 `500 settings-unreadable` 并保持磁盘不变。

## 复现

```sh
node --test --test-name-pattern="POST /bizsim/run-settings refuses symlink, directory, and unreadable _run-settings.json leaving disk unchanged" tests/lib/cockpit/routes-adversarial.spec.mjs
# 未修前：POST 覆盖 symlink 返回 200 并把 symlink 替换为普通文件
```

## 本该红的检查

- `BUG-234` 回归只测了 `GET /bizsim/run-settings`，未测 `POST /bizsim/run-settings` 覆盖 symlink / 非普通文件 / 不可读 `runs/`。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit HTTP 路由边界（`session/enter`、`run-settings`、`cases/new`、读路由）必须严格校验绝对路径与直接子目录 containment，对非法/不可读/默认工作区或越界路径 fail-closed 返回结构化 JSON 错误而不修改磁盘或会话绑定
- 同组: BUG-379, BUG-381, BUG-383
- 不并组: BUG-351, BUG-382 (projection partial degradation, closed in cockpit-projection-symlink-degradation)

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.mjs :: POST /bizsim/run-settings refuses symlink, directory, and unreadable _run-settings.json leaving disk unchanged`
- 边界条件: 分别将 `_run-settings.json` 置为外部 symlink、目录或 `chmod 000` `runs/`，调用 `POST /bizsim/run-settings`，断言返回 `500` + `code: 'settings-unreadable'` 且磁盘原条目分毫未动；同时保留边界断言：显式 POST 仍按 `2026-11-22-read-failure-attribution` 修复损坏的普通 JSON 文件。

## 红绿证据

- 先红: `node --test --test-name-pattern="POST /bizsim/run-settings refuses symlink, directory, and unreadable _run-settings.json leaving disk unchanged" tests/lib/cockpit/routes-adversarial.spec.mjs` -> FAIL (`AssertionError: POST over symlink must fail closed with 500: 200 !== 500`)
- 后绿: 同一命令 -> pass (1/1); cockpit/run-settings/host/defensive 套件 127/127 pass
- 变异: `pnpm backlog:prove-red BUG-380-run-settings-post-overwrites-symlink-and-unreadable-file`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/run-settings.mjs
+++ b/packages/bizsim-pack/src/lib/run-settings.mjs
@@ -261,24 +261,6 @@ export function readRunSettings(workspace) {
 export function writeRunSettings(workspace, input) {
   validateRunSettingsInput(input);
   const dir = runSetDir(workspace);
-  const file = runSettingsPath(workspace);
-  // Fail closed before mutating disk if _run-settings.json is un-stat-able, a
-  // symlink, or a non-regular file (directory/FIFO). Explicit POST saves still
-  // repair corrupt regular JSON files (2026-11-22-read-failure-attribution).
-  let existing;
-  try {
-    existing = lstatOrNull(file);
-  } catch (error) {
-    throw Object.assign(new Error(`settings file ${file} is unreadable: ${error.message}`), {
-      code: 'settings-unreadable',
-    });
-  }
-  if (existing && (existing.isSymbolicLink() || !existing.isFile())) {
-    throw Object.assign(
-      new Error(`settings file ${file} is ${existing.isSymbolicLink() ? 'a symlink' : 'not a regular file'}`),
-      { code: 'settings-unreadable' },
-    );
-  }
   // bizsim-lint-allow no-raw-case-fs: ensures workspace runs/ dir exists before atomic settings write
   fs.mkdirSync(dir, { recursive: true });
   const recordedResult = readRunSettingsResult(workspace);
@@ -289,6 +271,7 @@ export function writeRunSettings(workspace, input) {
   // keeps the old locale; an unknown value still preserves the recorded one.
   const locale = cleaned === 'zh' || cleaned === 'en' ? cleaned : recorded;
   const next = normalizeRunSettings({ ...input, locale, updatedAt: new Date().toISOString() });
+  const file = runSettingsPath(workspace);
   const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
   let committed = false;
   try {
```

## 修复关联

- 修复 change：`cockpit-route-containment-and-errors`
- 落地系统路径：`packages/bizsim-pack/src/lib/run-settings.mjs`、`packages/bizsim-pack/src/cockpit/routes.mjs`
- 回归测试：`tests/lib/cockpit/routes-adversarial.spec.mjs`、`tests/lib/run/run-settings.spec.mjs`
- 相关历史卡：`_backlog/_archive/bugs/BUG-234-run-settings-accepts-null-and-symlink.md`
- 删掉了哪份事实副本或调用者义务：`writeRunSettings` 在创建 `runs/` 与写盘前先用 `lstatOrNull` 对 symlink、目录/非普通文件与不可读父目录 fail-closed（返回 `500 settings-unreadable`），同时恪守 `2026-11-22-read-failure-attribution` 的普通损坏 JSON 显式保存修复契约。
