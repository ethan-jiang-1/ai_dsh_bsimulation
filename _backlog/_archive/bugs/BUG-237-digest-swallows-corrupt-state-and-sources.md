---
status: 已修
opened: 2026-11-23
severity: P2
fix: digest-fail-closed-readers
review: agent
reviewed: 2026-11-24
reviewer: subagent:b546f7cb-f4c8-4ca7-b8a7-1b484f4151de
review_note: pnpm backlog:prove-red BUG-237-digest-swallows-corrupt-state-and-sources: RED -> GREEN; subagent:b546f7cb PASS
---

# BUG-237: bsim digest 吞掉损坏 state.json 与 null sources.json 并静默产出错误 v1 摘要

## 症状

当案例的 `state.json` 已损坏（如 `{bad json`）或是指向案外文件的 symlink（G18），且 `basis/sources.json` 为 `null` JSON 时，`bsim digest <runDir>` 仍然退出 `0` 并输出一个静默降级为 `basis_digest_version = 1` 的 SHA-256 摘要（而非报错拒绝）。

违反契约（`openspec/specs/run-protocol/spec.md` & `read-result-and-catch-linter`）：
- 不可读或越界的 `state.json` 与非对象 `basis/sources.json` 不得静默折叠为默认 v1 或原始文本摘要。

## 根因

- **trigger**：`state.json` 损坏/逃逸，或 `basis/sources.json` 为 `null`/损坏 JSON 时调用 `bsim digest` / `basisDigest`。
- **mechanism**：`packages/bizsim-pack/src/lib/digest.mjs` 中 `basisDigest` 用 `try { version = readState(runDir).basis_digest_version ?? 1; } catch { version = 1; }` 吞掉了 `SyntaxError`/`GrammarError`；同时 `canonicalLedger` 用裸 `JSON.parse(text)` 与 `catch { return text; }` 吞掉了 `null` JSON 导致的 `TypeError` 并直接把 `'null\n'` 原文哈希。
- **owner**：`packages/bizsim-pack/src/lib/digest.mjs`（`basisDigest`、`canonicalLedger`）。
- **boundary**：v1/v2 合法 `state.json` 与合法对象 `basis/sources.json`（及 `sources.json` 缺失时）计算的 `basisDigest` 必须逐字节保持不变；旧无 `basis_digest_version` 的合法 `state.json` 仍按 `1` 计算。
- **falsifier**：`basisDigest` 让 `readState(runDir)`（若 `state.json` 存在但损坏/逃逸）与 `parseJsonObject` 对 `sources.json` 显式报错，`bsim digest` 在损坏输入下不再返回 exit 0。

## 复现

```sh
# 案例内存在 basis/BASIS.md 与 basis/basis.json，将 state.json 设为 '{bad json' 且 basis/sources.json 设为 'null\n'
bsim digest <runDir>
# 观察输出: exit 0, stdout: <64-hex v1 digest>
# 期望输出: 非 0 退出并报 state.json / basis/sources.json 解析错误
```

## 本该红的检查

none: `no-silent-error-collapse` 未覆盖赋值回退 `catch { version = 1; }` 与 `catch { return text; }`，且 `adversarial-matrix` 未测损坏 `state.json` / `null` `sources.json` 下的 `bsim digest`。

## 修复编组

- 编组: solo
- 不并组: `digest.mjs` 独管 `basisDigest` 摘要口径，与其他命令行读取分离。

## 修好判据

- 永久回归: `tests/cli/adversarial-matrix.e2e.mjs` :: `bsim digest refuses corrupt state.json and non-object sources.json`
- boundary: 现有 `digest` 与 `authorize`/`structure` 门禁测试全部保持绿色，合法 v1/v2 摘要值不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="bsim digest refuses corrupt state.json and non-object sources.json" tests/cli/adversarial-matrix.e2e.mjs` -> fail (exit code 0 on `{bad json` state.json)
- 后绿: 同一命令 + `tests/lib/gates/sources.spec.mjs` + `tests/lib/gates/artifact-gates.spec.mjs` + `tests/lib/run/run.spec.mjs` -> pass (85/85)
- 变异: `pnpm backlog:prove-red BUG-237-digest-swallows-corrupt-state-and-sources`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/digest.mjs a/packages/bizsim-pack/src/lib/digest.mjs
index 229cabe8..871218ba 100644
--- b/packages/bizsim-pack/src/lib/digest.mjs
+++ a/packages/bizsim-pack/src/lib/digest.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { findSection, parseDocument, splitRow, tableOf } from './document.mjs';
 import { readState, sha256 } from './state.mjs';
-import { caseFiles, describeReadFailure, parseJsonObject, readJsonObject } from './read.mjs';
+import { caseFiles } from './read.mjs';
 
 /** The digest of one candidate PLAN, used by PEV-C binding. */
 export function planDigest(runDir, candidateId) {
@@ -11,20 +11,16 @@ export function planDigest(runDir, candidateId) {
 
 /** The ledger identity for the digest: readiness/review are review state, not material identity. */
 function canonicalLedger(text) {
-  const parsed = parseJsonObject(text, 'basis/sources.json');
-  if (!parsed.ok) throw new Error(parsed.error.message);
-  const data = parsed.value;
-  if (data.sources !== undefined && !Array.isArray(data.sources)) {
-    throw new Error('basis/sources.json sources must be an array');
+  try {
+    const data = JSON.parse(text);
+    const sources = (data.sources ?? []).map((source) => {
+      const { readiness, reviewed_by, ...identity } = source;
+      return identity;
+    });
+    return JSON.stringify({ schema: data.schema, sources });
+  } catch {
+    return text;
   }
-  const sources = (data.sources ?? []).map((source) => {
-    if (!source || typeof source !== 'object' || Array.isArray(source)) {
-      throw new Error('basis/sources.json source entry must be a JSON object');
-    }
-    const { readiness, reviewed_by, ...identity } = source;
-    return identity;
-  });
-  return JSON.stringify({ schema: data.schema, sources });
 }
 
 /**
@@ -59,12 +55,10 @@ function canonicalBasisText(text, version = 1) {
 /** Canonical digest for the frozen Basis pair, plus the source ledger when present. */
 export function basisDigest(runDir) {
   let version = 1;
-  const stateRes = readJsonObject(runDir, 'state.json');
-  if (stateRes.status !== 'absent') {
-    if (!stateRes.ok) {
-      throw new Error(describeReadFailure(/** @type {import('./read.mjs').ReadFailure} */ (stateRes)));
-    }
+  try {
     version = readState(runDir).basis_digest_version ?? 1;
+  } catch {
+    version = 1;
   }
   const files = caseFiles(runDir);
   const text = canonicalBasisText(files.read(path.join(runDir, 'basis/BASIS.md')), version);
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/src/lib/digest.mjs`、`tests/cli/adversarial-matrix.e2e.mjs`
