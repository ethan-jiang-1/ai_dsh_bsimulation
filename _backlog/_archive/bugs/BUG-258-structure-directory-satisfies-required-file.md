---
status: 已修
opened: 2026-11-24
severity: P1
fix: regular-file-existence
review: agent
reviewed: 2026-11-24
reviewer: subagent:d05cfe37-c5d7-461a-8b8f-31ed3031b7a3
review_note: backlog:prove-red BUG-258 RED then GREEN; reviewer d05cfe37 CHANGES-REQUIRED then APPROVE after the classifier was narrowed to fs errors (code+syscall), kind gained unreadable, the stale catch was removed, and pendingHitl's due/route reads were guarded; 100/100 twice
---

# BUG-258: structure-directory-satisfies-required-file

## 症状

`structure` 门禁的"必需文件存在"循环用的是 `files.exists()`（`fs.existsSync`），它对**目录**同样返回 true。把案例里任何一个必需路径换成同名空目录，门禁照样 `PASS`：

| 被替换成空目录的路径 | `runGate(runDir, 'structure')` |
|---|---|
| `RUN.md` | **PASS** |
| `journal.md` | **PASS** |
| `logs/checks.md` | **PASS** |
| `human/FEEDBACK.md` | **PASS** |
| `decisions/DECISIONS.md` | **PASS** |
| `README.md` | **PASS** |
| `bin/bsim` | **PASS** |
| `CURRENT.md` | FAIL（`gate crashed: EISDIR`，路径不同）|
| `input/BP.md` | FAIL（`gate crashed: EISDIR`，路径不同）|

违反 `openspec/specs/run-gates/spec.md` 的 structure 必需文件契约，以及仓库既有的"一个可渲染的案例 = 常规文件"谓词：`packages/bizsim-pack/src/lib/read.mjs` 的 `finalFile()` 文档字符串写着 "A symlinked parent or leaf fails G18; **a directory is present but not a file**"，`packages/bizsim-pack/src/lib/gates/final.mjs` 据此报 `deliverables/FINAL.md is not a regular file inside the case`。`structure` 的必需文件循环没有采用同一个谓词。

## 根因

- **trigger**：案例里某个 `V8_BASE`/`LEGACY_REQUIRED`/`v8Required()` 列出的相对路径被替换为同名目录（磁盘损坏、错误的 `mkdir`、手工折腾、解包错误都会产生）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/structure.mjs` 的 `for (const rel of required) { if (!files.exists(path.join(runDir, rel))) errors.push(...) }` 只用 `caseFiles().exists()`，而 `packages/bizsim-pack/src/lib/read.mjs` 的 `exists()` 直接是 `fs.existsSync(contained(target))`，对目录返回 true；门禁因此把"这里有个目录"当作"这个文件在"。两个消费该路径的走向随后分叉：`CURRENT.md`/`input/BP.md` 在后续 `files.read` 处抛 `EISDIR`（表现为 `gate crashed`），其余七个路径压根没有被再次读取，于是门禁安静地通过。
- **owner**：`packages/bizsim-pack/src/lib/gates/structure.mjs`（`checkStructure` 的必需文件循环）。
- **boundary**：所有路径都是常规文件时结论不变；symlink 逃逸继续 G18；`deliverables/FINAL.md` 的既有 `isFile` 语义（`finalFile`）不变；legacy 案例的 `LEGACY_REQUIRED` 集合不变；`bsim advance`/`bsim status` 的其它行为不变。
- **falsifier**：把循环改成"存在且 `isFile()`"（复用 `finalFile` 的模式：`lstat` + `isFile`，目录/符号链接/其它类型各自给出具名错误），上述七个替换全部变成 `ok: false` 且错误名对应路径；正常案例仍 PASS。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, writeFrame, bsim } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const mk = () => {
  const d = initViaCli('quick_review');
  writeFrame(d);
  bsim(['decide', d, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']);
  return d;
};
console.log('baseline:', runGate(mk(), 'structure').ok ? 'PASS' : 'FAIL');
for (const rel of ['RUN.md', 'journal.md', 'logs/checks.md', 'human/FEEDBACK.md', 'decisions/DECISIONS.md', 'README.md', 'bin/bsim']) {
  const d = mk();
  const p = path.join(d, rel);
  fs.rmSync(p);
  fs.mkdirSync(p, { recursive: true });
  const r = runGate(d, 'structure');
  console.log(`${rel.padEnd(24)} replaced by an empty dir ->`, r.ok ? 'PASS  <-- bug' : 'FAIL');
}
EOF
```

实际观察：七个路径全部输出 `PASS  <-- bug`；`CURRENT.md`/`input/BP.md` 输出 `FAIL` 但原因是 `gate crashed: EISDIR`（原始 fs 错误，不是具名的"不是常规文件"）。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/lib/gates/gates.spec.mjs` 覆盖了"缺失文件"与"`FINAL.md` 不是常规文件"，但没有一条用例把**任一必需路径**替换成目录，因此"目录也算存在"这条从 `fs.existsSync` 继承来的语义从未被断言过；`tests/lib/gates/adversarial-matrix.spec.mjs` 的混沌向量只放了损坏 JSON 与 symlink，没有放 EISDIR。

## 修复编组

- 编组: cluster
- 共同契约: 案例工件的"存在"必须是"常规文件存在"；目录、符号链接、其它类型必须各自具名失败，且所有读取方不得把它们当作已存在。
- 同组: `BUG-258`, `BUG-269`（primary: `BUG-258`）
- 不并组: `BUG-268`: different contract (export 排除集)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `structure fails when a required path is a directory instead of a regular file`
- boundary: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/gates/gates.spec.mjs`、`tests/cli/lifecycle.e2e.mjs` 保持绿色；`CURRENT.md`/`input/BP.md` 为目录时的错误从 `gate crashed: EISDIR` 变成具名错误。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="structure fails when a required path is a directory instead of a regular file" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-258-structure-directory-satisfies-required-file`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.mjs a/packages/bizsim-pack/src/lib/gates/structure.mjs
index 18fc56e2..fa3b458c 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ a/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -152,19 +152,9 @@ export function checkStructure(runDir) {
   }
   const v8 = Boolean(state && Number.isInteger(state.run_schema_version) && state.run_schema_version >= 8);
   const required = v8 ? v8Required(state) : LEGACY_REQUIRED;
-  // "Exists" must mean "is a regular file": a directory (or another entry type)
-  // at a required path would either crash the next read or silently pass.
-  const wrongType = [];
   for (const rel of required) {
-    const kind = files.kind(path.join(runDir, rel));
-    if (kind === 'missing') errors.push(`missing ${rel}`);
-    else if (kind !== 'file') {
-      wrongType.push(rel);
-      const label = kind === 'dir' ? 'a directory' : kind === 'unreadable' ? 'unreadable' : 'a non-file entry';
-      errors.push(`${rel} is ${label}, not a regular file`);
-    }
+    if (!files.exists(path.join(runDir, rel))) errors.push(`missing ${rel}`);
   }
-  if (wrongType.length > 0) return { ok: false, errors };
   if (state) {
     // The record is compared even when the state lost its version: a record that
     // declares one is evidence against reading the run as legacy.
diff --git b/packages/bizsim-pack/src/lib/read.mjs a/packages/bizsim-pack/src/lib/read.mjs
index 4441ed41..947d8302 100644
--- b/packages/bizsim-pack/src/lib/read.mjs
+++ a/packages/bizsim-pack/src/lib/read.mjs
@@ -136,25 +124,6 @@ export function caseFiles(runDir) {
     read(target) {
       return fs.readFileSync(contained(target), 'utf8');
     },
-    /**
-     * The entry kind of a contained path: `file`, `dir`, `other`, or `missing`.
-     * A gate that requires a *regular file* asks this, not `exists`: a directory
-     * exists but is not the artifact.
-     */
-    kind(target) {
-      const resolved = contained(target);
-      let stat = null;
-      try {
-        stat = fs.lstatSync(resolved);
-      } catch (error) {
-        if (isMissingFsError(error)) return 'missing';
-        if (error?.syscall) return 'unreadable';
-        throw error;
-      }
-      if (stat.isFile()) return 'file';
-      if (stat.isDirectory()) return 'dir';
-      return 'other';
-    },
     stat(target) {
       const resolved = contained(target);
       try {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/structure.mjs`（`checkStructure` 必需文件循环）
- `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles().exists`/`stat`、`finalFile` 的正确谓词）
- `packages/bizsim-pack/src/lib/gates/final.mjs`（同一谓词的既有实现）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `artifact-presence-regular-file`）
