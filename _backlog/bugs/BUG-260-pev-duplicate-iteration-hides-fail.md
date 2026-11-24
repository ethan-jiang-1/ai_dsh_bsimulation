---
status: 已落修
opened: 2026-11-24
severity: P1
fix: identifier-uniqueness
---

# BUG-260: pev-duplicate-iteration-hides-fail

## 症状

PEV 迭代目录只用"数字后缀"排序，却没有检测**同一数字的两种拼写**。当 `pev/a/` 同时存在 `iter-1`（pass）与 `iter-01`（fail）时，`checkPev` 认为两份都是第 1 轮，取列表里的最后一个当"最新"，于是 **fail 被静默隐藏、门禁 PASS**：

```text
PEV lanes: [ '.gitkeep', 'DISPOSITION.template.md', 'EXECUTE.template.md', 'PLAN.template.md', 'VALIDATE.template.md', 'iter-01', 'iter-1' ]
PEV1 duplicate numeric iteration (iter-1 + iter-01) -> PASS
PEV2 iter-01=fail vs iter-1=pass              -> PASS   <-- 失败被隐藏
```

对照：`iter-2`（pass）+ `iter-10`（fail）会正确地按**数值**排序并 FAIL（`pev/a/iter-10 validation_verdict is fail, not pass`），说明数值排序本身是对的，缺的是"数字唯一"。

违反 `openspec/specs/run-gates/spec.md` 的 PEV 契约：

- `bsim check --gate pev SHALL fail unless every applicable lane's newest numeric iteration records validation_verdict: pass`

两个目录数字相同，"newest numeric iteration" 没有唯一解；当前实现用 `files.list()` 的字典序兜底（`iter-01` 在前、`iter-1` 在后），等价于"由文件名拼写决定哪一轮算数"，任何写错一次前缀名的人都能把一次 fail 藏起来。

## 根因

- **trigger**：`pev/a/`、`candidates/<id>/pev/c/` 等 lane 目录内出现两个 `iter-*` 目录，其 `^iter-(\d+)$` 捕获的数值相同但字面不同（`iter-1` 与 `iter-01`、`iter-001`）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/pev.mjs` 的 `checkPev` 把目录名映射成 `{ name, number }` 后执行 `valid.sort((a, b) => Number(a.number) - Number(b.number))`；`Array.prototype.sort` 稳定，因此相等数字保留 `files.list()` 的字典序，`const newest = valid[valid.length - 1].name` 就固定选中字典序更大的一支。代码只对 `iterationNumber(...) === null` 的**非法名字**报错，对"合法名字但数字重复"没有任何检测。同一缺陷也存在于 `packages/bizsim-pack/src/lib/decisions.mjs` 的 `pevAttempts`（`retryExhausted` 会把重复轮次多算一次，让 3 次上限提前触发）。
- **owner**：`packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkPev` 的 lane 解析）与 `packages/bizsim-pack/src/lib/decisions.mjs`（`pevAttempts`）。
- **boundary**：`iter-1`、`iter-2`、`iter-10` 这种无歧义命名的排序与结论不变；非法名字（`iter-x`、`round-1`）的既有报错不变；`comparison_round` / 集合成员的 lane 规则不变；`quick_review` 无 lane 的 `note` 不变。
- **falsifier**：在 lane 解析后对 `number` 做唯一性检查（重复即报 `<lane>/iter-01 and iter-1 are the same iteration`），`PEV2` 立即变成 `ok: false`；同时 `pevAttempts` 只按数字去重，`retryExhausted` 不再重复计数。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, seedReviewed, advanceViaCli, writePanel, writePevLane } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const d = initViaCli('decision_review', { seed: true });
advanceViaCli(d, ['framed', 'basis', 'simulated']);
writePanel(d);
writePevLane(d, 'pev/a', 1, 'pass');
writePevLane(d, 'pev/a', '01', 'pass');           // 第二个"第 1 轮"
const validate = path.join(d, 'pev/a/iter-01/VALIDATE.md');
fs.writeFileSync(validate, fs.readFileSync(validate, 'utf8').replace('validation_verdict: pass', 'validation_verdict: fail'));
const r = runGate(d, 'pev');
console.log('duplicate iteration, iter-01=fail, iter-1=pass ->', r.ok ? 'PASS  <-- bug' : 'FAIL ' + JSON.stringify(r.errors));
EOF
```

实际观察：`PASS  <-- bug`。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` / `tests/lib/gates/pev-contract.e2e.mjs` 覆盖了 `validation_verdict: fail`、缺文件、错 plan digest、`iter-10` 数值排序，但没有构造"同一数字的两种拼写"这一向量；`tests/lib/gates/adversarial-matrix.spec.mjs` 的自动枚举只喂了 `pev/a` 的缺文件形态。缺的是"目录命名空间的唯一性"断言。

## 修复编组

- 编组: cluster
- 共同契约: 迭代目录的"第 N 轮"必须唯一；数字相同即 malformed，不允许用字典序决定哪一轮是"最新"。
- 同组: `BUG-260`, `BUG-265`（primary: `BUG-260`）— 两者都是"标识符唯一性/单调性没有任何检测"的同一类缺口，但一个在 PEV 迭代空间、一个在 DEC 决策空间，修复点不同，故不做 `--carried` 合并。
- 不并组: `BUG-266`: different tables (`frame`/`coverage` 行 id)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `pev rejects two lane directories that name the same numeric iteration`
- boundary: `tests/lib/gates/pev-contract.e2e.mjs`、`tests/lib/run/failure-rerun.e2e.mjs`、`tests/lib/gates/artifact-gates.spec.mjs` 保持绿色；`iter-10 > iter-2` 的数值排序结论不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="pev rejects two lane directories that name the same numeric iteration" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-260-pev-duplicate-iteration-hides-fail`（反向补丁见下）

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
diff --git b/packages/bizsim-pack/src/lib/gates/pev.mjs a/packages/bizsim-pack/src/lib/gates/pev.mjs
index d1ab95ec..d04e2d76 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ a/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -289,14 +289,6 @@ export function checkPev(runDir) {
     }
     const valid = parsed.filter((entry) => entry.number !== null).sort((a, b) => Number(a.number) - Number(b.number));
     if (valid.length === 0) continue;
-    // A lane's "iteration N" is one directory: `iter-1` and `iter-01` are the
-    // same round, and picking one by sort order would hide a failing sibling.
-    const byNumber = new Map();
-    for (const entry of valid) {
-      const seen = byNumber.get(entry.number);
-      if (seen === undefined) byNumber.set(entry.number, entry.name);
-      else errors.push(`${lane.rel}/${entry.name} and ${lane.rel}/${seen} are the same iteration`);
-    }
     checkAttempts(valid, lane.rel, errors);
 
     inspected += 1;
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkPev` lane 解析）
- `packages/bizsim-pack/src/lib/decisions.mjs`（`pevAttempts`、`retryExhausted`）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `iteration-identity-uniqueness`）
