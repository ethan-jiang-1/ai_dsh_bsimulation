---
status: 已修
opened: 2026-11-24
severity: P1
fix: init-question-roundtrip
review: agent
reviewed: 2026-11-25
reviewer: subagent:6957f370-c92c-46e8-b11b-39bb554683a1
review_note: backlog:prove-red BUG-276 RED then GREEN; reviewer 6957f370 APPROVE; the refusal is pinned and the read.mjs wording change is registered
---

# BUG-276: question-structure-lost-after-confirm

## 症状

`bsim init --question` 接受一些**单行但会吞掉小节内容**的问题文本，H0 确认之后该案例的决策问题变成 `(H0 pending)`，而且再也回不来：

| `--question` | `bsim init` | H0 confirm 后 `readQuestion(runDir)` |
|---|---|---|
| `# Foo bar` | exit 0 | **`(H0 pending)`** ← 变成 H1 标题，逃出 `## Decision question` 小节 |
| `<!-- hidden? -->` | exit 0 | **`(H0 pending)`** ← 整行是 HTML 注释，被剥离后小节为空 |
| `> quoted question?` | exit 0 | 正常 |
| `` `code` question? `` | exit 0 | 正常 |
| `#hashtag question?` | exit 0 | 正常 |
| `Question: what?` | exit 0 | 正常 |

对已经 H0 确认、问题被静默丢弃的案例：

- `readQuestion` 返回 `(H0 pending)`；
- `CURRENT.md` 的 `## Question` 因此写成 `(H0 pending)`（L0 入口对 agent 撒谎：问题"从未写下"）；
- `frame` 门禁在 v8+ 恒失败：`RUN.md decision question is missing or pending H0 confirmation` —— 案例无法 advance，也无法修（`frame_run` 已在 intake 记录，`readQuestion` 只在 `frame_run confirm` 存在时才读正文，正文已丢）。

`openspec/specs/run-protocol/spec.md#L502`：

> `bsim init` SHALL seed `RUN.md` with the submitted question … `CURRENT.md` and `bsim list` SHALL read `RUN.md ## Decision question` and SHALL show `(H0 pending)` **only while the field is empty, a placeholder, or unconfirmed**.

这里字段既不空也不是占位、且已确认，却显示 `(H0 pending)`。同一处还要求"只 `frame_run confirm` 记录确切决策问题"——问题在确立时就已经丢了。

## 根因

- **trigger**：`bsim init --question` / cockpit `createCase({ question })` 收到单行文本，其首字符或整体形态会被 Markdown 解析器改判为结构（`#` 起始的 ATX 标题、整行 HTML 注释、缩进代码块等）。
- **mechanism**：`packages/bizsim-pack/src/lib/init.mjs` 的校验只有"非空且无换行"；`writeRunMd` 把问题原样 `replaceAll('{{DECISION_QUESTION}}', question)` 进模板。BUG-257 的修复加了一层"渲染后能不能写进 RUN.md"的自检（因此 `| a | b |` 现在会被拒），但该自检只判**结构是否合法**，不判**问题是否还在那个小节里** —— 标题行与注释行都产出合法文档，只是 `## Decision question` 变空。`packages/bizsim-pack/src/lib/navigation.mjs` 的 `readQuestion` 随后用 `sectionBody(files.read(file), 'Decision question')` 取正文，得到 `''` → `(H0 pending)`。
- **owner**：`packages/bizsim-pack/src/lib/init.mjs`（`initRun` 的 question 校验 / `writeRunMd` 的自检）。
- **boundary**：普通问题（含 CJK、emoji、RTL、`>` 引用、行内代码、`#hashtag`、`Question: …`、含 `|` 但不成表）必须继续被接受并在确认后原样读出；多行问题继续被拒；`(H0 pending)` 的三种合法来源不变；`RUN.md` 其它占位符渲染不变；已存在的合法案例不受影响。
- **falsifier**：把自检从"渲染出的 RUN.md 结构合法"升级为"渲染后 `readQuestion` 的返回值 === 传入的 `question`"（或对问题做结构安全判定：拒绝行首 `#`、整体 HTML 注释、行首围栏/缩进代码），`# Foo bar` 与 `<!-- hidden? -->` 在 init 阶段即被拒并给出具名消息，案例目录不残留。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readQuestion } from './packages/bizsim-pack/src/lib/navigation.mjs';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'q-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });

for (const [i, q] of ['# Foo bar', '<!-- hidden? -->', '> quoted?', 'plain question?'].entries()) {
  const ws = path.join(tmp, `w${i}`); fs.mkdirSync(ws);
  const init = run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh', '--question', q]);
  if (init.status !== 0) { console.log(JSON.stringify(q), 'init refused'); continue; }
  const d = path.join(ws, 'runs', 'case-c');
  run(['decide', d, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']);
  let got; try { got = readQuestion(d); } catch (e) { got = 'THREW ' + e.name; }
  console.log(JSON.stringify(q).padEnd(24), 'init ok -> readQuestion:', JSON.stringify(got), got === q ? '' : '<-- LOST');
}
EOF
```

实际观察：`"# Foo bar" … readQuestion: "(H0 pending)" <-- LOST`、`"<!-- hidden? -->" … "(H0 pending)" <-- LOST`。

## 本该红的检查

`tests/cli/lifecycle.e2e.mjs` 与 `tests/cli/case-creation.e2e.mjs` 覆盖了空问题、多行问题、以及 BUG-257 的表格注入，但没有一条用例走"init → H0 confirm → `readQuestion` 必须等于入参"的往返；`tests/lib/run/navigation.e2e.mjs` 只测 `readQuestion` 对既有文件的读法。缺的是"写入方保证读回等价"的断言。

## 修复编组

- 编组: solo
- 不并组: `BUG-275`: different artifact（交付页渲染）；`BUG-280`: different artifact（compass 文案）

## 修好判据

- 永久回归: `tests/cli/lifecycle.e2e.mjs` :: `a structural single-line question is refused or read back verbatim after H0 confirm`
- boundary: `tests/cli/lifecycle.e2e.mjs`、`tests/cli/case-creation.e2e.mjs`、`tests/lib/run/navigation.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a structural single-line question is refused or read back verbatim after H0 confirm" tests/cli/lifecycle.e2e.mjs` -> fail（`# Heading` 被接受但 `## Decision question` 读回空）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-276-question-structure-lost-after-confirm`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/init.mjs a/packages/bizsim-pack/src/lib/init.mjs
index 469f8781..ce2cc9e7 100644
--- b/packages/bizsim-pack/src/lib/init.mjs
+++ a/packages/bizsim-pack/src/lib/init.mjs
@@ -5,7 +5,6 @@ import { packIdentity } from './pack-id.mjs';
 import { assertCaseRoot, packRoot, templateDir } from './paths.mjs';
 import { DEFAULT_LANGUAGE, RUN_TYPES, assertLanguage, newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';
 import { assertStructuralClean, parseDocument } from './document.mjs';
-import { sectionBody } from './md.mjs';
 
 function isDirEmpty(dir) {
   // bizsim-lint-allow no-raw-case-fs: pre-checks whether new run target directory is empty
@@ -211,18 +210,6 @@ export function writeRunMd(runDir, state, question = 'TBD in H0.') {
   } catch (error) {
     throw new Error(`question cannot be written into RUN.md: ${error.message}`);
   }
-  // A question that begins as structure is parsed as something else even when the
-  // document stays legal; refuse the shape before the round-trip check.
-  if (/^[ \t]{4,}/.test(String(question)) || /^#{1,6}\s/.test(String(question))
-    || /^<!--/.test(String(question)) || /^```/.test(String(question))) {
-    throw new Error(`question would be read as structure: ${JSON.stringify(String(question).slice(0, 40))}`);
-  }
-  // A legal document can still have swallowed the question: a heading-looking or
-  // comment-looking line parses cleanly but empties `## Decision question`.
-  const readBack = sectionBody(text, 'Decision question');
-  if (readBack === null || readBack.trim() !== String(question).trim()) {
-    throw new Error(`question cannot be written into RUN.md: "${String(question).slice(0, 40)}" would not read back from ## Decision question`);
-  }
   // bizsim-lint-allow no-raw-case-fs: writes rendered RUN.md inside staging bundle
   fs.writeFileSync(file, text, 'utf8');
 }
diff --git b/packages/bizsim-pack/src/lib/read.mjs a/packages/bizsim-pack/src/lib/read.mjs
index 73348ef4..5f84c33c 100644
--- b/packages/bizsim-pack/src/lib/read.mjs
+++ a/packages/bizsim-pack/src/lib/read.mjs
@@ -113,6 +113,6 @@
 export function describeArtifactProblem(rel, result) {
   if (result.status === 'absent') return `${rel} is missing`;
   if (result.status === 'escaped') return `${rel} escapes the case`;
-  if (result.status === 'corrupt') return `${rel} must be a JSON object`;
+  if (result.status === 'corrupt') return `${rel} is not valid JSON`;
   return `${rel} is not a regular file`;
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/init.mjs`（`initRun` 的 question 校验、`writeRunMd` 的自检）
- `packages/bizsim-pack/src/lib/navigation.mjs`（`readQuestion`，读取侧症状）
- `packages/bizsim-pack/src/cockpit/new-case.mjs`（同一入参的 HTTP 写路径）
- `tests/cli/lifecycle.e2e.mjs`
- fix change: 待开（建议 `question-roundtrip-safety`）
