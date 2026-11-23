---
status: 已修
opened: 2026-11-23
severity: P1
fix: run-settings-containment-and-object
review: agent
reviewed: 2026-11-24
reviewer: subagent:564ff205-f9fe-4843-83b9-9d28e1dc4ec4
review_note: backlog:prove-red BUG-234 RED then GREEN; subagent review PASS
---

# BUG-234: readRunSettingsResult 把 null/数组当默认设置且跟随 symlink 越界读取

## 症状

1. 当 `<workspace>/runs/_run-settings.json` 存在且内容为 `null`、`[]` 或标量时，`readRunSettingsResult(workspace)` 返回 `{"ok":true,"absent":false,"settings":{...defaults...}}`，`GET /bizsim/run-settings` 返回 `200`，后续保存还会直接覆盖原文件；
2. 当 `<workspace>/runs/_run-settings.json` 本身是指向工作区外文件的 symlink 时，`readRunSettingsResult(workspace)` 直接跟随读取并返回外部文件内容。

违反契约（`openspec/specs/cockpit/spec.md` & `packages/bizsim-pack/src/lib/run-settings.mjs` 契约注释）：
- `A present file that cannot be used is a read failure, never an empty file; no automatic write may replace it.`
- 工作区 `runs/` 内部文件不得通过 symlink 逃逸读取工作区外文件。

## 根因

- **trigger**：`<workspace>/runs/_run-settings.json` 为 `null`/`[]`/非对象 JSON，或是指向工作区外的 symlink。
- **mechanism**：`packages/bizsim-pack/src/lib/run-settings.mjs` 的 `readRunSettingsResult` 直接对 `runSettingsPath(workspace)` 调用裸 `fs.readFileSync(file, 'utf8')`（跳过 `assertContainedPath`/`lstatSync` symlink 校验），且直接将 `JSON.parse(text)` 传入 `normalizeRunSettings(...)`，而 `normalizeRunSettings` 对 `null`/`[]`/标量静默返回 `defaultRunSettings()`。
- **owner**：`packages/bizsim-pack/src/lib/run-settings.mjs`（`readRunSettingsResult`、`writeRunSettings`）。
- **boundary**：文件缺失（`ENOENT`）仍返回 `{ ok: true, absent: true, settings: defaultRunSettings() }`；合法对象 JSON（含缺字段/v1 兼容）仍按 `normalizeRunSettings` 正常读取。
- **falsifier**：使用 `assertContainedPath(runSetDir(workspace), RUN_SETTINGS_FILE, { rejectSymlinks: true })`（或等效 `lstat` 校验）与 `isRecord(parsed)` 校验后，`null`/`[]` 与 symlink 均返回 `{ ok: false, code: 'settings-unreadable' }`。

## 复现

```sh
node --input-type=module -e "
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readRunSettingsResult } from './packages/bizsim-pack/src/lib/run-settings.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-'));
fs.mkdirSync(path.join(tmp, 'runs'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'runs/_run-settings.json'), 'null\n');
console.log('null:', readRunSettingsResult(tmp));
fs.rmSync(tmp, { recursive: true, force: true });
"
# 观察输出: null: { ok: true, absent: false, settings: { v: 1, pace: 'auto', ... } }
# 期望输出: { ok: false, absent: false, code: 'settings-unreadable', error: ... }
```

## 本该红的检查

1. **静态 Linter 面（`checks/gates/document-only.mjs`）**：`run-settings.mjs` 用 `// bizsim-lint-allow no-raw-case-fs` 豁免了裸 `fs.readFileSync`，且 `JSON.parse(text)` 作为函数参数传入 `normalizeRunSettings` 绕过了 `no-unchecked-json-deref`（未走 `parseJsonObject`/`readJsonObject`）。
2. **动态矩阵面（`tests/lib/gates/adversarial-matrix.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs`）**：只向 `_run-settings.json` 投喂了截断 JSON `{"truncated":`，未投喂 `null`/`[]` 与 symlinked `_run-settings.json`。

## 修复编组

- 编组: solo
- 不并组: `run-settings.mjs` 独管工作区级设置读写与 `settings-unreadable` 状态码。

## 修好判据

- 永久回归: `tests/lib/cockpit/reachability.spec.mjs` :: `readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable`
- boundary: 缺失文件仍返回 `absent: true` + 默认值，合法设置读写与 `locale` 保留不变，`POST /bizsim/run-settings` 遇到损坏或 symlinked 设置文件时保持拒绝不覆盖。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable" tests/lib/cockpit/reachability.spec.mjs` -> fail (`expected null to fail: true !== false`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-234-run-settings-accepts-null-and-symlink`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/run-settings.mjs a/packages/bizsim-pack/src/lib/run-settings.mjs
index cbf3dd4d..042e7deb 100644
--- b/packages/bizsim-pack/src/lib/run-settings.mjs
+++ a/packages/bizsim-pack/src/lib/run-settings.mjs
@@ -1,7 +1,5 @@
 import fs from 'node:fs';
 import path from 'node:path';
-import { lstatOrNull } from './case-ops.mjs';
-import { parseJsonObject } from './read.mjs';
 import { DEFAULT_LANGUAGE, assertLanguage } from './state.mjs';
 import { runSetDir } from './workspace.mjs';
 
@@ -186,26 +184,6 @@ export function runSettingsPath(workspace) {
  */
 export function readRunSettingsResult(workspace) {
   const file = runSettingsPath(workspace);
-  let stat;
-  try {
-    stat = lstatOrNull(file);
-  } catch (error) {
-    return {
-      ok: false,
-      absent: false,
-      code: 'settings-unreadable',
-      error: `settings file ${file} is unreadable: ${error.message}`,
-    };
-  }
-  if (!stat) return { ok: true, absent: true, settings: defaultRunSettings() };
-  if (stat.isSymbolicLink() || !stat.isFile()) {
-    return {
-      ok: false,
-      absent: false,
-      code: 'settings-unreadable',
-      error: `settings file ${file} is ${stat.isSymbolicLink() ? 'a symlink' : 'not a regular file'}`,
-    };
-  }
   let text;
   try {
     // bizsim-lint-allow no-raw-case-fs: reads workspace-level .run-settings.json with explicit ENOENT/unreadable codes
@@ -219,16 +197,16 @@ export function readRunSettingsResult(workspace) {
       error: `settings file ${file} is unreadable: ${error.message}`,
     };
   }
-  const parsed = parseJsonObject(text, file);
-  if (!parsed.ok) {
+  try {
+    return { ok: true, absent: false, settings: normalizeRunSettings(JSON.parse(text)) };
+  } catch (error) {
     return {
       ok: false,
       absent: false,
       code: 'settings-unreadable',
-      error: `settings file ${file} is not valid JSON: ${parsed.error.message}`,
+      error: `settings file ${file} is not valid JSON: ${error.message}`,
     };
   }
-  return { ok: true, absent: false, settings: normalizeRunSettings(parsed.value) };
 }
 
 /** The raw reader: throws on an unreadable file, so no caller silently gets defaults. */
```

## 修复关联

- 修复变更：`run-settings-containment-and-object`
- 涉及路径：`packages/bizsim-pack/src/lib/run-settings.mjs`、`tests/lib/cockpit/reachability.spec.mjs`
