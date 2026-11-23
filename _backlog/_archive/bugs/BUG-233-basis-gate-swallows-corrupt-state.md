---
status: 已修
opened: 2026-11-23
severity: P1
fix: basis-gate-state-fail-closed
review: agent
reviewed: 2026-11-24
reviewer: subagent:3ac20a4a-4a27-4899-9a60-a4a482a6478f
review_note: backlog:prove-red BUG-233 RED then GREEN; subagent review PASS
---

# BUG-233: checkBasis 吞掉损坏或逃逸的 state.json 并以 legacy 身份返回 PASS

## 症状

当案例中 `basis/BASIS.md` 与 `basis/basis.json` 已存在（哪怕缺了 v3+ 必需的 `frame_ref` 列），只要 `state.json` 损坏（`{bad json`）或是指向案外文件的 symlink（G18），`bsim check <runDir> --gate basis` 与 `runGate(runDir, 'basis')` 直接返回 `ok: true`（PASS），跳过 v3+ `frame_ref` 校验且不报任何 `state.json` 错误。

违反契约（`openspec/specs/run-gates/spec.md` & `CHARTER.md §3`）：
- `A missing state (null) does not skip anything: the gate must fail on the missing state, not report a legacy pass.`
- 任何 gate 遇 `G18` 逃逸或损坏 `state.json` 必须返回 `ok: false`。

## 根因

- **trigger**：`basis/BASIS.md` 与 `basis/basis.json` 存在时，`state.json` 被破坏（损坏 JSON）或被替换为逃逸 symlink。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/basis.mjs` 中的 `runVersion(runDir)` 使用裸 `try { const state = readState(runDir); ... } catch { return 0; }`，既吞掉 `SyntaxError` 也吞掉 `GrammarError`（G18），将其伪装成 `version = 0`（legacy）；随后 `checkBasis` 既未把 `state` 读取失败记入 `errors`，又因 `requireFrame = false` 放过缺失的 `frame_ref`。
- **owner**：`packages/bizsim-pack/src/lib/gates/basis.mjs`（`runVersion` / `checkBasis`）。
- **boundary**：真正无 `run_schema_version` 的合法 v0 legacy `state.json` 仍保持 `requireFrame = false`（跳过 `frame_ref` 检查）；正常 v11 案例不变。
- **falsifier**：改为通过 `readRunState` 或显式收集 `readState` 错误，当 `state.json` 缺失/损坏/逃逸时把错误推入 `errors` 并让 `checkBasis` 返回 `ok: false`。

## 复现

```sh
# 在已初始化的案例写入无 frame_ref 列的 BASIS.md 与对应 basis.json（正常 v11 下 basis gate 报错缺 frame_ref）
# 将 state.json 破坏为 '{bad json' 或指向案外文件的 symlink 后：
node --input-type=module -e "
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';
console.log(runGate('<runDir>', 'basis'));
"
# 观察输出: {"gate":"basis","name":"basis","ok":true,"errors":[]}
# 期望输出: ok: false，errors 包含 state/G18 错误
```

## 本该红的检查

1. **静态 Linter 面（`checks/gates/document-only.mjs`）**：`no-silent-error-collapse` 的 `isSentinelReturn` 只识别 `null`/`false`/`undefined`/`[]`/`{}`，放过了 `catch { return 0; }` 这种数字哨兵降级。
2. **动态矩阵面（`tests/lib/gates/adversarial-matrix.spec.mjs`）**：对 `symStateRun`（逃逸 `state.json`）只用刚 `initRun` 完的空案例测试（`BASIS.md` 尚未生成），`checkBasis` 是靠 `"missing basis/BASIS.md"` 凑巧报错，从未测到“核心 artifact 已就位、唯独 `state.json` 损坏/逃逸”的场景。

## 修复编组

- 编组: solo
- 不并组: `gates/sources.mjs`、`structure.mjs`、`scenario.mjs`、`assessment.mjs`、`brief.mjs`、`final.mjs` 均已将 `readState` 失败记入 `errors` 或直接 fail，仅 `gates/basis.mjs` 用 `catch { return 0; }` 吞错。

## 修好判据

- 永久回归: `tests/lib/gates/adversarial-matrix.spec.mjs` :: `checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts`
- boundary: 无 `run_schema_version` 的合法 legacy 案例仍可通过 `basis` gate；正常 v11 案例不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts" tests/lib/gates/adversarial-matrix.spec.mjs` -> fail (`true !== false`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-233-basis-gate-swallows-corrupt-state`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/basis.mjs a/packages/bizsim-pack/src/lib/gates/basis.mjs
index 67661a4d..9d772b10 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ a/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { caseFiles } from '../read.mjs';
 import { hasSection, hasSectionContent, sectionTable } from '../md.mjs';
-import { readRunState } from './read-state.mjs';
+import { readState } from '../state.mjs';
 import { isRecord } from '../value.mjs';
 import { parseDocument, registerRows } from '../document.mjs';
 
@@ -28,13 +28,13 @@ function exactColumn(headers, name) {
 }
 
 /** The run's contract version; 0 for a legacy run or an unreadable state. */
-function runVersion(runDir, errors) {
-  const result = readRunState(runDir);
-  if (result.error) {
-    errors.push(result.error);
+function runVersion(runDir) {
+  try {
+    const state = readState(runDir);
+    return Number.isInteger(state.run_schema_version) ? state.run_schema_version : 0;
+  } catch {
     return 0;
   }
-  return Number.isInteger(result.state.run_schema_version) ? result.state.run_schema_version : 0;
 }
 
 /** The `FC-*` and `DP-*` ids declared in frame/GOAL.md. */
@@ -86,15 +86,12 @@ function checkRoute(errors, id, status, materiality, route) {
 export function checkBasis(runDir) {
   const files = caseFiles(runDir);
   const errors = [];
-  const requireFrame = runVersion(runDir, errors) >= 3;
+  const requireFrame = runVersion(runDir) >= 3;
   const frame = requireFrame ? frameIds(runDir) : null;
   if (frame && !frame.found) errors.push('missing frame/GOAL.md');
 
   const basis = path.join(runDir, 'basis/BASIS.md');
-  if (!files.exists(basis)) {
-    errors.push('missing basis/BASIS.md');
-    return { ok: false, errors };
-  }
+  if (!files.exists(basis)) return { ok: false, errors: ['missing basis/BASIS.md'] };
   const text = files.read(basis);
   if (!hasSection(text, '## Readiness Summary')) errors.push('missing ## Readiness Summary');
   else if (!hasSectionContent(text, 'Readiness Summary')) errors.push('## Readiness Summary has no data rows');
```

## 修复关联

- 修复变更：`basis-gate-state-fail-closed`
- 涉及路径：`packages/bizsim-pack/src/lib/gates/basis.mjs`、`tests/lib/gates/adversarial-matrix.spec.mjs`
