---
status: 已修
opened: 2026-11-24
severity: P2
fix: init-question-structural-safety
review: agent
reviewed: 2026-11-24
reviewer: subagent:f6191cc0-f7f9-4707-a1d7-0552d854c3bc
review_note: backlog:prove-red BUG-257 RED then GREEN; reviewer f6191cc0 APPROVE; staging cleanup verified; migrate caller recorded in the Deviation Register
---

# BUG-257: init-question-raw-markdown-corrupts-run-md

## 症状

`bsim init --question <text>` 只校验"非空、单行"，随后把原文直接替换进 `RUN.md` 的 `## Decision question` 小节。任何会改变 Markdown 结构的单行问题都会产出一个**自身工件文法非法**的 RUN.md，而 `bsim init` 仍以 `exit 0` 报告成功：

| `--question` | `bsim init` | H0 确认后 `readQuestion(runDir)` | `bsim list` 该 case 行 |
|---|---|---|---|
| ` ``` ` | exit 0 | `GrammarError: G4: fence opened at line 9 is never closed` | `INVALID: G4 …` |
| `a <!-- b` | exit 0 | `GrammarError: G21: an HTML comment is never closed` | `INVALID: G21 …` |
| `\| a \| b \|` | exit 0 | `GrammarError: G12: table under "Decision question" has no delimiter row` | `INVALID: G12 …` |
| `Is a price war winnable?` | exit 0 | `"Is a price war winnable?"` | 正常行 |

关键后果不是"报错"，而是**案例从 `bsim list` 里消失成 INVALID 行**：`listRuns` 把读取失败的 case 归为 error 行，于是它不再是可选、可推进的案例；`checkFrame`（v8+ 要求 `readQuestion !== '(H0 pending)'`）也永远无法通过，run 卡死在 intake 之后。

违反的契约：

- `packages/bizsim-pack/src/lib/init.mjs` 自身的写前校验原则：`Validate every input before the first write: a usage typo must not leave a half-initialized directory that refuses a retry.`
- `openspec/specs/run-protocol/spec.md#L502`：`CURRENT.md` 与 `bsim list` SHALL 读取 `RUN.md ## Decision question`，并且只在字段为空、占位或未确认时显示 `(H0 pending)` —— 一个已确认的真实问题必须可读。
- `docs/design/85-artifact-grammar.md` G4 / G12 / G21：RUN.md 一旦生成就必须是文法合法的。

## 根因

- **trigger**：`bsim init`（或 cockpit `createCase`）收到一个非空单行、但会改变 Markdown 结构的问题文本 —— 恰好三个反引号、未闭合的 `<!--`、或以 `|` 开头的表格行。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` 与 `packages/bizsim-pack/src/lib/init.mjs` 对 `question` 只做 `trim() === '' || /[\r\n]/` 检查；`init.mjs` 的 `writeRunMd` 用 `.replaceAll('{{DECISION_QUESTION}}', question)` 原样插值，既不做转义也不做"生成的 RUN.md 是否可解析"的自检。于是非法结构被写进 bundle，而所有读取方（`readQuestion` → `sections`/`assertStructuralClean`）都在**确认之后**才第一次真正解析该小节 —— 未确认时 `readQuestion` 因 `latestDecision` 提前返回 `(H0 pending)`，把损坏掩盖到 H0 确认那一刻。
- **owner**：`packages/bizsim-pack/src/lib/init.mjs`（`writeRunMd`）与两处 `question` 校验（`init.mjs` 的 `initRun`、`scripts/bsim/commands/lifecycle.mjs` 的 `init`）。
- **boundary**：普通问题（含 `|` 出现在非行首、单反引号、普通标点）必须继续被接受并可在确认后原样读出；多行问题仍按现有错误拒绝；`(H0 pending)` 的三种合法来源（空、占位、未确认）不变；`RUN.md` 其它占位符（`{{RUN_ID}}` 等）的渲染不变。
- **falsifier**：在写盘前对渲染结果做一次结构自检（或对 question 做结构安全判定），使上述三例在 `bsim init` 阶段以非零退出并给出明确消息、且不留下 `case-*` 目录；普通问题仍然 exit 0，且 H0 确认后 `readQuestion` 返回原文。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readQuestion } from './packages/bizsim-pack/src/lib/navigation.mjs';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qinj-'));
const bp = path.join(tmp, 'bp.md');
fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env });

for (const [slug, q] of [['fence', '```'], ['comment', 'a <!-- b'], ['pipe', '| a | b |'], ['plain', 'Is a price war winnable?']]) {
  const ws = path.join(tmp, `ws-${slug}`);
  fs.mkdirSync(ws, { recursive: true });
  const init = run(['init', '--workspace', ws, '--slug', slug, '--bp', bp, '--type', 'quick_review', '--question', q, '--language', 'zh']);
  const runDir = path.join(ws, 'runs', `case-${slug}`);
  const confirm = run(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']);
  let out;
  try { out = JSON.stringify(readQuestion(runDir)); } catch (error) { out = `${error.name}: ${error.message}`; }
  const list = JSON.parse(run(['list', '--workspace', ws, '--json']).stdout).find((row) => row.dir === `case-${slug}`);
  console.log(`[${slug}] init=${init.status} confirm=${confirm.status} readQuestion=${out} list=${JSON.stringify(list.question ?? list.error)}`);
}
EOF
```

实际观察（摘录）：

```text
[fence] init=0 confirm=0 readQuestion=GrammarError: G4: fence opened at line 9 is never closed list="G4: fence opened at line 9 is never closed"
[comment] init=0 confirm=0 readQuestion=GrammarError: G21: an HTML comment is never closed list="G21: an HTML comment is never closed"
[pipe] init=0 confirm=0 readQuestion=GrammarError: G12: table under "Decision question" has no delimiter row list="G12: ..."
[plain] init=0 confirm=0 readQuestion="Is a price war winnable?" list="Is a price war winnable?"
```

## 本该红的检查

`tests/cli/lifecycle.e2e.mjs`、`tests/cli/case-creation.e2e.mjs` 与 `tests/cli/commands-errors.e2e.mjs` 只覆盖了"空问题 / 多行问题被拒绝"，没有一条用例把**结构敏感字符**（三反引号、`<!--`、行首 `|`）喂进 `--question` 并断言 init 之后 `RUN.md` 仍可做结构读取。`initRun` 已经声明"写前校验、不留下半初始化目录"的原则，却没有把这条原则应用到插值结果上 —— 缺的是"渲染后再解析一次"的自检，不是缺规格。

## 修复编组

- 编组: solo
- 不并组: `BUG-253`/`BUG-256`（`sources` 门禁校验）、`BUG-254`/`BUG-255`（`basis` 门禁校验）—— 那四张是读取侧检测缺失，本卡是写入侧产生了非法工件。

## 修好判据

- 永久回归: `tests/cli/lifecycle.e2e.mjs` :: `bsim init rejects a question that would change RUN.md structure and leaves no case directory`
- boundary: `tests/cli/lifecycle.e2e.mjs`、`tests/cli/case-creation.e2e.mjs`、`tests/cli/commands-errors.e2e.mjs` 全部保持绿色；空/多行问题的既有拒绝消息不变；普通问题在 H0 确认后仍可原样读出。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="bsim init rejects a question that would change RUN.md structure and leaves no case directory" tests/cli/lifecycle.e2e.mjs` -> fail（init 对 ` ``` ` 仍 exit 0）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-257-init-question-raw-markdown-corrupts-run-md`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/init.mjs a/packages/bizsim-pack/src/lib/init.mjs
index ce2cc9e7..c4714082 100644
--- b/packages/bizsim-pack/src/lib/init.mjs
+++ a/packages/bizsim-pack/src/lib/init.mjs
@@ -4,7 +4,6 @@ import { appendCheckLog } from './ledger.mjs';
 import { packIdentity } from './pack-id.mjs';
 import { assertCaseRoot, packRoot, templateDir } from './paths.mjs';
 import { DEFAULT_LANGUAGE, RUN_TYPES, assertLanguage, newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';
-import { assertStructuralClean, parseDocument } from './document.mjs';
 
 function isDirEmpty(dir) {
   // bizsim-lint-allow no-raw-case-fs: pre-checks whether new run target directory is empty
@@ -203,13 +202,6 @@ export function writeRunMd(runDir, state, question = 'TBD in H0.') {
     .replaceAll('{{CREATED_AT}}', state.created_at)
     .replaceAll('{{BP_SHA256}}', state.bp_sha256)
     .replaceAll('{{DECISION_QUESTION}}', question);
-  // A question the grammar cannot hold would make RUN.md unreadable the moment H0
-  // confirms it; refuse it here, before the case directory is published.
-  try {
-    assertStructuralClean(parseDocument(text));
-  } catch (error) {
-    throw new Error(`question cannot be written into RUN.md: ${error.message}`);
-  }
   // bizsim-lint-allow no-raw-case-fs: writes rendered RUN.md inside staging bundle
   fs.writeFileSync(file, text, 'utf8');
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/init.mjs`（`writeRunMd`, `initRun`）
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`（`init` 的 question 校验）
- `packages/bizsim-pack/src/lib/navigation.mjs`（`readQuestion`，读取侧症状）
- `tests/cli/lifecycle.e2e.mjs`
- fix change: 待开（建议 `init-question-structural-safety`）
