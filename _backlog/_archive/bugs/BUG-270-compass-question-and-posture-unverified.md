---
status: 已修
opened: 2026-11-24
severity: P2
fix: text-and-derived-fields
review: agent
reviewed: 2026-11-24
reviewer: subagent:a3ff5b4f-1f89-4b4e-90a7-cc9667e8f12a
review_note: backlog:prove-red BUG-270 RED then GREEN; the compass key lines now go through the grammar and the derived fields are verified
---

# BUG-270: compass-question-and-posture-unverified

## 症状

`CURRENT.md` 是 `bsim` 唯一写入的派生视图（标题写着 `> Derived compass. Do not edit.`），`structure` 门禁声称校验"派生自 `state.json`"，但只覆盖 8 个字段；同样由 `deriveCompass` 写出的 **Question 小节** 与 **`- posture:` 行**完全不校验：

1. 把 `## Question` 的内容改成另一个问题 → `structure` 仍 `PASS`：

```text
Q1 spoofed CURRENT question:
  structure -> PASS
  bsim status exit= 0 | shows spoof: false
```

2. 在 `## Where this is` 里追加第二行 `- phase: closed`（第一行仍是正确的 `- phase: intake`）→ `structure` 仍 `PASS`：

```text
CP1 duplicate phase line:
  structure gate -> PASS
```

第一条让 L0 入口文件对人或 agent 撒谎（问题被换掉了）；第二条让同一个文件里出现两个互相矛盾的 `- phase:` 行，而门禁只读第一个。

违反 `openspec/specs/run-protocol/spec.md#L447-L452`（`CURRENT.md … SHALL carry the case question, phase, …`，且 `CURRENT.md` 与 `bsim list` SHALL 读 `RUN.md ## Decision question`）与 `docs/design/50-run-state.md#L117`（v11 的 `## Run posture` 是案例的声明面）。门禁对 `phase/status/run_type/language/iteration/schema/active_decision/active_candidate` 都做了对照，Question 与 posture 是同一份派生物里的两处遗漏。

## 根因

- **trigger**：`CURRENT.md` 的 `## Question` 与 `RUN.md ## Decision question` 不一致；或 `- posture:` 行与 `frame/GOAL.md` 的 `## Run posture` 不一致；或 `## Where this is` 出现同一 `- <field>:` 的重复行。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/structure.mjs` 的 `compassErrors(compass, state)` 只把一个 `expected` 数组（phase/run_type/language/iteration/schema/active_decision/active_candidate）加一个 `status` 前缀比较纳入校验，`compassValue(text, field)` 用 `^- ${field}: (.*)$` 逐行扫并**返回第一个匹配**。`deriveCompass`（`packages/bizsim-pack/src/lib/navigation.mjs`）同时写出 `## Question` 与 `- posture:`，但这两处没有进入 `expected`，也不是 `- key:` 形态（Question 是小节体），因此既没被比较、也没走 `keyLines` 的 G15 重复键检查 —— 重复的 `- phase:` 也被"取首个匹配"掩盖。
- **owner**：`packages/bizsim-pack/src/lib/gates/structure.mjs`（`compassErrors`、`compassValue`）。
- **boundary**：正常写法（一个 Question 小节、一行 posture、每个字段一次）结论不变；`(H0 pending)` 的三种合法来源不变；legacy compass 允许缺行（`!versioned` 分支）的行为不变；其它 8 个字段的比较与报错文案不变。
- **falsifier**：`compassErrors` 增加"Question 与 `readQuestion(runDir)` 相等"与"posture 与 `readPosture` 摘要相等"两项，并让 `compassValue` 在遇到同字段第二行时报 `CURRENT.md repeats <field>`；两个复现变成 `ok: false`，正常案例不受影响。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, writeFrame, bsim } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('quick_review');
writeFrame(d);
bsim(['decide', d, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']);
const p = path.join(d, 'CURRENT.md');
const base = fs.readFileSync(p, 'utf8');

// 1) spoof the Question section
fs.writeFileSync(p, base.replace(/## Question\n\n[^\n]*\n/, '## Question\n\nShould we shut down entirely?\n'));
console.log('spoofed question -> structure:', runGate(d, 'structure').ok ? 'PASS  <-- bug' : 'FAIL');

// 2) duplicate compass phase line
fs.writeFileSync(p, base.replace(/^- phase: .*$/m, (line) => `${line}\n- phase: closed`));
console.log('duplicate phase line -> structure:', runGate(d, 'structure').ok ? 'PASS  <-- bug' : 'FAIL');
EOF
```

实际观察：两行均为 `PASS  <-- bug`。

## 本该红的检查

`tests/lib/run/state.e2e.mjs` 有一条 `CURRENT.md must match every derived field, not only phase` —— 它逐个改了 phase/run_type/language/iteration/schema/active_decision/active_candidate，但**没有**改 Question 或 posture，也没有构造重复行；`tests/lib/run/navigation.e2e.mjs` 覆盖 `readQuestion`，但不覆盖"compass 与 RUN.md 的一致性"。

## 修复编组

- 编组: solo
- 不并组: `BUG-259`: different artifact (`decision-brief` 渲染)；`BUG-261`: different artifact (`basis` 双视图)

## 修好判据

- 永久回归: `tests/lib/run/state.e2e.mjs` :: `CURRENT.md fails when the Question or posture diverges and when a field repeats`
- boundary: `tests/lib/run/state.e2e.mjs`、`tests/lib/run/navigation.e2e.mjs`、`tests/lib/run/on-demand.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="CURRENT.md fails when the Question or posture diverges and when a field repeats" tests/lib/run/state.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-270-compass-question-and-posture-unverified`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.mjs a/packages/bizsim-pack/src/lib/gates/structure.mjs
index e224a76b..18fc56e2 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ a/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -1,11 +1,8 @@
 import path from 'node:path';
 import { caseFiles, finalFile, readJsonObject } from '../read.mjs';
 import { basisDigest } from '../digest.mjs';
-import { keyLines, parseDocument } from '../document.mjs';
 import { hasDecisionTypeAt } from '../ledger.mjs';
 import { readState, sha256 } from '../state.mjs';
-import { postureSummary } from '../posture.mjs';
-import { readQuestionSafe } from '../navigation.mjs';
 import { checkRecord } from './record.mjs';
 
 const LEGACY_REQUIRED = [
@@ -51,40 +48,8 @@ const PHASE_ORDER = ['intake', 'framed', 'basis', 'simulated', 'reviewed', 'cand
 const LONG_RUNS = ['stress_test', 'decision_review'];
 
 /** CURRENT.md must agree with every field it derives from state (BUG-142). */
-function compassErrors(compass, state, runDir) {
+function compassErrors(compass, state) {
   const errors = [];
-  // A field line appears once; a repeat hides a divergence from the reader.
-  const seen = new Set();
-  for (const row of keyLines(parseDocument(String(compass)))) {
-    if (!/^[a-z_]+$/.test(row.key)) continue;
-    if (seen.has(row.key)) errors.push(`CURRENT.md repeats the ${row.key} line`);
-    else seen.add(row.key);
-  }
-  const versionedRun = Number.isInteger(state.run_schema_version);
-  const posture = compassValue(compass, 'posture');
-  if (versionedRun && posture !== null && runDir) {
-    let expectedPosture = null;
-    try {
-      expectedPosture = postureSummary(runDir);
-    } catch {
-      expectedPosture = null;
-    }
-    if (expectedPosture !== null && posture !== expectedPosture) {
-      errors.push('CURRENT.md posture is not derived from state.json (posture mismatch)');
-    }
-  }
-  if (versionedRun && runDir) {
-    const question = /## Question\n\n([\s\S]*?)\n\n## /.exec(String(compass));
-    let expectedQuestion = null;
-    try {
-      expectedQuestion = readQuestionSafe(runDir) ?? '(H0 pending)';
-    } catch {
-      expectedQuestion = null;
-    }
-    if (question && expectedQuestion !== null && question[1].trim() !== expectedQuestion.trim()) {
-      errors.push('CURRENT.md Question is not derived from the case (Question mismatch)');
-    }
-  }
   const expected = [
     ['phase', state.phase],
     ['run_type', state.run_type],
@@ -192,13 +157,11 @@ export function checkStructure(runDir) {
   const wrongType = [];
   for (const rel of required) {
     const kind = files.kind(path.join(runDir, rel));
-    // Two requirements name a directory by contract, not a file.
-    const wantsDir = /^(panel\/verdicts|candidates\/[^/]+\/pev\/c)$/.test(rel);
     if (kind === 'missing') errors.push(`missing ${rel}`);
-    else if (wantsDir ? kind !== 'dir' : kind !== 'file') {
+    else if (kind !== 'file') {
       wrongType.push(rel);
       const label = kind === 'dir' ? 'a directory' : kind === 'unreadable' ? 'unreadable' : 'a non-file entry';
-      errors.push(`${rel} is ${label}, not a ${wantsDir ? 'directory' : 'regular file'}`);
+      errors.push(`${rel} is ${label}, not a regular file`);
     }
   }
   if (wrongType.length > 0) return { ok: false, errors };
@@ -220,7 +183,7 @@ export function checkStructure(runDir) {
       if (actual !== state.bp_sha256) errors.push('input/BP.md does not match bp_sha256');
     }
     const current = path.join(runDir, 'CURRENT.md');
-    if (files.exists(current)) errors.push(...compassErrors(files.read(current), state, runDir));
+    if (files.exists(current)) errors.push(...compassErrors(files.read(current), state));
     errors.push(...bpNoteErrors(runDir, state));
     const final = finalFile(runDir);
     if (final.isFile) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/structure.mjs`（`compassErrors`、`compassValue`）
- `packages/bizsim-pack/src/lib/navigation.mjs`（`deriveCompass`、`readQuestion`）
- `packages/bizsim-pack/src/lib/posture.mjs`（`postureSummary`）
- `tests/lib/run/state.e2e.mjs`
- fix change: 待开（建议 `compass-derivation-parity`）
