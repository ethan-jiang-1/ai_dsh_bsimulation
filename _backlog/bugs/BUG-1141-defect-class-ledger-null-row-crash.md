---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-defect-class-truth
family: loose-value-coercion
---

# BUG-1141: loadClassLedger dereferences a null family row and crashes the openspec gate/probe

## 症状

`probes/analyze/defect-families.json` 为 `{"schema":1,"families":{"fam-a":null},"bugs":{}}` 时：

```text
loadClassLedger THREW: Cannot read properties of null (reading 'roundDates')
checkCardShape THREW: Cannot read properties of null (reading 'roundDates')
```

`checkCardShape`（openspec gate 的 per-card 检查，调用处无 try/catch）让整次 gate 运行抛异常终止，
而不是作为 ledger error 报告。非字符串的 `label`/`owner`/`asset`/`status`（如数字）同样会在后面
`.trim is not a function`。probe:defect-class 也走同一 reader。

## 根因

`loadClassLedger` 只校验 JSON 可解析与 `roundDates` 的形状，却先 `(def as …).roundDates` 再判 `def` 非 null；
其注释说「a missing or malformed file reads as an empty ledger」，设计 guard 表也说 malformed 是 ledger
error 不是 throw。边界：文件缺失 / JSON 不可解析已 catch；结构不对的行没有。

owner: `tools/backlog/defect-class.ts`（`loadClassLedger`）↔ `checks/gates/openspec.ts` 调用点。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-null-row.ts
# actual: loadClassLedger THREW … ; checkCardShape THREW …
```

## 本该红的检查

assertion face：`loadClassLedger` 测试只覆盖不可解析 JSON 和坏 `bugs` 值，没有 null / 非字符串 family 行。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— null/非字符串 family 行必须变成 ledger error（gate 打红），不得抛异常打断。
- 保持绿色: 合法 ledger 读取不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/defect-class.ts`（`loadClassLedger`）
- `checks/gates/openspec.ts`（`checkCardShape` 调用链）
- 来源：Round 8 new-governance hunter。
