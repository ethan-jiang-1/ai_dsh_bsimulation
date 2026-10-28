# Issue: 数据卡漏了 case 的分析主体

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`docs/design/80-case-data.md` 的 "Case facts" 表覆盖了元数据与治理事实（state、
identity、decisions、gate audit、BP、FINAL、receipt、derived、session），但**没有
覆盖 case 的分析主体**：frame、basis、scenarios、assessment/DECISION、candidates、
panel、PEV、research、work、history。结果是数据卡回答不了这些最大块内容的问题：

- 谁写？（agents 还是 `bsim`）
- 谁是权威？（文件本身，还是它对应的 gate）
- 什么时候冻结？（basis digest 在 `authorize`）
- 删除/迁移跟谁走？（case 或 schema）

这是 FAQ 24 "一块事实一张卡" 的直接缺口，也是这次复盘最容易被忽略的一类。

## 当前情况

- 代码里这些路径都存在（`frame/GOAL.md`、`basis/*`、`scenarios/*`、
  `assessment/ASSESSMENT.md`、`assessment/DECISION.json`、`candidates/`、
  `panel/*`、`pev/a|c/`、`research/*`、`work/`、`history/iter-*`）。
- 每个都有对应的 gate（`frame`/`basis`/`sources`/`scenario`/`assessment`/
  `candidate-plan`/`pev`/`panel`/`brief`），但卡上没写。
- `bsim brief --write` 是唯一会回写 authored 文件的命令：替换
  `ASSESSMENT.md` 与 `FINAL.md` 的标记区域，并把 `brief_digest` 写进
  `DECISION.json`；写前校验、失败不写。
- `bsim rerun` 把旧迭代移动到 `history/iter-<n>/`，是移动不是复制。

## 未决问题

none: 纯文档补全，没有行为变化。

## 下一步

已落地：80 新增 "Phase artifacts" 一节（10 行表 + 4 条规则），README 的 Data 段
加一行指回数据卡。本卡关闭。

## 方案与取舍

- **按"事实类"分组，而不是每个文件一行**：十行覆盖十类，gate 列承担权威；拆成
  每文件一行会重复同一句 gate 规则。
- **明确 `bsim` 的两个回写点**（brief region、history move）：之前文档说 "bsim
  never rewrites authored artifacts" 是不准确的；现在写成"只写这两个"。
- **不新增 gate**：这些 artifact 的完整性已经由现有 gate 覆盖；本卡只补地图。
- **不把 `work/` 和 `research/` 升成权威**：它们没有 gate，是工作证据。

## 验收标准

- 80 的 "Phase artifacts" 表为每一类给出 writer / location / authority / lifetime。
- 明确 `bsim` 只回写 brief region 与 `history/`，其余 authored 文件不动。
- README 的 Data 段指向该表。
- `pnpm verify` 与 `pnpm test` 绿。

## 触发词扫描

活跃触发词逐条过：T-001/003/006/007/008/009/010/011/012/014/017/018/019/020/021
都涉及新能力或拆分，与"数据卡是否覆盖分析主体"无关，不触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 纯文档补全，没有可观察行为变化。
- not_split_because: 一张表 + 四条规则是同一张地图，拆开只会重复。
- landing_order: 80 -> README -> 关闭本卡。

## 落地关联
- change: none (docs-only data-card completion; no behavior change)
