---
status: 修就绪
opened: 2026-12-25
severity: P2
source: gate
fix: round8-defect-class-truth
family: prototype-key-lookup
---

# BUG-1143: family constructor resolves to Object.prototype: probe says registered, escape-rate count becomes null

## 症状

一张 `family: constructor`（能通过 `CLASS_SLUG`）且 registry 没有该行的 live 卡，让
`summarizeClasses().get('constructor').registered === true`；`probe:defect-class --card` 打印
`registered=true` / “round 1: first round of this class”。gate 随后报的是 placeholder
label/owner/asset/status（继承自 `Object` 的函数没有这些字段），而不是 “not registered”。
escape-rate 中 `bucket.byFamily['constructor']` 是继承的 `Object` 函数，`existing.count += 1` → NaN，
报告 `"count": null`。

```text
$ pnpm exec tsx runtime/bughunt/new-governance/probe-proto.ts
summary.registered = true rounds = 1
gate errors = [ '… families["constructor"] has placeholder …', '… asset is empty …' ]
$ pnpm exec tsx runtime/bughunt/new-governance/probe-proto-escaperate.ts
[{ "family": "constructor", "label": "constructor", "count": null, … }]
```

## 根因

裸中括号查 plain object：`defect-class.ts` 的 `Boolean(ledger.families[card.slug])`，
`escape-rate.ts` 的 `bucket.byFamily[r.family]` / `familyDefs[family]`。`constructor` 是合法 class slug。
边界：普通 slug 不受影响；gate 仍 fail closed（placeholder errors），所以这是 probe/gate 分歧 + NaN 聚合。

owner: `tools/backlog/defect-class.ts` + `probes/analyze/escape-rate.ts`。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-proto.ts
pnpm exec tsx runtime/bughunt/new-governance/probe-proto-escaperate.ts
```

## 本该红的检查

assertion face：新测试从不使用 prototype-key slug；BUG-1093 修过 phase-gates/decisions 的同一模式，
但新的 defect-class reader 与 escape-rate bucket 没有。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: prototype-key-lookup
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `constructor` 作为未注册 family 时 `registered` 必须为 false、count 必须为数字。
- 保持绿色: 正常 family 的注册与聚合不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/defect-class.ts`
- `probes/analyze/escape-rate.ts`
- 来源：Round 8 new-governance hunter。
