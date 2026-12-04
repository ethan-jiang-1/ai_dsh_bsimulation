---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-483: groupCases sorts null or undefined updatedAt cases ahead of valid ISO timestamps

## 症状

在 `Cases` 面板渲染案件列表时，若某损坏或降级案件行的 `updatedAt` 为 `null` 或 `undefined`，`groupCases` 会将其排在所有正常带 ISO 时间戳（如 `2026-12-04T00:00:00Z`）的案件最前面（顺序：`case-undef`、`case-null`、`case-valid`）。

## 根因

`groupCases`（`packages/bizsim-pack/src/client/cases.mjs`）使用 `String(right.row && right.row.updatedAt).localeCompare(String(left.row && left.row.updatedAt))` 进行降序排序，未像同文件的 `joinCases` 那样写 `|| ''` 兜底。结果 `null` 与 `undefined` 被转成字面字符串 `"null"` 与 `"undefined"`，在字典序上大于数字开头的时间戳 `"2026-..."`（`'u' > 'n' > '2'`），把缺时间戳或损坏案件顶到列表顶部。

- Boundary：两条都具有合法 ISO 时间戳的案件之间的降序排序不变。
- Falsification：若将 `updatedAt` 分别为 `undefined`、`null` 与 `'2026-12-04T00:00:00Z'` 的三条案件传入 `groupCases`，输出第一条为 `'case-valid'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { groupCases } from "./packages/bizsim-pack/src/client/cases.mjs";
const sorted = groupCases([
  { workspace: { path: "/ws", title: "w" }, row: { path: "/ws/runs/case-valid", slug: "case-valid", updatedAt: "2026-12-04T00:00:00Z", phase: "intake", isRun: true } },
  { workspace: { path: "/ws", title: "w" }, row: { path: "/ws/runs/case-null", slug: "case-null", updatedAt: null, phase: "intake", isRun: true } },
  { workspace: { path: "/ws", title: "w" }, row: { path: "/ws/runs/case-undef", slug: "case-undef", updatedAt: undefined, phase: "intake", isRun: true } },
], "/ws");
console.log(sorted.active.map((x) => x.row.slug));
'
```

实测输出：`[ 'case-undef', 'case-null', 'case-valid' ]`。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 未对 `groupCases` 测试 `updatedAt: null | undefined` 混排时的排序顺序。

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
