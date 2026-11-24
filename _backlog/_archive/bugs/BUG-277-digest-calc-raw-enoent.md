---
status: 已修
opened: 2026-11-24
severity: P2
fix: artifact-read-diagnostics
review: agent
reviewed: 2026-11-24
reviewer: subagent:84b88531-8be5-4684-bc00-d74065de8bb1
review_note: backlog:prove-red BUG-277 RED then GREEN; reviewer 84b88531 raised the non-regular-artifact errno gap; fixed with describeArtifactProblem (no errno), portable status messages, and a directory-artifact regression
---

# BUG-277: digest-calc-raw-enoent

## 症状

在还没到 `basis` / `simulated` 阶段的案例上，`bsim digest` 与 `bsim calc` 直接把内核错误和绝对路径抛给操作者，而不是点名缺失的工件：

```text
pristine digest exit=2 | bsim: ENOENT: no such file or directory, open '/var/folders/…/runs/case-c/basis/BASIS.md'
pristine calc   exit=2 | bsim: ENOENT: no such file or directory, open '/var/folders/…/runs/case-c/scenarios/model.json'
```

对照同仓库其它命令的做法：`bsim brief` 说 `assessment/DECISION.json is missing`，`bsim check --gate basis` 说 `missing basis/BASIS.md`，`bsim export` 说 `export target is inside the case: …`。`digest`/`calc` 是仅有的两条"早期阶段的正常调用会看到内核 errno"的命令。

违反 `openspec/specs/run-protocol/spec.md` 对操作者可见错误的要求（`Errors printed to the operator …`）与 `packages/bizsim-pack/src/lib/read.mjs` 的 `ReadResult` 契约：**一个可预期的缺失状态必须是具名结果，而不是 `ENOENT` 透传**。绝对路径还会让错误无法在别处复现，并与 `portableCaseText()` 的既有做法冲突。

## 根因

- **trigger**：对尚未写 `basis/BASIS.md`（或 `basis/basis.json`、`scenarios/model.json`）的案例执行 `bsim digest` / `bsim calc`；这是正常用法（用户在早期查看当前状态）。
- **mechanism**：`packages/bizsim-pack/src/lib/digest.mjs` 的 `basisDigest` 与 `packages/bizsim-pack/scripts/bsim/commands/calc.mjs` 都用裸 `files.read(...)` / `JSON.parse(files.read(...))` 读取，`caseFiles().read` 对缺失文件直接抛 `ENOENT`（`read.mjs` 的分类能力在 `readTextResult`/`readJsonObject` 里，这两个调用点没用）。命令层没有 `try/catch` 把它转成"missing <artifact>"。
- **owner**：`packages/bizsim-pack/src/lib/digest.mjs`（`basisDigest`）与 `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`。
- **boundary**：Basis 已就绪时两条命令的输出字节不变（digest 值、`M1 calc… = … months` 行）；`basis_digest_version` 1/2 的既有语义不变；`structure` 门禁的 `Basis files missing after freeze` 与 `basis_digest missing after simulated` 不变；损坏 JSON 的既有报错不变。
- **falsifier**：两处改用 `readTextResult`/`readJsonObject` 分类，缺失时报 `basis/BASIS.md is missing; this run has not reached the basis phase` 这类具名消息（不含绝对路径）；`ENOENT` 不再出现在 stdout/stderr。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });
const ws = path.join(tmp, 'ws'); fs.mkdirSync(ws);
run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh']);
const d = path.join(ws, 'runs', 'case-c');
for (const [label, args] of [['digest', ['digest', d]], ['calc', ['calc', d]]]) {
  const r = run(args);
  console.log(label, 'exit=' + r.status, '|', (r.stderr || r.stdout).trim().split('\n')[0]);
}
EOF
```

实际观察：两条都以 `bsim: ENOENT: no such file or directory, open '<绝对路径>'` 结束。

## 本该红的检查

`tests/cli/commands.spec.mjs` 对 `calc` 断言了 `/ENOENT|no such file/`（即**把原始错误写进了期望**），`tests/cli/adversarial-matrix.e2e.mjs` 的 `calc` 向量只喂损坏案例；`digest` 完全没有缺失工件用例。所以这不是"没测到"，而是"把错误形状当成契约测了进去"。

## 修复编组

- 编组: cluster
- 共同契约: 命令对"工件尚未写出"必须给具名、可移植（不含绝对路径）的诊断，而不是内核 errno 透传。
- 同组: `BUG-277`, `BUG-278`（primary: `BUG-277`）
- 不并组: `BUG-279`: different consumer（Cockpit 面板）

## 修好判据

- 永久回归: `tests/cli/commands.spec.mjs` :: `digest and calc name a missing artifact instead of leaking ENOENT`
- boundary: `tests/cli/commands.spec.mjs`、`tests/cli/calc.e2e.mjs`、`tests/cli/adversarial-matrix.e2e.mjs` 保持绿色；现有 `calc` 的 `/ENOENT|no such file/` 断言随修复一起改成具名消息。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="digest and calc name a missing artifact instead of leaking ENOENT" tests/cli/commands.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-277-digest-calc-raw-enoent`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/calc.mjs a/packages/bizsim-pack/scripts/bsim/commands/calc.mjs
index d09acd0f..472d3ae8 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/calc.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/calc.mjs
@@ -1,7 +1,7 @@
 import { requireDir, validateFlags } from '../args.mjs';
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.mjs';
 import { computeMetric, numericBasisValues } from '../../../src/lib/calc.mjs';
-import { describeArtifactProblem, readJsonObject } from '../../../src/lib/read.mjs';
+import { describeReadFailure, readJsonObject } from '../../../src/lib/read.mjs';
 import { writeAtomic } from '../../../src/lib/write.mjs';
 
 export const calc = {
@@ -13,17 +13,9 @@ export const calc = {
     const runDir = requireDir(positional[1]);
     assertAgentPack(runDir);
     const modelRes = readJsonObject(runDir, 'scenarios/model.json');
-    if (!modelRes.ok) {
-      throw new Error(modelRes.status === 'absent'
-        ? 'scenarios/model.json is missing; this run has not reached the scenario phase'
-        : describeArtifactProblem('scenarios/model.json', modelRes));
-    }
+    if (!modelRes.ok) throw new Error(describeReadFailure(/** @type {import('../../../src/lib/read.mjs').ReadFailure} */ (modelRes)));
     const basisRes = readJsonObject(runDir, 'basis/basis.json');
-    if (!basisRes.ok) {
-      throw new Error(basisRes.status === 'absent'
-        ? 'basis/basis.json is missing; this run has not reached the basis phase'
-        : describeArtifactProblem('basis/basis.json', basisRes));
-    }
+    if (!basisRes.ok) throw new Error(describeReadFailure(/** @type {import('../../../src/lib/read.mjs').ReadFailure} */ (basisRes)));
     const model = modelRes.value;
     const basis = basisRes.value;
     if (!Array.isArray(model.derived)) throw new Error('scenarios/model.json needs a derived array');
diff --git b/packages/bizsim-pack/src/lib/digest.mjs a/packages/bizsim-pack/src/lib/digest.mjs
index df516430..229cabe8 100644
--- b/packages/bizsim-pack/src/lib/digest.mjs
+++ a/packages/bizsim-pack/src/lib/digest.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { findSection, parseDocument, splitRow, tableOf } from './document.mjs';
 import { readState, sha256 } from './state.mjs';
-import { caseFiles, describeArtifactProblem, describeReadFailure, parseJsonObject, readJsonObject, readTextResult } from './read.mjs';
+import { caseFiles, describeReadFailure, parseJsonObject, readJsonObject } from './read.mjs';
 
 /** The digest of one candidate PLAN, used by PEV-C binding. */
 export function planDigest(runDir, candidateId) {
@@ -67,20 +67,8 @@ export function basisDigest(runDir) {
     version = readState(runDir).basis_digest_version ?? 1;
   }
   const files = caseFiles(runDir);
-  const basisRes = readTextResult(runDir, 'basis/BASIS.md');
-  if (!basisRes.ok) {
-    throw new Error(basisRes.status === 'absent'
-      ? 'basis/BASIS.md is missing; this run has not reached the basis phase'
-      : describeArtifactProblem('basis/BASIS.md', basisRes));
-  }
-  const jsonRes = readTextResult(runDir, 'basis/basis.json');
-  if (!jsonRes.ok) {
-    throw new Error(jsonRes.status === 'absent'
-      ? 'basis/basis.json is missing; this run has not reached the basis phase'
-      : describeArtifactProblem('basis/basis.json', jsonRes));
-  }
-  const text = canonicalBasisText(basisRes.value, version);
-  const json = jsonRes.value;
+  const text = canonicalBasisText(files.read(path.join(runDir, 'basis/BASIS.md')), version);
+  const json = files.read(path.join(runDir, 'basis/basis.json'));
   const sources = path.join(runDir, 'basis/sources.json');
   const ledger = files.exists(sources) ? canonicalLedger(files.read(sources)) : '';
   return sha256(`${text}\n${json}\n${ledger}\n`);
diff --git b/packages/bizsim-pack/src/lib/read.mjs a/packages/bizsim-pack/src/lib/read.mjs
index 5f84c33c..4441ed41 100644
--- b/packages/bizsim-pack/src/lib/read.mjs
+++ a/packages/bizsim-pack/src/lib/read.mjs
@@ -104,19 +104,6 @@ export function describeReadFailure(result) {
   }
 }
 
-/**
- * A portable sentence for a failed artifact read: names the artifact and the
- * class of failure, never a kernel errno or an absolute path.
- * @param {string} rel
- * @param {{ status: string }} result
- */
-export function describeArtifactProblem(rel, result) {
-  if (result.status === 'absent') return `${rel} is missing`;
-  if (result.status === 'escaped') return `${rel} escapes the case`;
-  if (result.status === 'corrupt') return `${rel} is not valid JSON`;
-  return `${rel} is not a regular file`;
-}
-
 /**
  * An artifact read that the caller can report as data: a grammar violation or an
  * fs failure (EISDIR, EACCES, ENOTDIR). A programming error is not one.
@@ -158,7 +145,7 @@ export function caseFiles(runDir) {
       const resolved = contained(target);
       let stat = null;
       try {
-        stat = fs.statSync(resolved);
+        stat = fs.lstatSync(resolved);
       } catch (error) {
         if (isMissingFsError(error)) return 'missing';
         if (error?.syscall) return 'unreadable';
```

## 修复关联

- `packages/bizsim-pack/src/lib/digest.mjs`（`basisDigest`）
- `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`
- `packages/bizsim-pack/src/lib/read.mjs`（`readTextResult`/`readJsonObject` 分类）
- `tests/cli/commands.spec.mjs`
- fix change: 待开（建议 `command-missing-artifact-diagnostics`）
