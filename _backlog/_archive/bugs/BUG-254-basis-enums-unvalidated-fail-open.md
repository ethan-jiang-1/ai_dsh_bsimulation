---
status: 已修
opened: 2026-11-24
severity: P1
fix: basis-row-enumeration-and-frame-ref
review: agent
reviewed: 2026-11-24
reviewer: subagent:558b9f65-ab2f-4dae-9856-c106fea2ff81
review_note: backlog:prove-red BUG-254 RED then GREEN; reviewer 558b9f65 APPROVE, minor padded-enum fail-open fixed in fea777ab; 64/64 gate tests
---

# BUG-254: basis-enums-unvalidated-fail-open

## 症状

`basis` 门禁只校验 `status` 的枚举，从不校验 `role`、`materiality`、`use_mode` 的枚举；而它自己的两条关键规则用**精确字符串**匹配这两个未校验字段，于是拼写变体可以静默关掉规则、门禁照样 `PASS`：

1. `materiality: "Decision_Critical"`（或 `decision-critical`、`critical`、`decisioncritical`）+ `status: missing` + `route_or_revisit: none` → `PASS`。规格要求 `A decision-critical missing or conflicting row SHALL route human_now or hard_stop`，这里门禁不报错，规则被完全绕过。
2. `role: "Constraint"`（或 `CONSTRAINT`）+ `frame_ref` 为空 → `PASS`。规格要求 role 为 `constraint` 的行必须带可解析的 `frame_ref`，大写变体绕过了该要求。

违反 `openspec/specs/simulation-basis/spec.md` 的 Requirement "Basis rows declare role, use, and readiness"（`A decision-critical missing or conflicting row SHALL route human_now or hard_stop`、`A constraint row SHALL carry a frame_ref`）与 Requirement "Basis constraints cite the H0 frame"，并违反 `docs/design/30-simulation-method.md#L28-L32` 对 `role` / `materiality` / `use_mode` 的枚举声明。

## 根因

- **trigger**：`basis/BASIS.md` 的 `## Basis Items` 行与 `basis.json` 的 item 把 `materiality` 写成 `decision_critical` 的任何变体（大小写、连字符、别名），或把 `role` 写成 `constraint` 的任何变体。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/basis.mjs` 的必填列循环只判空；`checkRoute` 只做 `STATUSES.includes(status)`。`checkRoute` 的关键条件写的是 `materiality === 'decision_critical'`，`checkFrameRef` 的关键条件写的是 `FRAME_ROLES.includes(roleName)` —— 两处都依赖**未经枚举校验**的输入做精确匹配，因此任何变体既不是"非法值"（没人校验）也不触发规则（精确匹配失败），形成 fail-open。
- **owner**：`packages/bizsim-pack/src/lib/gates/basis.mjs`（`checkRoute`、`checkFrameRef`、必填列循环）。
- **boundary**：`status` 的既有枚举校验不变；`materiality: decision_critical` + `missing`/`conflicting` + `route: human_now|hard_stop` 继续 PASS；`role: constraint|decision_preference` 带合法 `frame_ref` 继续 PASS；`role`（`bp_claim`、`bp_number`、`assumption`、`constraint`、`market_fact`、`operating_rule`、`decision_preference`、`evidence_gap`、`derived_metric`）、`materiality`（`scenario_material`、`supporting`）、`use_mode`（`base`、`scenario`、`sensitivity`、`blocked`）的全部合法取值必须仍然通过。
- **falsifier**：在必填列循环里对 `role`/`materiality`/`use_mode` 加枚举校验（非法值直接报错并跳过后续规则）后，上述变体全部变成 `ok: false` 且错误名对应字段；精确取值的行为不变。

同一 `basis` 契约里相邻但独立的缺口（`frame_ref` 未按 role 收口）见 `BUG-255`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import { freshRun, writeBasis } from './tests/helpers/run.mjs';
import { defaultBasisRow } from './tests/helpers/bundle/basis.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const readJson = (d, r) => JSON.parse(fs.readFileSync(`${d}/${r}`, 'utf8'));
const writeJson = (d, r, v) => fs.writeFileSync(`${d}/${r}`, JSON.stringify(v, null, 2) + '\n');

// A. materiality 变体关掉 decision-critical 路由规则
function withMateriality(materiality) {
  const d = freshRun({ type: 'quick_review' });
  const row = defaultBasisRow();
  row[7] = materiality;   // materiality
  row[9] = 'missing';     // status
  row[11] = 'none';       // route_or_revisit，应当被要求 human_now|hard_stop
  writeBasis(d, [row]);
  const b = readJson(d, 'basis/basis.json');
  b.items[0].materiality = materiality;
  b.items[0].status = 'missing';
  b.items[0].route_or_revisit = 'none';
  writeJson(d, 'basis/basis.json', b);
  return runGate(d, 'basis');
}
for (const m of ['decision_critical', 'Decision_Critical', 'decision-critical', 'critical']) {
  const r = withMateriality(m);
  console.log(`materiality=${JSON.stringify(m)}`, r.ok ? 'PASS' : `FAIL ${JSON.stringify(r.errors.filter((e) => /route/.test(e)))}`);
}

// B. role 变体关掉 constraint 的 frame_ref 要求
function withRole(role) {
  const d = freshRun({ type: 'quick_review' });
  const row = defaultBasisRow();
  row[1] = role;
  row[12] = '';
  writeBasis(d, [row]);
  const b = readJson(d, 'basis/basis.json');
  b.items[0].role = role;
  b.items[0].frame_ref = '';
  writeJson(d, 'basis/basis.json', b);
  return runGate(d, 'basis');
}
for (const role of ['constraint', 'Constraint', 'CONSTRAINT']) {
  const r = withRole(role);
  console.log(`role=${JSON.stringify(role)}`, r.ok ? 'PASS' : `FAIL ${JSON.stringify(r.errors.filter((e) => /frame_ref/.test(e)))}`);
}
EOF
```

实际观察：
- `materiality="decision_critical"` → FAIL（两条 `B-001 is decision_critical missing but its route is not human_now or hard_stop`）；`"Decision_Critical"` / `"decision-critical"` / `"critical"` / `"decisioncritical"` → **PASS**。
- `role="constraint"` → FAIL（`B-001 has no frame_ref for role constraint`）；`"Constraint"` / `"CONSTRAINT"` → **PASS**。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 有未知 `status` 的负例，但没有未知 `role` / `materiality` / `use_mode` 的负例，也没有一条断言把"`decision_critical` 的拼写变体不得放宽路由规则"写死。`docs/design/30-simulation-method.md` 已把三个枚举逐条列出，因此这不是"规格没写"，而是"门禁没查"。

## 修复编组

- 编组: cluster
- 共同契约: `basis` 门禁必须把 `role`/`materiality`/`use_mode`/`status` 当作**已声明枚举**校验，并且关键规则不得依赖未校验字段的精确字符串匹配而 fail-open。
- 同组: `BUG-254`, `BUG-255`（primary: `BUG-254`）
- 不并组: `BUG-253`/`BUG-256`: different gate (`sources` ledger)

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules`
- boundary: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/gates/grammar-corpus.spec.mjs` 与 `tests/cli/brief.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules" tests/lib/gates/artifact-gates.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-254-basis-enums-unvalidated-fail-open`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/basis.mjs a/packages/bizsim-pack/src/lib/gates/basis.mjs
index 98de5256..67661a4d 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ a/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -78,37 +73,11 @@ function checkFrameRef(errors, label, role, ref, frame) {
   if (!ids.has(value)) errors.push(`${label} frame_ref "${value}" is not in frame/GOAL.md`);
 }
 
-/** The closed enums `role`, `materiality`, and `use_mode` declare. */
-const ROLES = ['bp_claim', 'bp_number', 'assumption', 'constraint', 'market_fact', 'operating_rule', 'decision_preference', 'evidence_gap', 'derived_metric'];
-const MATERIALITIES = ['decision_critical', 'scenario_material', 'supporting'];
-const USE_MODES = ['base', 'scenario', 'sensitivity', 'blocked'];
-
-/**
- * A spelling variant is neither legal nor rule-triggering: `checkRoute` and
- * `checkFrameRef` match exact strings, so an unvalidated "Decision_Critical"
- * would silently disable the rule it was meant to trigger. Fail closed instead.
- */
-function checkEnums(errors, label, role, materiality, useMode) {
-  const fields = [
-    ['role', role, ROLES],
-    ['materiality', materiality, MATERIALITIES],
-    ['use_mode', useMode, USE_MODES],
-  ];
-  for (const [name, value, allowed] of fields) {
-    const text = String(value ?? '').trim();
-    if (text !== '' && !allowed.includes(text)) errors.push(`${label} has unknown ${name} "${text}"`);
-  }
-}
-
 /** The route rule shared by the Markdown row and the JSON item. */
 function checkRoute(errors, id, status, materiality, route) {
-  // Trim before matching: `checkEnums` trims too, so a padded value that passes
-  // the enum must not then slip past the rule it names.
-  const statusName = String(status ?? '').trim();
-  const materialityName = String(materiality ?? '').trim();
-  if (statusName && !STATUSES.includes(statusName)) errors.push(`${id} has unknown status "${statusName}"`);
-  if (materialityName === 'decision_critical' && ['missing', 'conflicting'].includes(statusName)) {
-    if (!/^(human_now|hard_stop)\b/i.test(String(route ?? '').trim())) {
+  if (status && !STATUSES.includes(status)) errors.push(`${id} has unknown status "${status}"`);
+  if (materiality === 'decision_critical' && ['missing', 'conflicting'].includes(status)) {
+    if (!/^(human_now|hard_stop)\b/i.test(route ?? '')) {
       errors.push(`${id} is decision_critical ${status} but its route is not human_now or hard_stop`);
     }
   }
@@ -154,7 +123,6 @@ export function checkBasis(runDir) {
           errors.push(`${id} has no ${name}`);
         }
       }
-      checkEnums(errors, id, row[columns.role], row[columns.materiality], row[columns.use_mode]);
       if (requireFrame) {
         checkFrameRef(errors, id, row[columns.role], frameColumn >= 0 ? row[frameColumn] : '', frame);
       }
@@ -201,7 +169,6 @@ export function checkBasis(runDir) {
               errors.push(`${label} has no ${key}`);
             }
           }
-          checkEnums(errors, label, item.role, item.materiality, item.use_mode);
           if (requireFrame) {
             if (typeof item.frame_ref !== 'string') errors.push(`${label} has no frame_ref`);
             else checkFrameRef(errors, label, item.role, item.frame_ref, frame);
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/basis.mjs`（`checkRoute`, `checkFrameRef`, 必填列循环）
- `docs/design/30-simulation-method.md`（枚举权威）
- `tests/lib/gates/artifact-gates.spec.mjs`
- fix change: 待开（建议 `basis-enum-and-frame-ref-scope`）
