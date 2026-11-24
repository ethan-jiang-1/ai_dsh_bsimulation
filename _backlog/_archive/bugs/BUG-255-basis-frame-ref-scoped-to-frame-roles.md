---
status: 已修
opened: 2026-11-24
severity: P2
fix: basis-row-enumeration-and-frame-ref
review: agent
reviewed: 2026-11-24
reviewer: subagent:558b9f65-ab2f-4dae-9856-c106fea2ff81
review_note: backlog:prove-red BUG-255 RED then GREEN; frame_ref requirement scoped to v3+ runs after review
---

# BUG-255: basis-frame-ref-scoped-to-frame-roles

## 症状

`basis` 门禁接受"非 frame role 却带 `frame_ref`"的行：`role: bp_number` 的 `B-001` 同时写 `frame_ref: FC-1`（`FC-1` 在 `frame/GOAL.md` 里真实存在）时，门禁返回 `{ ok: true, errors: [] }`。

违反 `openspec/specs/simulation-basis/spec.md` 的 Requirement "Basis constraints cite the H0 frame"（`#L150-L155`）：

- `Any non-empty frame_ref SHALL resolve; other roles SHALL leave it empty.`

当前只实现了前半句（空引用必填、非空引用必须解析），后半句（非 frame role 必须留空）没有任何检测。

## 根因

- **trigger**：`basis/BASIS.md` 与 `basis.json` 中某个 `role` 不在 `['constraint', 'decision_preference']` 内的 item 携带非空 `frame_ref`，且该引用能在 `frame/GOAL.md` 里解析到。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/basis.mjs` 的 `checkFrameRef` 只处理两个分支 —— `value === ''` 时对 frame role 报"缺 frame_ref"，`value !== ''` 时统一做格式与解析校验 —— 从不判断"当前 role 是否允许携带 `frame_ref`"。因此多余绑定被当成合法绑定放行。
- **owner**：`packages/bizsim-pack/src/lib/gates/basis.mjs`（`checkFrameRef`，以及调用它的 Markdown 行与 JSON item 两条路径）。
- **boundary**：`role: constraint` / `decision_preference` 带可解析 `frame_ref` 继续 PASS；带不可解析 `frame_ref` 继续 FAIL（既有 `"FC-9" is not in frame/GOAL.md` 行为不变）；`role: constraint` 留空继续 FAIL；非 frame role 留空继续 PASS；`frame_ref` 列在 v3+ 缺失时的既有报错不变。
- **falsifier**：在 `checkFrameRef` 里对非 `FRAME_ROLES` 的非空 `frame_ref` 追加错误（例如 `<id> has a frame_ref for role <role>, which must be empty`）后，同一复现变成 `ok: false`，而 `role: constraint` + 合法 `FC-1` 仍 PASS。

与 `BUG-254` 的区别：`BUG-254` 是**未校验枚举**让规则匹配失败（拼写变体）；本卡是 role 拼写完全正确、引用也完全合法时，规格"其他 role 必须留空"这句没有被实现。两者在同一次修复里可以一起收口，但 falsifier 不同。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import { freshRun, writeBasis } from './tests/helpers/run.mjs';
import { defaultBasisRow } from './tests/helpers/bundle/basis.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const readJson = (d, r) => JSON.parse(fs.readFileSync(`${d}/${r}`, 'utf8'));
const writeJson = (d, r, v) => fs.writeFileSync(`${d}/${r}`, JSON.stringify(v, null, 2) + '\n');

const GOAL = `# Goal

## Objective
Decide pricing.

## Intended outcome
A priced plan.

## Decision owner
lead

## Non-goals
nothing

## Risk posture
low

## Success measures

| id | measure | target | horizon | owner |
|---|---|---|---|---|
| SM-1 | margin | 30% | 90d | lead |

## Fixed constraints

| id | constraint | source |
|---|---|---|
| FC-1 | budget cap | BP |

## Decision preferences

| id | preference | tradeoff |
|---|---|---|
| DP-1 | speed | cost |
`;

// role 是 bp_number（非 frame role），却绑定 FC-1
const d = freshRun({ type: 'quick_review' });
const row = defaultBasisRow();
row[12] = 'FC-1';
writeBasis(d, [row]);                       // 只在 Markdown 里写 FC-1
fs.writeFileSync(`${d}/frame/GOAL.md`, GOAL);
const b = readJson(d, 'basis/basis.json');
b.items[0].frame_ref = 'FC-1';              // 两侧一致，排除"视图背离"这个变量
writeJson(d, 'basis/basis.json', b);
console.log(runGate(d, 'basis'));
EOF
```

实际观察：`{ gate: 'basis', name: 'basis', ok: true, errors: [] }`。
对照：把 `role` 改成 `constraint` 并保留 `frame_ref: FC-1` → 仍 `PASS`（合法绑定）；把 `frame_ref` 改成 `FC-9` → `FAIL`（解析校验生效，说明缺的正是 role 收口这一条）。

## 本该红的检查

`tests/lib/gates/frame-binding.spec.mjs` 与 `tests/lib/gates/grammar-corpus.spec.mjs` 覆盖了 `frame_ref` 的"必须存在"和"必须能解析"，没有一条负例把"非 constraint/decision_preference 的行不得携带 frame_ref"写进断言；`docs/design/85-artifact-grammar.md` 也不负责列语义，所以这条只在 spec 里写着、没有实现也没有测试。

## 修复编组

- 编组: cluster
- 共同契约: `basis` 门禁必须把 `role`/`materiality`/`use_mode`/`status` 当作**已声明枚举**校验，并且关键规则不得依赖未校验字段的精确字符串匹配而 fail-open。
- 同组: `BUG-254`, `BUG-255`（member；primary = `BUG-254`）
- 不并组: `BUG-253`/`BUG-256`: different gate (`sources` ledger)

## 修好判据

- 永久回归: `tests/lib/gates/frame-binding.spec.mjs` :: `a non-frame role with a resolvable frame_ref fails the basis gate`
- boundary: `tests/lib/gates/frame-binding.spec.mjs` 里既有的 `frame_ref` 用例（缺失、未知、v3 以下不要求）与 `tests/lib/gates/artifact-gates.spec.mjs` 全部保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a non-frame role with a resolvable frame_ref fails the basis gate" tests/lib/gates/frame-binding.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-255-basis-frame-ref-scoped-to-frame-roles`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/basis.mjs a/packages/bizsim-pack/src/lib/gates/basis.mjs
index 98de5256..67661a4d 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.mjs
+++ a/packages/bizsim-pack/src/lib/gates/basis.mjs
@@ -64,11 +64,6 @@ function checkFrameRef(errors, label, role, ref, frame) {
     if (FRAME_ROLES.includes(roleName)) errors.push(`${label} has no frame_ref for role ${roleName}`);
     return;
   }
-  // Spec: "Any non-empty frame_ref SHALL resolve; other roles SHALL leave it empty."
-  if (roleName !== '' && !FRAME_ROLES.includes(roleName)) {
-    errors.push(`${label} has a frame_ref for role ${roleName}, which must be empty`);
-    return;
-  }
   const match = /^(FC|DP)-\d+$/.exec(value);
   if (!match) {
     errors.push(`${label} frame_ref "${value}" is not an FC-* or DP-* id`);
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/basis.mjs`（`checkFrameRef`）
- `tests/lib/gates/frame-binding.spec.mjs`
- fix change: 待开（建议 `basis-enum-and-frame-ref-scope`，与 `BUG-254` 同一 change）
