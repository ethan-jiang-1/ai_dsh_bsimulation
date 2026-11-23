---
status: 已修
opened: 2026-11-23
severity: P2
fix: manual-drift-unreadable-class
review: agent
reviewed: 2026-11-24
reviewer: subagent:464d952a-1f26-41fe-919e-f72cc42c04f5
review_note: pnpm backlog:prove-red BUG-242-manual-drift-reports-unreadable-as-missing: RED -> GREEN; subagent:464d952a PASS
---

# BUG-242: manual-drift-reports-unreadable-as-missing

## 症状

当 case 中的手册文件（如 `AGENTS.md`、`NODES.md`、`method-library.md`、`question-patterns.md` 或 `reference/*`）因权限不可读（`EACCES`，例如 `chmod 000`）或被替换为目录（`EISDIR`）时，`manualDrift` 与 `describeManualDrift` 将其错误归类为 `missing` 而 `unreadable` 为空；此外当 `reference/PHASES.md` 不可读（非 `GrammarError`）时，`manualDrift` 还会直接跳过所有 `reference/*` 文件的漂移检查。这违反 `openspec/specs/run-gates/spec.md#L661-L665`（"the file is reported unreadable, not missing"）以及 `manual.mjs` 自身契约注释（不可读文件必须归入 `unreadable` 而非误导用户去拷贝一个已存在的文件）。

实测输出：
- `fs.chmodSync(path.join(runDir, 'AGENTS.md'), 0o000)` 后：
  - `manualDrift(runDir)` -> `{ stale: [], missing: [ 'AGENTS.md' ], unreadable: [] }`
  - `describeManualDrift(runDir)` -> `run manual does not match the pack (missing AGENTS.md); compare packages/bizsim-pack/scaffold before trusting this run`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: run 目录内 `AGENTS.md` 等手册或 `reference/*` 文件存在，但权限不可读（`EACCES`）或是目录（`EISDIR`）。
- **mechanism**: `packages/bizsim-pack/src/lib/manual.mjs` 中的 `runText(target)` 捕获异常后只识别 `if (error instanceof GrammarError) return { unreadable: target };`，随后紧接一句 `return null;` 把 `EACCES` / `EISDIR`（以及任何其他非 `GrammarError` 读错）都折叠成与文件不存在相同的 `null`。同时因为 `catch` 块里有一条 `if` 分支，也绕过了 `checks/gates/document-only.mjs` 的 `no-silent-error-collapse` 检查。且外层第 70 行 `if (runText(path.join(runDir, 'reference/PHASES.md')) !== null)` 把 `reference/PHASES.md` 的 `EACCES`/`EISDIR` 当成“旧版不存在 `reference/`”，静默跳过整个 `reference/` 检查。
- **owner**: `packages/bizsim-pack/src/lib/manual.mjs` 中的 `manualDrift` / `runText`。
- **boundary**: 文件真实不存在（`ENOENT`）时仍必须归入 `missing`；早于 `reference/PHASES.md` 的旧 run 在 `reference/PHASES.md` 确实不存在（`null`）时仍不检查 `reference/`；`GrammarError`（越界 symlink）继续归入 `unreadable`。
- **falsifier**: 在 `runText` 中对 `ENOENT`（`files.exists(target)` 为 false）返回 `null`，对 `GrammarError`、`EACCES`、`EISDIR`、`ENOTDIR` 返回 `{ unreadable: target }`（未知异常上抛），再跑同一 repro 时 `manualDrift(runDir)` 返回 `{ stale: [], missing: [], unreadable: ['AGENTS.md'] }`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { manualDrift, describeManualDrift } from './packages/bizsim-pack/src/lib/manual.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug242-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  fs.chmodSync(path.join(runDir, 'AGENTS.md'), 0o000);
  console.log(manualDrift(runDir));
  console.log(describeManualDrift(runDir));
  fs.chmodSync(path.join(runDir, 'AGENTS.md'), 0o600);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`manualDrift` 输出 `{ stale: [], missing: [ 'AGENTS.md' ], unreadable: [] }`，`describeManualDrift` 输出 `missing AGENTS.md`。

## 本该红的检查

- **静态领域门禁 / 执行面**：`checks/gates/document-only.mjs` 的 `no-silent-error-collapse` 仅匹配只做 `return null` 的简单 `catch` 块，而 `runText` 的 `catch` 块先判 `if (error instanceof GrammarError)` 后 `return null` 绕过了静态检查；且现有测试未对 `AGENTS.md` / `reference/` 注入 `EACCES` / `EISDIR`。

## 修复编组

- 编组: solo
- 不并组: BUG-230: different module/contract (`cockpit/cases.mjs` workspace scan)

## 修好判据

- 永久回归: `tests/lib/run/run.spec.mjs` :: `manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing`
- boundary: 真实缺失仍入 `missing`，老 run 缺失 `reference/PHASES.md` 仍跳过 `reference/*`，正常手册对比结果不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing" tests/lib/run/run.spec.mjs` -> fail (`EACCES manual must be unreadable`)
- 后绿: `node --test tests/lib/run/run.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/gates.spec.mjs` -> pass (75/75)
- 变异: `pnpm backlog:prove-red BUG-242-manual-drift-reports-unreadable-as-missing`

```diff
diff --git b/packages/bizsim-pack/src/lib/manual.mjs a/packages/bizsim-pack/src/lib/manual.mjs
index 5b8ab006..5b981195 100644
--- b/packages/bizsim-pack/src/lib/manual.mjs
+++ a/packages/bizsim-pack/src/lib/manual.mjs
@@ -1,7 +1,8 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { packRoot } from './paths.mjs';
-import { readTextResult } from './read.mjs';
+import { GrammarError } from './document.mjs';
+import { caseFiles } from './read.mjs';
 
 /** The four root run-facing docs `bsim init` copies into a bundle. */
 const MANUAL_FILES = ['AGENTS.md', 'NODES.md', 'method-library.md', 'question-patterns.md'];
@@ -26,24 +27,6 @@ export function referenceFiles(root = packRoot()) {
   return names.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
 }
 
-/**
- * Compare one contained manual copy against its pack template; only `ENOENT`/
- * `ENOTDIR` (`absent`) classifies as missing, while containment escapes, `EACCES`,
- * and `EISDIR` classify as unreadable.
- */
-function compareManualFile(runDir, rel, packFile, { stale, missing, unreadable }) {
-  const result = readTextResult(runDir, rel);
-  if (!result.ok) {
-    if (result.status === 'absent') missing.push(rel);
-    else unreadable.push(rel);
-    return;
-  }
-  // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
-  if (!fs.existsSync(packFile)) return;
-  // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
-  if (result.value !== fs.readFileSync(packFile, 'utf8')) stale.push(rel);
-}
-
 /**
  * Compare a run's copied manual with the current pack. A run is a snapshot:
  * the copy is allowed to age, but an agent must not trust it silently. A run
@@ -54,17 +37,56 @@ export function manualDrift(runDir) {
   const stale = [];
   const missing = [];
   const unreadable = [];
-  const buckets = { stale, missing, unreadable };
+  const files = caseFiles(runDir);
+  /**
+   * A manual that resolves outside the case is a containment failure, not an
+   * absent copy; the warning names it instead of telling the human to copy a
+   * file that exists.
+   */
+  const runText = (target) => {
+    try {
+      return files.exists(target) ? files.read(target) : null;
+    } catch (error) {
+      if (error instanceof GrammarError) return { unreadable: target };
+      return null;
+    }
+  };
   for (const name of MANUAL_FILES) {
-    compareManualFile(runDir, name, path.join(packRoot(), 'scaffold', name), buckets);
+    const text = runText(path.join(runDir, name));
+    if (text === null) {
+      missing.push(name);
+      continue;
+    }
+    if (typeof text === 'object' && text.unreadable) {
+      unreadable.push(name);
+      continue;
+    }
+    const packFile = path.join(packRoot(), 'scaffold', name);
+    // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
+    if (!fs.existsSync(packFile)) continue;
+    // bizsim-lint-allow no-raw-case-fs: reads shipped manual template under packRoot()
+    if (text !== fs.readFileSync(packFile, 'utf8')) stale.push(name);
   }
-  if (readTextResult(runDir, 'reference/PHASES.md').status !== 'absent') {
+  if (runText(path.join(runDir, 'reference/PHASES.md')) !== null) {
     for (const name of referenceFiles()) {
       const rel = `reference/${name}`;
-      compareManualFile(runDir, rel, path.join(packRoot(), 'scaffold/templates/run', rel), buckets);
+      const text = runText(path.join(runDir, rel));
+      if (text === null) {
+        missing.push(rel);
+        continue;
+      }
+      if (typeof text === 'object' && text.unreadable) {
+        unreadable.push(rel);
+        continue;
+      }
+      const packFile = path.join(packRoot(), 'scaffold/templates/run', rel);
+      // bizsim-lint-allow no-raw-case-fs: reads shipped reference template under packRoot()
+      if (!fs.existsSync(packFile)) continue;
+      // bizsim-lint-allow no-raw-case-fs: reads shipped reference template under packRoot()
+      if (text !== fs.readFileSync(packFile, 'utf8')) stale.push(rel);
     }
   }
-  return buckets;
+  return { stale, missing, unreadable };
 }
 
 /** One actionable line, or null when the run manual is current. */
```

## 修复关联

- `packages/bizsim-pack/src/lib/manual.mjs` (`manualDrift`, `describeManualDrift`)
- `checks/gates/document-only.mjs` (`no-silent-error-collapse`)
