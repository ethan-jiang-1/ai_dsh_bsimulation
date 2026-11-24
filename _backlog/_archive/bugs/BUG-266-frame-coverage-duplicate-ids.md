---
status: 已修
opened: 2026-11-24
severity: P2
fix: table-integrity
review: agent
reviewed: 2026-11-24
reviewer: subagent:17f5140b-112d-4ed6-8143-cbc4339c1183
review_note: backlog:prove-red BUG-266 RED then GREEN; frame and coverage tables now remember their ids
---

# BUG-266: frame-coverage-duplicate-ids

## 症状

`frame` 门禁的三张 id 表与 `sources` 门禁的 Coverage 表都不检测重复 id；同目录的其它寄存器（`B-*`、`SRC-*`、`D-*`）全都检测。在合法 frame 上追加一行重复 id，门禁照常 `PASS`：

```text
baseline frame: PASS
duplicate FC-1 row   -> PASS
duplicate SM-1 row   -> PASS
duplicate DP-1 row   -> PASS
duplicate Coverage item -> PASS   (sources 门禁)
```

而同族的对照全部会红：

```text
Basis row "B-001" is duplicated        (basis)
Sources row "SRC-1" is duplicated      (sources)
D-001 appears more than once           (assessment)
assessment/DECISIONS.md lists D-001 more than once   (final)
```

影响不是"多一行"本身：

- `frameIds(runDir)`（`packages/bizsim-pack/src/lib/gates/basis.mjs`）把 `FC-*`/`DP-*` 收进 `Set`，两行 `FC-1` 在 `frame_ref` 解析里塌缩成一个，`basis` 的约束绑定因此无法区分"引用了哪个 FC-1"；
- `## Coverage` 的重复 `item` 让"required+missing 必须给出 route"这条规则只在其中一行上生效，另一行可以静默绕过（实测 `| pricing | useful | missing | none |` 与 required 行并存时门禁 PASS）。

`openspec/specs/run-gates/spec.md` 的 `frame` 相关 Scenario 要求动作成功/失败可归因到具体行；`openspec/specs/simulation-basis/spec.md` 的 "## Coverage table SHALL use required|useful and available|partial|missing; a required+missing row SHALL name a route" 以"每一行"为单位。

## 根因

- **trigger**：`frame/GOAL.md` 的 `## Success measures`/`## Fixed constraints`/`## Decision preferences` 出现两行相同 `id`；或 `basis/BASIS.md` 的 `## Coverage` 出现两行相同 `item`。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/frame.mjs` 的 `checkTable` 逐行校验 `idPattern` 与字段占位，从不记账"这个 id 见过"；`packages/bizsim-pack/src/lib/gates/sources.mjs` 的 `checkCoverage` 同样逐行校验 `requirement`/`state`/`route` 而不记账 `item`。两份实现都没有 `Set` 去重，与 `basis`/`sources`/`assessment` 的实现（都维护了 `markdownIds`/`ids`/`seen`）形成不对称。
- **owner**：`packages/bizsim-pack/src/lib/gates/frame.mjs`（`checkTable`）与 `packages/bizsim-pack/src/lib/gates/sources.mjs`（`checkCoverage`）。
- **boundary**：单行 id 的既有校验（`idPattern`、占位值、列缺失）不变；Posture 表的重复检测（本已存在）不变；`SM-*`/`FC-*`/`DP-*` 的不同 id 多行继续 PASS；Coverage 的 `required+missing` 路由规则不变。
- **falsifier**：`checkTable`/`checkCoverage` 各加一个 `Set` 并在重复时报 `<heading> row <id> is duplicated`；四个复现全部变成 `ok: false`，正常 fixture 仍 PASS。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, writeFrame, bsim, freshRun, writeBasis } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const mkFrame = () => { const d = initViaCli('quick_review'); writeFrame(d); bsim(['decide', d, '--type', 'frame_run', '--option', 'confirm', '--owner', 'human']); return d; };
const base = fs.readFileSync(path.join(mkFrame(), 'frame/GOAL.md'), 'utf8');
for (const [label, from, to] of [
  ['duplicate FC-1', '| FC-1 | budget | BP |', '| FC-1 | budget | BP |\n| FC-1 | another | BP |'],
  ['duplicate SM-1', '| SM-1 | gross margin | 0.4 | 12 months | founder |', '| SM-1 | gross margin | 0.4 | 12 months | founder |\n| SM-1 | revenue | 1 | 12m | founder |'],
  ['duplicate DP-1', '| DP-1 | speed | cost |', '| DP-1 | speed | cost |\n| DP-1 | quality | time |'],
]) {
  const d = mkFrame();
  fs.writeFileSync(path.join(d, 'frame/GOAL.md'), base.replace(from, to));
  console.log(label, '->', runGate(d, 'frame').ok ? 'PASS  <-- bug' : 'FAIL');
}
{
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const p = path.join(d, 'basis/BASIS.md');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('| pricing | required | available | none |', '| pricing | required | available | none |\n| pricing | useful | missing | none |'));
  console.log('duplicate Coverage item ->', runGate(d, 'sources').ok ? 'PASS  <-- bug' : 'FAIL');
}
EOF
```

实际观察：四行均为 `PASS  <-- bug`。

## 本该红的检查

`tests/lib/gates/frame-binding.spec.mjs` 与 `tests/lib/gates/artifact-gates.spec.mjs` 覆盖了缺失 id、非法 id、占位字段、跨表误用，但没有一条用例在同一张表里**重复** id；`tests/lib/gates/sources.spec.mjs` 的 Coverage 用例只跑字段枚举与 route 规则。

## 修复编组

- 编组: cluster
- 共同契约: 一张表里被引用的 id 必须唯一；重复即 malformed。
- 同组: `BUG-261`（primary），`BUG-266`
- 不并组: `BUG-260`/`BUG-265`: different namespace (`iter-*` 目录、`DEC-*` 行)

## 修好判据

- 永久回归: `tests/lib/gates/frame-binding.spec.mjs` :: `a duplicated FC, SM, DP, or coverage item fails its table`
- boundary: `tests/lib/gates/frame-binding.spec.mjs`、`tests/lib/gates/sources.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a duplicated FC, SM, DP, or coverage item fails its table" tests/lib/gates/frame-binding.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-266-frame-coverage-duplicate-ids`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/frame.mjs a/packages/bizsim-pack/src/lib/gates/frame.mjs
index d69e11ac..7e9a03cc 100644
--- b/packages/bizsim-pack/src/lib/gates/frame.mjs
+++ a/packages/bizsim-pack/src/lib/gates/frame.mjs
@@ -37,12 +37,9 @@ function checkTable(text, heading, idPattern, fields, errors, { required = true
   }
   const rows = table.data.filter((cells) => cells.some((cell) => cell !== ''));
   if (required && rows.length === 0) errors.push(`## ${heading} has no row`);
-  const seen = new Set();
   for (const row of rows) {
     const id = row[columns.id] ?? '(no id)';
     if (!idPattern.test(id)) errors.push(`${heading} row "${id}" has no matching id`);
-    else if (seen.has(id)) errors.push(`${heading} row ${id} is duplicated`);
-    else seen.add(id);
     for (const name of fields) {
       if (columns[name] >= 0 && placeholder(row[columns[name]])) {
         errors.push(`${heading} ${id} has an empty or placeholder ${name}`);
diff --git b/packages/bizsim-pack/src/lib/gates/sources.mjs a/packages/bizsim-pack/src/lib/gates/sources.mjs
index a7e1f321..2acac2ca 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.mjs
+++ a/packages/bizsim-pack/src/lib/gates/sources.mjs
@@ -158,11 +158,8 @@ function checkCoverage(runDir, errors) {
     if (columns[name] < 0) errors.push(`## Coverage needs a ${name} column`);
   }
   if (!hasSectionContent(files.read(file), 'Coverage')) errors.push('## Coverage has no data rows');
-  const seenItems = new Set();
   for (const row of table.data.filter((cells) => cells.some((cell) => cell !== ''))) {
     const item = row[columns.item] || '(no item)';
-    if (seenItems.has(item)) errors.push(`coverage ${item} is duplicated`);
-    else seenItems.add(item);
     const requirement = row[columns.requirement];
     const state = row[columns.state];
     const route = String(row[columns.route] ?? '').trim();
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/frame.mjs`（`checkTable`）
- `packages/bizsim-pack/src/lib/gates/sources.mjs`（`checkCoverage`）
- `tests/lib/gates/frame-binding.spec.mjs`
- fix change: 待开（建议 `basis-view-parity`，与 `BUG-261` 同一 change）
