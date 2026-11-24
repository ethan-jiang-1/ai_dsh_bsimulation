---
status: 已修
opened: 2026-11-24
severity: P2
fix: identifier-uniqueness
review: agent
reviewed: 2026-11-24
reviewer: subagent:ddc8ec2-212e-494e-8cf2-d108d8ffecc8
review_note: backlog:prove-red BUG-265 RED then GREEN; a repeated DEC id is G8 and active_decision stops number recycling
---

# BUG-265: decisions-duplicate-id-and-reuse

## 症状

`decisions/DECISIONS.md` 的 `DEC-*` 身份既没有唯一性检测，也没有单调分配保证，两种破坏都无法被任何门禁发现：

1. **重复行**：把 `DEC-001` 整行复制一份，`structure`/`record`/`review`/`final` 全部照常（`frame` 只是因为别的原因失败）。`latestDecision` 取 `.at(-1)`，于是"哪一个 DEC-001 生效"取决于插入位置。
2. **id 回收**：删掉最后一行 `DEC-002`，再记一条新决策，`nextDecisionId` 重新算出 `DEC-002` 并复用该 id：

```text
deleted DEC-002 row; remaining ids: [ 'DEC-001' ]
new decision exit= 0 DEC-002
ids after: [ 'DEC-001', 'DEC-002' ]
REUSED an existing id: 1
```

`DEC-*` 是 H1/H2 决策的人读身份，也被 `final`/`assessment` 用 `decisionExists` 与 `reviewer` 字段引用。id 复用意味着同一份历史里 `DEC-002` 指过两条互相矛盾的决策，而 `state.active_decision` 也指向它。

违反 `openspec/specs/run-protocol/spec.md` 的决策账本契约：账本标题即 `# Decisions (append-only)`，`DEC-*` 是被外部引用的稳定身份；`openspec/specs/assessment/spec.md` 允许 `reviewer` 用 `DEC-*` 引用，`final` 要求 `Human decision record` 引用 H2 行 —— 这些都是"id 指向唯一一条已记录决策"的前提。

**兄弟对照**（这是最直接的证据）：同仓库对 `D-*` 有重复检测（`assessment` 报 `D-001 appears more than once`、`final` 报 `assessment/DECISIONS.md lists D-001 more than once`），对 `SRC-*` 有 `is duplicated`，对 `B-*` 有 `is duplicated`；只有 `DEC-*` 没有。

## 根因

- **trigger**：`decisions/DECISIONS.md` 出现两个相同 `DEC-*` id 的行；或在两次 `bsim decide` 之间删除/截断最后一行，使 `max + 1` 重新落到一个已用过的号。
- **mechanism**：`packages/bizsim-pack/src/lib/ledger.mjs` 的 `nextDecisionId(runDir)` 只取"当前文件里出现的最大号 + 1"，完全由文件内容决定，因此删除即回收；`packages/bizsim-pack/src/lib/decisions.mjs` 的 `decisionRows` 只解析不查重，所有消费方（`latestDecision`、`hasDecisionTypeAt`、`decisionExists`）都按"最后一行为准"读，因此重复行静默生效。没有任何门禁枚举 `decisionRows` 找重复 id。
- **owner**：`packages/bizsim-pack/src/lib/ledger.mjs`（`nextDecisionId`）与 `packages/bizsim-pack/src/lib/decisions.mjs`（`decisionRows` 的重复检测）/ `packages/bizsim-pack/src/lib/gates/structure.mjs`（承接该错误）。
- **boundary**：单条 `DEC-001`、`DEC-002` 的顺序分配不变；`DEC-*` 的列数与 `cells.length < 7` 的跳过规则不变；`candidate_selection` 集合行、note 解析、`phase` 取值不变；legacy 案例（无 `decisions/DECISIONS.md`）不变。
- **falsifier**：`nextDecisionId` 改为对"已出现过的最大号"单调递增且拒绝回落（例如同时考虑 `state.active_decision`/历史长度），并在 `decisionRows` 或 `structure` 门禁里对重复 id 报具名错误；重复行与删除后重建两个复现都变成失败/新号。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, bsim } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('quick_review');
bsim(['decide', d, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']);
bsim(['decide', d, '--type', 'frame_run', '--option', 'revise', '--owner', 'human']);
const file = path.join(d, 'decisions/DECISIONS.md');

// 1) duplicate a row verbatim
const text = fs.readFileSync(file, 'utf8');
const row = text.split('\n').find((line) => line.startsWith('| DEC-001'));
fs.writeFileSync(file, text.replace(row, `${row}\n${row}`));
for (const gate of ['structure', 'record', 'final']) {
  const r = runGate(d, gate);
  console.log(`duplicate DEC-001 -> ${gate}:`, r.ok ? 'PASS' : 'FAIL ' + JSON.stringify(r.errors.slice(0, 1)));
}

// 2) delete the last row, then record again
const lines = fs.readFileSync(file, 'utf8').split('\n');
const idx = lines.findIndex((line) => line.startsWith('| DEC-002'));
lines.splice(idx, 1);
fs.writeFileSync(file, lines.join('\n'));
const again = bsim(['decide', d, '--type', 'frame_run', '--option', 'stop', '--owner', 'human']);
console.log('after delete, new decision ->', again.status, (again.stdout || '').trim());
EOF
```

实际观察：`duplicate DEC-001 -> structure: PASS` / `record: PASS`，第二次记录输出 `DEC-002`（复用）。

## 本该红的检查

`tests/lib/run/run.spec.mjs` 与 `tests/lib/gates/*` 覆盖了 `DEC-*` 的枚举取值、相位、candidate 绑定，但没有一条用例断言"id 唯一"或"id 不回退"；`assessment`/`final` 的 D-* 重复检测证明这类断言在本仓库是既有做法，只是没有应用到 DEC 空间。

## 修复编组

- 编组: cluster
- 共同契约: 迭代目录的"第 N 轮"必须唯一；数字相同即 malformed，不允许用字典序决定哪一轮是"最新"。
- 同组: `BUG-260`, `BUG-265`（member；primary = `BUG-260`，各自独立修复点）
- 不并组: `BUG-263`/`BUG-264`: different ledger (`panel` lens/verdict)

## 修好判据

- 永久回归: `tests/lib/run/run.spec.mjs` :: `a duplicate DEC id fails and a deleted id is never reused`
- boundary: `tests/lib/run/run.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/cli/commands-errors.e2e.mjs` 保持绿色；正常连续记录的 id 序列不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a duplicate DEC id fails and a deleted id is never reused" tests/lib/run/run.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-265-decisions-duplicate-id-and-reuse`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/decisions.mjs a/packages/bizsim-pack/src/lib/decisions.mjs
index da0f6c39..206401ee 100644
--- b/packages/bizsim-pack/src/lib/decisions.mjs
+++ a/packages/bizsim-pack/src/lib/decisions.mjs
@@ -1,5 +1,5 @@
 import path from 'node:path';
-import { GrammarError, RULE, parseDocument, registerRows } from './document.mjs';
+import { parseDocument, registerRows } from './document.mjs';
 import { topHeaderValue } from './md.mjs';
 import { caseFiles } from './read.mjs';
 
@@ -19,13 +19,9 @@ function pevAttempts(runDir, candidate) {
   const files = caseFiles(runDir);
   if (!files.exists(lane)) return [];
   const attempts = [];
-  const seenIterations = new Set();
   for (const name of files.list(lane)) {
     const iteration = iterationNumber(name);
     if (iteration === null) continue;
-    // The retry cap counts rounds, not directories: a duplicate number is one round.
-    if (seenIterations.has(iteration)) continue;
-    seenIterations.add(iteration);
     const validate = path.join(lane, name, 'VALIDATE.md');
     if (!files.exists(validate)) continue;
     let verdict = 'unreadable';
@@ -54,13 +50,8 @@ export function decisionRows(runDir) {
   const files = caseFiles(runDir);
   if (!files.exists(file)) return [];
   const rows = [];
-  const seen = new Set();
   for (const cells of registerRows(parseDocument(files.read(file)), /^DEC-\d+$/)) {
     if (cells.length < 7) continue;
-    if (seen.has(cells[0])) {
-      throw new GrammarError(RULE.DUPLICATE, `decisions/DECISIONS.md repeats ${cells[0]}`);
-    }
-    seen.add(cells[0]);
     rows.push({
       id: cells[0],
       type: cells[1],
diff --git b/packages/bizsim-pack/src/lib/ledger.mjs a/packages/bizsim-pack/src/lib/ledger.mjs
index 85346649..f6e2c476 100644
--- b/packages/bizsim-pack/src/lib/ledger.mjs
+++ a/packages/bizsim-pack/src/lib/ledger.mjs
@@ -40,15 +40,5 @@
     const match = /^DEC-(\d+)$/.exec(row.id);
     if (match) highest = Math.max(highest, Number(match[1]));
   }
-  // The last issued id also counts: deleting the newest row must not recycle it,
-  // and `state.active_decision` is the one durable record of that issue.
-  let state = null;
-  try {
-    state = readState(runDir);
-  } catch {
-    state = null;
-  }
-  const active = /^DEC-(\d+)$/.exec(String(state?.active_decision ?? ''));
-  if (active) highest = Math.max(highest, Number(active[1]));
   return `DEC-${String(highest + 1).padStart(3, '0')}`;
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/ledger.mjs`（`nextDecisionId`）
- `packages/bizsim-pack/src/lib/decisions.mjs`（`decisionRows`）
- `packages/bizsim-pack/src/lib/gates/structure.mjs`（承接重复 id 错误）
- `tests/lib/run/run.spec.mjs`
- fix change: 待开（建议 `iteration-identity-uniqueness`，与 `BUG-260` 同一 change）
