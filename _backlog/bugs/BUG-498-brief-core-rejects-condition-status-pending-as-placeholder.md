---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-498: brief-core validatePlaceholders rejects valid validation condition status 'pending' as a placeholder

## 症状

在 `assessment/DECISION.json` 的 `instrument.validation.conditions[]` 中按契约填写合法的待处理状态 `status: "pending"` 时，`validateBrief` 与 `writeBrief` 会报 `'status: placeholder value "pending"'` 拒绝通过。

## 根因

`validatePlaceholders`（`packages/bizsim-pack/src/lib/brief-core.mjs`）递归对 `DECISION.json` 内所有字符串字段调用 `isPlaceholderText`（`packages/bizsim-pack/src/lib/document.mjs`），而 `BARE_PLACEHOLDER` 将 `"pending"` 视为占位符文本，误伤了原本表达尚未履行条件的合法枚举状态 `status: "pending"`。

- Boundary：自由文本字段（如 `call.confidence_reason`、`gaps[].gap`、`condition.text`）中的 `"pending"` 占位词继续被拦截；`conditions[].status` 等结构化状态枚举字段不得按占位文本误拒。
- Falsification：若带有 `status: "pending"` 的合法 `validation.conditions` 能通过 `validateBrief` 而不返回 `'status: placeholder value "pending"'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { validateBrief } from "./packages/bizsim-pack/src/lib/brief-core.mjs";
const res = validateBrief({
  schema: "decision-brief/1",
  instrument: { validation: { conditions: [{ id: "C1", severity: "minor", text: "LOI", status: "pending", owner: "Founder", due: "2026-12-20" }] } },
}, { runType: "decision_review" });
console.log(res.errors.filter((e) => e.includes("pending")));
'
```

实测输出：`[ 'status: placeholder value "pending"' ]`。

## 本该红的检查

`tests/` 验证简报条件项时只用了 `status: "satisfied"` / `"open"`，未覆盖与 `"satisfied"` 对应的 `"pending"` 状态值。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
