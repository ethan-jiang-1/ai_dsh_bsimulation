---
status: 修就绪
opened: 2026-12-25
severity: P2
source: gate
fix: round8-defect-class-truth
family: placeholder-predicate-gap
---

# BUG-1144: classGateErrors accepts any non-empty 编组 value despite <solo | cluster>

## 症状

一张 family / 类别 / 第几轮 都合法但写 `- 编组: banana` 的 ready 卡，`classGateErrors` 返回 `[]`。
`readClassClaim` 原样返回字符串，`classGateErrors` 只判 truthy；文档（`openspec/methods/bug-fix.md`）
与 gate 自己的错误文案写的是 `- 编组: <solo | cluster>`。`move.ts` 的 `bugGroupingMode` 只特判字面
`cluster`，其它值都被静默当成非 cluster。

```text
$ pnpm exec tsx runtime/bughunt/new-governance/probe-grouping.ts
[]
```

## 根因

没有对 `['solo','cluster']` 做成员校验（也没有处理 `Cluster ` 这类大小写/空白变体）。
边界：`cluster` 路径仍要求 family slug；这里只是 shape 检查缺口。

owner: `tools/backlog/defect-class.ts`（`classGateErrors` 的 `claim.grouping` 校验）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-grouping.ts
# actual: []
```

## 本该红的检查

assertion face：class 测试只断言「缺 编组 是红的」，从不测非法值。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: placeholder-predicate-gap
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `编组: banana` 必须被判红。
- 保持绿色: `solo` / `cluster` 两个合法值不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/defect-class.ts`
- 来源：Round 8 new-governance hunter。
