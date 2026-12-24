---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-defect-class-truth
family: state-precondition-omitted
---

# BUG-1142: Editing opened to an already-counted date lowers the round: round 3 becomes round 2 (or 1)

## 症状

归档卡分别 `opened: 2026-12-21` 与 `2026-12-22` 时，一张 `opened: 2026-12-23` 并声明 `第几轮: 3`
的 live 卡会被拒（a third local patch is refused）。把它的 `opened` 改成 2026-12-21 并声明 `第几轮: 2`
（`升格: none` + `局部补丁理由`）→ `classGateErrors` 返回 `[]`。若前几轮都是 live 卡（无 archived/sealed
日期），把 `opened` 回填到第 1 轮日期并声明 `第几轮: 1` 直接通过。

```text
$ pnpm exec tsx runtime/bughunt/new-governance/probe-backdate-archived.ts
2026-12-23 round 3 => [ 'class "fam-a" is in round 3: a third local patch is refused; …' ]
2026-12-21 round 2 => []
$ pnpm exec tsx runtime/bughunt/new-governance/probe-rounds.ts
round-3 card (opened 12-23) errors: [ … refused … ]
backdated card (opened 12-21, declares 1) errors: []
```

## 根因

`roundOrdinal` 把 sealed 日期、全部 archived 日期、`<= opened` 的 live 日期做并集计数：把 `opened`
挪到已存在的日期不增加日期数，2 个 archived 日期 + 本卡 = 2 而不是 3；没有 archived/sealed 日期时
只剩 `<= opened` 的 live 日期，3 直接塌成 1。注释承诺「a live card always counts every archived/sealed
date, whatever its own opened says」，但计数仍以自填日期为下限。
边界：单 archived 日期的 class 已不能回填到 1（上一轮 review fix 仍成立），但第 3 轮拒绝仍可绕开。

owner: `tools/backlog/defect-class.ts`（`roundOrdinal`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-backdate-archived.ts
pnpm exec tsx runtime/bughunt/new-governance/probe-rounds.ts
```

## 本该红的检查

assertion face：backdating 测试只用 2026-12-01（一个不存在的日期）且只断言「不是 1」；
没有回填到已存在日期，也没有全 live class 的用例。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: state-precondition-omitted
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 已出现 ≥2 个轮日期的 class，回填 `opened` 不能把轮次降到 <3。
- 保持绿色: 真正第 1 轮的新 class 仍能声明 1。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/defect-class.ts`（`roundOrdinal`）
- 来源：Round 8 new-governance hunter。
