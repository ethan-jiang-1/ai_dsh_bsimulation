# Issue: research 研究题形状没有门禁 — 题名页与索引会再次腐烂

> 立卡: 2026-10-30 | 状态: 推敲中 | 类型: Task

> 来由：2026-10-30 把 `_backlog/research/` 改成「研究题 = 目录 + 题名页」后，形状只靠人守。
> 上一版（按材料类型分 `evidence/` / `reviews/` / `programs/`）就是这样烂掉的：shelf 根落平铺
> 文件、归档区没有索引、program README 长成 22KB 正文。

## 问题与期望结果

`pnpm openspec:check` 只校验 `_backlog/issues` 与 `_backlog/bugs` 的卡形状；
[`_backlog/research`](../research/README.md) 没有任何形状检查。研究题的归档判据是「最后一个消费者
离开」，而消费者写在题名页上——题名页一旦缺行或与盘上不一致，归档判断就失去依据。

期望结果（对齐 deep_research 的 `backlog-liveness`）：

- 活跃 shelf 根只允许 `README.md`，出现平铺 `.md` 即失败；
- 每个研究题目录必须有 `README.md`，且含 `> 问题：` / `> 消费者：` / `> 产出的卡：` 三行；
- shelf 索引必须点名每个题目录；
- 题名页必须逐份点名目录内的 `.md` 材料（资产按组点名）；
- 材料 frontmatter 首字段 `topic`、次字段 `intent`，不得有 `status`；
- `pnpm backlog:status` 的 research 段改为列研究题目录——现状读
  `_backlog/research/programs/*/candidates`，迁移后恒报 none。

门禁只证形状，不证证据质量或判断正确性。

## 当前情况

- 2026-10-30 迁移后 `_backlog/research/` 只剩 `README.md` 与
  [一个研究题目录](../research/2026-10-29-bizsim-product-journey/README.md)；`programs/`、
  `evidence/`、`reviews/` 在活跃区已删除。
- 同一天归档区也整批改成题名目录：[`_archive/research/`](../_archive/research/README.md)
  现在是 37 个题名页，不再有 `evidence/` / `reviews/` / `programs/` 与平铺文件。
- `pnpm backlog:status` 的 research 段已改为列研究题目录（2026-10-30）；`research/programs`
  扫描删除，`tests/checks/backlog-audit.test.mjs` 覆盖了「有 candidates / 无 candidates」两种情形。
- 归档材料是历史正文，前四份之外多数没有 `topic` / `intent` frontmatter；门禁若覆盖归档，要么
  只对 2026-10-30 之后的新归档生效，要么先把 37 份补 frontmatter（不建议改正文）。

## 未决问题

- 门禁放 `openspec:check` 还是独立 `pnpm verify` gate？后者更贴近「结构 gate」定位，但前者的
  注释已自称 owns 形状规则。
- 归档索引（一题一行）要不要也检查索引点名目录？37 张题名页现在形状一致，这条规则第一次可行。
- 归档材料缺 `topic` / `intent`：门禁覆盖归档时按「新归档才查 frontmatter」还是整批补齐？

## 下一步

1. 按上面五条规则写 `checkResearchShape()`，配 keyless 测试；
2. 跑 `pnpm verify` / `pnpm test` 确认既有仓库仍绿。

## 方案与取舍

- **门禁只查活跃 shelf + 新归档**（倾向）：题名页 / 索引 / 平铺三类规则对两区都成立，frontmatter
  规则只对新归档生效；代价是规则要写清生效边界。
- **门禁连归档一起查 frontmatter**：最严，但要么改 37 份历史正文，要么写 37 个例外；都不划算。
- **不加门禁，只靠 README 约定**：就是上一版的做法，已验证会腐烂。

## 验收标准

- 新增检查对活跃 shelf 平铺文件、缺题名页、缺三行头、索引漏登、材料漏点名五类各有失败用例。
- 修复后 `pnpm verify`、`pnpm test` 全绿，且对当前仓库零告警（37 张归档题名页不应触发 frontmatter 失败）。
- `pnpm backlog:status` 能列出活跃研究题及其 `candidates/`（没有则显式 none）。
- 不改变任何运行行为。

## Change map

- change_count: pending
- changes: none
- why_this_many: 门禁落 `openspec:check` 还是独立 verify gate 尚未定；规则集只有一份，倾向 1 个 change 同时含形状检查与 audit 扫描修正。
- not_split_because: 五条检查共享同一份规则与同一批测试夹具，拆开只会让规则漂移。
- landing_order: 先改 `backlog:status` 的目录扫描（去掉静默 none），再加形状检查与失败用例。
