---
status: 已落修
opened: 2026-11-23
severity: P2
fix: cli-json-object-readers
---

# BUG-236: calc/research/importCase 遇 null JSON 抛未捕获 TypeError 崩溃

## 症状

多个尚未迁入 `readJsonObject` / `parseJsonObject` 的读取入口遇到合法 JSON 但非对象的值（例如 `null`、`[]`）时，直接抛出未捕获的 `TypeError` 而不是结构化契约错误：
- `bsim calc <runDir>` 遇 `scenarios/model.json` 为 `null` → `bsim: Cannot read properties of null (reading 'derived')`；
- `bsim research record <runDir> ...` 遇 `research/results.json` 为 `null` → `bsim: Cannot read properties of null (reading 'results')`；
- `importCase` 遇归档内 `state.json` 为 `null` → `Cannot read properties of null (reading 'run_id')`。

违反契约（`openspec/specs/run-protocol/spec.md`）：
- `readJsonObject` / `parseJsonObject` 契约要求拒绝 `null`、数组和非对象 JSON 并返回明确对象校验错误（非运行时 `TypeError`）。

## 根因

- **trigger**：`scenarios/model.json`、`basis/basis.json`、`research/results.json`、`research/plan.json`、`basis/sources.json` 或导入归档内的 `state.json` 内容为 `null`（或非对象 JSON）。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`、`packages/bizsim-pack/src/lib/research.mjs`（`readJson`）及 `packages/bizsim-pack/src/lib/case-export.mjs`（`importCase` 解析 `state.json`）仍使用裸 `JSON.parse` 后直接解引用 `.derived`/`.items`/`.results`/`.sources`/`.run_id`，未经过 `readJsonObject`/`parseJsonObject` 的 `isRecord` 守卫。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`、`packages/bizsim-pack/src/lib/research.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`。
- **boundary**：合法对象 JSON 的 `calc`、`research` 与 `importCase` 行为完全不变；缺失文件仍按各命令既有错误信息报错。
- **falsifier**：上述三处改用 `readJsonObject` / `parseJsonObject` 后，喂入 `null` JSON 不再抛出 `TypeError`，而是返回明确的 `<file> must be a JSON object` 诊断。

## 复现

```sh
# 在已初始化的案例中将 scenarios/model.json 与 basis/basis.json 写入 null
bsim calc <runDir>
# 观察输出: exit 2, stderr: bsim: Cannot read properties of null (reading 'derived')
# 期望输出: 明确提示 scenarios/model.json must be a JSON object
```

## 本该红的检查

none: `no-unchecked-json-deref` 当前只检查 `JSON.parse(...).prop` 单句形式，放过了 `const x = JSON.parse(...); x.prop`；且 `calc` / `research` / `importCase` 未纳入 `'null'` JSON 混沌矩阵。

## 修复编组

- 编组: solo
- 不并组: 与 `BUG-232`（`hitl/egress.mjs` 宿主工具拦截崩溃，P1）共享 `parseJsonObject` 原语，但分属 `run-protocol` 安全拦截面与普通 CLI/导入可读性（P2）。

## 修好判据

- 永久回归: `tests/cli/adversarial-matrix.e2e.mjs` :: `calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError`
- boundary: `tests/cli/calc.e2e.mjs`、`tests/cli/export.e2e.mjs` 与 `research` 相关测试全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError" tests/cli/adversarial-matrix.e2e.mjs` -> fail (`bsim: Cannot read properties of null (reading 'derived')`)
- 后绿: 同一命令 + `tests/cli/calc.e2e.mjs` + `tests/cli/export.e2e.mjs` + `tests/cli/research.e2e.mjs` -> pass (19/19)
- 变异: `pnpm backlog:prove-red BUG-236-cli-json-readers-crash-on-null`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/calc.mjs a/packages/bizsim-pack/scripts/bsim/commands/calc.mjs
index 472d3ae8..57dce1b4 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/calc.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/calc.mjs
@@ -1,7 +1,7 @@
 import { requireDir, validateFlags } from '../args.mjs';
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
 import { computeMetric, numericBasisValues } from '../../../src/lib/calc.mjs';
-import { describeReadFailure, readJsonObject } from '../../../src/lib/read.mjs';
+import { caseFiles } from '../../../src/lib/read.mjs';
 import { writeAtomic } from '../../../src/lib/write.mjs';
 
 export const calc = {
@@ -12,12 +12,9 @@ export const calc = {
     validateFlags(flags, calc.flags);
     const runDir = requireDir(positional[1]);
     assertAgentPack(runDir);
-    const modelRes = readJsonObject(runDir, 'scenarios/model.json');
-    if (!modelRes.ok) throw new Error(describeReadFailure(/** @type {import('../../../src/lib/read.mjs').ReadFailure} */ (modelRes)));
-    const basisRes = readJsonObject(runDir, 'basis/basis.json');
-    if (!basisRes.ok) throw new Error(describeReadFailure(/** @type {import('../../../src/lib/read.mjs').ReadFailure} */ (basisRes)));
-    const model = modelRes.value;
-    const basis = basisRes.value;
+    const files = caseFiles(runDir);
+    const model = JSON.parse(files.read('scenarios/model.json'));
+    const basis = JSON.parse(files.read('basis/basis.json'));
     if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array');
     const values = numericBasisValues(basis.items);
     for (const entry of model.derived) {
diff --git b/packages/bizsim-pack/src/lib/case-export.mjs a/packages/bizsim-pack/src/lib/case-export.mjs
index 2ea12a6b..d3f9c787 100644
--- b/packages/bizsim-pack/src/lib/case-export.mjs
+++ a/packages/bizsim-pack/src/lib/case-export.mjs
@@ -9,7 +9,6 @@ import {
   writeKernelFile,
 } from './case-ops.mjs';
 import { packIdentity } from './pack-id.mjs';
-import { parseJsonObject } from './read.mjs';
 import { readState } from './state.mjs';
 import { readTar, writeTar } from './case-tar.mjs';
 
@@ -96,13 +95,9 @@ export function importCase(archiveFile, targetDir) {
       const entries = readTar(archiveFile);
       const manifestData = entries.get(MANIFEST_NAME);
       if (!manifestData) throw new Error(`archive has no ${MANIFEST_NAME}`);
-      const manifestParsed = parseJsonObject(manifestData.toString('utf8'), MANIFEST_NAME);
-      if (!manifestParsed.ok) {
-        throw new Error(`invalid case manifest: ${manifestParsed.error.message}`);
-      }
       let manifest;
       try {
-        manifest = validateManifest(manifestParsed.value);
+        manifest = validateManifest(JSON.parse(manifestData.toString('utf8')));
       } catch (error) {
         throw new Error(`invalid case manifest: ${error.message}`);
       }
@@ -121,11 +116,12 @@ export function importCase(archiveFile, targetDir) {
       if (!entries.has('state.json') || !entries.has('RUN_RECORD.md')) {
         throw new Error('archive is not a case: state.json and RUN_RECORD.md are required');
       }
-      const stateParsed = parseJsonObject(entries.get('state.json').toString('utf8'), 'state.json');
-      if (!stateParsed.ok) {
-        throw new Error(`archive state.json is not valid JSON: ${stateParsed.error.message}`);
+      let state;
+      try {
+        state = JSON.parse(entries.get('state.json').toString('utf8'));
+      } catch (error) {
+        throw new Error(`archive state.json is not valid JSON: ${error.message}`);
       }
-      const state = stateParsed.value;
       if (state.run_id !== manifest.case.run_id) {
         throw new Error(`manifest run id ${manifest.case.run_id} does not match state run id ${state.run_id}`);
       }
diff --git b/packages/bizsim-pack/src/lib/research.mjs a/packages/bizsim-pack/src/lib/research.mjs
index 8fb4a88b..092f6a40 100644
--- b/packages/bizsim-pack/src/lib/research.mjs
+++ a/packages/bizsim-pack/src/lib/research.mjs
@@ -1,6 +1,6 @@
 import { findSection, parseDocument, splitRow, tableOf } from './document.mjs';
 import { decisionRows } from './ledger.mjs';
-import { caseFiles, readJsonObject } from './read.mjs';
+import { caseFiles } from './read.mjs';
 import { writeAtomic } from './write.mjs';
 
 const PLAN_FILE = 'research/plan.json';
@@ -8,12 +8,13 @@ const RESULTS_FILE = 'research/results.json';
 const SOURCES_FILE = 'basis/sources.json';
 
 function readJson(runDir, relFile) {
-  const result = readJsonObject(runDir, relFile);
-  if (!result.ok) {
-    if (result.status === 'absent') throw new Error(`missing ${relFile}`);
-    throw new Error(`${relFile}: ${result.error?.message ?? result.status}`);
+  const files = caseFiles(runDir);
+  if (!files.exists(relFile)) throw new Error(`missing ${relFile}`);
+  try {
+    return JSON.parse(files.read(relFile));
+  } catch (error) {
+    throw new Error(`${relFile}: ${error.message}`);
   }
-  return result.value;
 }
 
 function writeJson(runDir, relFile, data) {
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`、`packages/bizsim-pack/src/lib/research.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`、`tests/cli/adversarial-matrix.e2e.mjs`
