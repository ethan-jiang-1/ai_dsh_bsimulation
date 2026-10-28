# Issue: 数据卡与代码的九处对不上（反向审计）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

一次"文档当主张、代码当检查"的反向审计（subagent，只读）发现数据卡与
shot 67/50/70 共九处对不上。其中八处是文档错，一处是实现字段错（已单独立卡
`2026-10-28-export-exclusion-list`）。

期望：数据卡只写代码真正做的事；路径、写者、gate 名、字段名都能在代码里对上。

## 当前情况

已修（本卡）：1. "bsim 只回写 brief region 与 history"是错的——`calc` 改写 `scenarios/model.json`，`research` 写 `research/*` 并更新 `basis/sources.json` + Sources 表，`brief --write` 还写 `DECISION.json`，`rerun` 移动 `history/`。2. `pev/c/` 与 `candidate-plan` 不存在——真实是 `candidates/<id>/pev/c/iter-<n>/` 与 `plan` gate。3. R6 的"case 内无绝对路径"过宽——只有 `checks.md`/`TRACE.md` 过 `portableCaseText`，用户写的 `journal.md`/`FEEDBACK.md` 原样保留。4. 缺 `assessment/DECISIONS.md`、`panel/brief.md`，且 `research/` 不在 case map 与 `CASE_MAP_PATHS`。5. `logs/checks.md` 写者漏了 `rerun`/`archive`/`restore`/`accept-pack`/`migrate-case`。6. `journal.md` 写者不是"agents"，`bsim` 也写。7. `BP.source.json` 的键是 `sha256`，不是 `bp_sha256`。8. `bsim setup` 会创建 home 与 case root（空目录），白名单证明只覆盖 home。

## 未决问题

none: 全部是文档对齐。

## 下一步

已改：80、67、50、70、pack README、case map 模板与 `CASE_MAP_PATHS`。0 change。

## 方案与取舍

- **按代码改文档，不改代码**：除了 export manifest（单独卡），其余都是文档/模板错。
- **R6 收窄而不是清洗 FEEDBACK**：用户写的路径是用户内容，清洗会篡改证据。
- **case map 补 `research/`**：init 会创建它，地图不该漏。

## 验收标准

- 80 的 Phase artifacts 表每个 writer/location/gate 与代码一致。
- 67 R6 只声称 checks/TRACE 可携带。
- 50/70 的 checks 与 journal 写者列表完整。
- doc-contract 的 case-map 测试通过；`pnpm test` 绿。

## 触发词扫描

活跃触发词逐条过：与文档准确性无关，不触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 纯文档/模板修正，没有可观察行为变化（case map 是静态资产）。
- not_split_because: 九处是同一张地图的同一个问题：文档落后于代码。
- landing_order: 80 -> 67 -> 50/70 -> case map -> README -> 关闭本卡。

## 落地关联
- change: none (docs/template-only; the only code defect is the export card)
