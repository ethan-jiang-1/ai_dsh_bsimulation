---
status: 已修
opened: 2026-11-24
severity: P2
fix: panel-lens-identity
review: agent
reviewed: 2026-11-24
reviewer: subagent:b504b8aa-6fdc-4165-a48f-32d0512448f6
review_note: backlog:prove-red BUG-263 RED then GREEN; reviewer b504b8aa APPROVE; preset now names lens and the distinct key is casefolded; 102/102
---

# BUG-263: panel-files-not-distinct-lenses

## 症状

`panel` 门禁统计的是 `panel/verdicts/*.json` 的**文件个数**，不检查 `lens` 是否互不相同。一个 panelist 复制三份自己的 verdict（`a.json`、`b.json`、`c.json`，内容都写 `"lens": "cfo"`）即可满足"至少三个独立评审"：

```text
pre-reviewed panel: PASS
PC1 three files one lens -> PASS      <-- 同一个 lens 算三个
PC2 three distinct lenses -> PASS     <-- 正常
```

违反 `openspec/specs/expert-panel/spec.md`：

- Requirement "Verdicts are independent and structured"：`Each panelist SHALL write exactly one panel/verdicts/<lens>.json`
- Scenario "Fewer than three verdicts"：`WHEN a panel gate runs with fewer than three verdicts THEN the gate fails`

三份同 lens 的文件在语义上是**一个** panelist 的一条意见，"三人独立评审"这条质量控制实际只由一个视图提供。同一份文件里的 `lens` 字段在模板里存在（`panel/verdict.template.json` 的 `"lens": "cfo"`），`bench` 侧（`packages/bizsim-pack/src/cockpit/projection.mjs`）用 `seats: names.length` 同样按文件计。

## 根因

- **trigger**：`panel/verdicts/` 下存在 ≥3 个 `*.json`，但其中两个或以上的 `lens` 相同（或缺失后落到文件名以外的同一身份）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/panel.mjs` 的 `checkPanel` 用 `const names = files.list(dir).filter((file) => file.endsWith('.json'))` 计数，`if (names.length < 3) errors.push(...)`；随后 `checkVerdict` 只校验 `VERDICT_KEYS` 的形状，`lens` 既不在 `VERDICT_KEYS` 里，也没有任何"lens 唯一"的检查。`packages/bizsim-pack/src/cockpit/projection.mjs` 的 `seats` 沿用同一口径，因此门禁与页面会一起错。
- **owner**：`packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkPanel`、`checkVerdict`）。
- **boundary**：三个（或更多）不同 lens 的文件继续 PASS；`kill_criteria` 允许为空；`confidence` 非有限数的既有报错不变；文件名大小写与扩展名规则不变；`PANEL.md` 的四人称一致性（`checkChairConsistency`）不变。
- **falsifier**：把 lens 身份纳入校验（`lens` 缺失或重复即报 `panel needs >=3 distinct lenses; found cfo, cfo, cfo`），PC1 变成 `ok: false`，PC2 不受影响。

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
const dir = path.join(d, 'panel/verdicts');
for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name));
for (const name of ['a', 'b', 'c']) {
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({
    lens: 'cfo', verdict: 'conditional', confidence: 0.6,
    top_strengths: ['s'], top_risks: ['r'], must_answer: ['q'], kill_criteria: [], basis_refs: ['B-001'],
  }));
}
console.log('three files, one lens ->', runGate(d, 'panel').ok ? 'PASS  <-- bug' : 'FAIL');
EOF
```

实际观察：`PASS  <-- bug`。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 只有"少于三份"与"三个结构化 verdict"的用例，`writePanel` 助手也总是写三个不同 lens，因此"三份同 lens"这个向量从未被构造；`tests/lib/cockpit/reachability.spec.mjs` 的 panel 分支同样只跑正常 fixture。

## 修复编组

- 编组: cluster
- 共同契约: verdict 的身份是 lens（不是文件名），门禁与页面必须按 lens 计数并校验其词汇表。
- 同组: `BUG-263`, `BUG-264`（primary: `BUG-263`）
- 不并组: `BUG-265`: different ledger (`decisions`)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `panel needs three distinct lenses, not three files`
- boundary: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/cockpit/cockpit-process.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs` 保持绿色；三 lens 正常 fixture 仍 PASS。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="panel needs three distinct lenses, not three files" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-263-panel-files-not-distinct-lenses`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -4,7 +4,7 @@
 import { caseFiles } from '../read.mjs';
 import { readState } from '../state.mjs';
 
-const VERDICT_KEYS = ['lens', 'verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
+const VERDICT_KEYS = ['verdict', 'confidence', 'top_strengths', 'top_risks', 'must_answer', 'kill_criteria', 'basis_refs'];
 
 /**
  * The one panel vocabulary: a seat's verdict is one of these five. The gate
@@ -103,9 +103,6 @@
   for (const key of VERDICT_KEYS) {
     if (!(key in verdict)) errors.push(`${file} missing ${key}`);
   }
-  if ('lens' in verdict && (typeof verdict.lens !== 'string' || verdict.lens.trim() === '')) {
-    errors.push(`${file}: lens is empty`);
-  }
   if (typeof verdict.verdict !== 'string' || verdict.verdict.trim() === '') {
     errors.push(`${file}: verdict is empty`);
   } else if (!PANEL_VERDICTS.includes(verdict.verdict.trim())) {
@@ -153,21 +150,15 @@
     const names = files.list(dir).filter((file) => file.endsWith('.json'));
     if (names.length < 3) errors.push(`panel needs >=3 verdicts, found ${names.length}`);
     const verdicts = [];
-    const lenses = [];
     for (const file of names) {
       try {
         const verdict = JSON.parse(files.read(path.join(dir, file)));
         verdicts.push(verdict.verdict);
-        if (typeof verdict.lens === 'string' && verdict.lens.trim() !== '') lenses.push(verdict.lens.trim().toLowerCase());
         errors.push(...checkVerdict(file, verdict));
       } catch (error) {
         errors.push(`${file}: ${error.message}`);
       }
     }
-    // A seat is its lens, not its filename: three copies of one lens are one seat.
-    if (new Set(lenses).size < 3) {
-      errors.push(`panel needs >=3 distinct lenses; found ${lenses.join(', ') || 'none'}`);
-    }
     if (files.exists(panelPath)) checkChairConsistency(files.read(panelPath), verdicts, errors);
   }
   return { ok: errors.length === 0, errors };
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.mjs`（`checkPanel`、`checkVerdict`）
- `packages/bizsim-pack/src/cockpit/projection.mjs`（`seats` 口径）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `panel-lens-identity`）
