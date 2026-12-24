---
status: 修就绪
opened: 2026-12-25
severity: P1
source: audit
fix: round8-defect-class-truth
family: duplicated-rule-owner
---

# BUG-1138: Class-ledger backfill never covered pruned history: host-tool-guard-boundary reads round 0 though 7 archived bugs named it

## 症状

`host-tool-guard-boundary` 有 7 张 `opened: 2026-12-20` 的已归档 bug 卡（frontmatter `family:
host-tool-guard-boundary`，如 git `8c40cc32:_backlog/_archive/bugs/BUG-810-shell-double-quote-escape-desync.md`），
`probe:escape-rate --families` 仍报 `count=7`；但 `probe:defect-class --slug host-tool-guard-boundary`
打印 `cards=0 rounds=0 dates=-`，`summarizeClasses()` 里根本没有这个 class。
一张新卡于是被 `第几轮: 1` 接受且无需升格，实际已是第 2 轮。

```text
$ pnpm exec tsx probes/analyze/defect-class.ts --slug host-tool-guard-boundary
- host-tool-guard-boundary: cards=0 rounds=0 dates=- …
$ pnpm exec tsx probes/analyze/escape-rate.ts --families | grep host-tool-guard-boundary
  - host-tool-guard-boundary: count=7 …
$ pnpm exec tsx runtime/bughunt/new-governance/probe-history-undercount.ts
summary for class: { rounds: 1, dates: [ '2026-12-25' ], count: 1 }
gate errors: []
```

## 根因

e05f2950 的 class 回填只覆盖当时仍在盘的 243 张卡；更早被 GC 剪掉的 BUG-810..856 从未写入 `bugs` 映射。
919c0b38 的 `roundDates` 只从该映射种下，漏掉了 `_backlog/_archive/escape-stats.json` 仍记录的同一 class
（2026-12-20，count 7）。`summarizeClasses` / `roundOrdinal` 只看 `roundDates` + 在盘卡，class 计数为 0。
边界：旧卡仍在盘或已进 `bugs` 映射的 class 计数正确；损失只在回填前被剪掉的历史。

owner: `probes/analyze/defect-families.json`（`bugs`/`roundDates` 回填）+ `tools/backlog/defect-class.ts`
（`summarizeClasses` / `roundOrdinal`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx probes/analyze/defect-class.ts --slug host-tool-guard-boundary
pnpm exec tsx probes/analyze/escape-rate.ts --families | grep host-tool-guard-boundary
pnpm exec tsx runtime/bughunt/new-governance/probe-history-undercount.ts
# actual: cards=0 rounds=0 dates=- ; count=7 ; gate errors: []
```

## 本该红的检查

assertion face：`tests/checks/analyze/defect-class.test.ts` 只断言在盘 60 张卡都能 resolve 且
≥20 个 class 跨 ≥2 个日期；从不把 `roundDates` 与 `escape-stats` / GC ledger 对账。零卡的 class 对
`summarizeClasses` 完全不可见。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: duplicated-rule-owner
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `host-tool-guard-boundary` 在 defect-class 台账里必须 ≥2 轮、含 2026-12-20。
- 保持绿色: 在盘 60 张卡的 class 解析与 ≥20 个跨日 class 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/analyze/defect-families.json`
- `tools/backlog/defect-class.ts`
- `_backlog/_archive/escape-stats.json`
- 来源：Round 8 new-governance hunter。
