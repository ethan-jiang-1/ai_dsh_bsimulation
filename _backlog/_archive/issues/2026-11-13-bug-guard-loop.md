---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: Omission loop: date-gated section + permanent-regression asset check; three new red cases; the three recurrences cite existing regressions.
---

# Issue: bug→守卫回路：每张 bug 卡回答"哪条检查本该红"

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：[test-evidence-shape](2026-11-13-test-evidence-shape.md) 的剩余两项之一；[why-bugs-escape](../research/2026-11-13-why-bugs-escape/README.md) 的"未做"
>
> **一句话**：修完一个 bug 只证明洞被堵上；只有回答"**哪条检查本该红却没红**"，并把它变成一条永久回归资产，才算增加了分辨力。现在 bug 卡的 `根因`/`修好判据` 不问这一句，于是同一检查面 8–9 天复发三次。

## 问题与期望结果

现状：bug 卡有 `## 根因`、`## 修好判据`，但没有"本该红的检查"字段；修好判据通常写"症状消失 + `pnpm test` 绿"。研究（[census](../research/2026-11-13-dsh-test-strategy/2026-11-13-test-census.md) §5）记录了三组复发：

| 复发 | 前一次 | 后一次 | 间隔 |
|---|---|---|---|
| doctor skill-root | 2026-11-03 | 2026-11-12 | 9 天 |
| init 写入先于校验 | 2026-11-04 | 2026-11-12 | 8 天 |
| 覆盖率门口径 | 2026-11-03 | 2026-11-12 | 9 天 |

**期望结果**：bug 卡多一个必须回答的空格，并把答案落成永久资产：

- `## 本该红的检查`：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；没有就写"没有，这是新面"。
- `## 修好判据` 加一行：永久回归资产（文件 + 用例名），或 `direct: <reason>`。
- `pnpm openspec:check` 对 **P0/P1** 的 bug 卡校验两字段非空；空着不能归档。
- 三组复发各补一条回归（可以在 change 里补，也可以另卡）。

## 当前情况

- 36 张归档 bug 卡、26 张 2026-11-12/13 波次卡；13 张客户端、6 张守卫判据、3 张生命周期。
- `checks/gates/openspec.mjs` 已校验 bug 卡的 `repair`/`fix` 字段，但没有这两项。
- `checks/backlog/templates/bug.md` 没有这两个 section。
- 研究结论：加"空格"比加"提醒"有效；但空格会被填成作文，需要抽样复核。

## 未决问题

1. 只对 P0/P1 强制，还是全量？建议 P0/P1 强制，P2 评审建议（避免拖慢小修）。
2. 永久回归资产的格式：`file :: test title`？`spec-trace` 已有 `file :: title` 的先例，复用。
3. 现有归档卡是否回填？建议不回填（历史不重写），只对 live 卡和新卡生效。
4. 抽样复核的频率：每季 3 张？放进 `_backlog/AGENTS.md` 还是一张 trigger？

## 下一步

- 本卡 `待落地` 后开 change `bug-guard-loop`：模板 + gate + 负例 + `_backlog/AGENTS.md` 一句 + 三条复发回归。
- 负例：一张 P1 bug 卡缺 `本该红的检查` → gate 红；填上并指向一个不存在的测试 → 红；指向真实测试 → 绿。

## 方案与取舍

- **空格 > 提醒**：模板字段 + 门禁，才能让"没答"有代价；文档提醒读过就忘（why-bugs-escape 的结论）。
- **只对 P0/P1**：全量会让小修变重，且 P2 的漏通常由更高层证据兜住。
- **资产要具名**：写"补了测试"不算；要 `file :: test title`，与 spec-trace 同一文法。
- **不做的**：不回填历史卡；不把字段做成自由文本作文（需要抽样）。

## 验收标准

1. `checks/backlog/templates/bug.md` 含 `## 本该红的检查` 与 `## 修好判据` 的资产行。
2. `pnpm openspec:check` 对 P0/P1 bug 卡：缺字段、空字段、指向不存在测试 → 红；完整 → 绿。
3. 三组复发各有一条回归，并在卡里点名。
4. `_backlog/AGENTS.md` 的 Guards 节加一句；`docs/testing.md` 的"学习回路"或 See also 指向。
5. `pnpm test` / `pnpm test:coverage` / `pnpm verify:fast` 绿。

## Change map

- change_count: 1
- changes: `bug-guard-loop`
- why_this_many: 模板、门禁、负例、三条回归是同一份契约；只改模板没有门禁，只改门禁没有资产。
- not_split_because: "问一个问题"和"让没答有代价"必须同批，否则字段会被写成作文。
- landing_order: `bug-guard-loop`

## 落地关联

- change: `bug-guard-loop` (archived 2026-11-13)
