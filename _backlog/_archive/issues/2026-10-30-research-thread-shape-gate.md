# Issue: research 研究题形状没有门禁 — 题名页与索引会再次腐烂

> 立卡: 2026-10-30 | 状态: 已结 | 类型: Task

> 来由：2026-10-30 把 `_backlog/research/` 改成「研究题 = 目录 + 题名页」后，形状只靠人守。
> 上一版（按材料类型分 `evidence/` / `reviews/` / `programs/`）就是这样烂掉的：shelf 根落平铺
> 文件、归档区没有索引、program README 长成 22KB 正文。

## 问题与期望结果

`pnpm openspec:check` 只校验 `_backlog/issues` 与 `_backlog/bugs` 的卡形状；
[`_backlog/research`](../research/README.md) 没有任何形状检查。研究题的归档判据是「最后一个消费者
离开」，而消费者写在题名页上——题名页一旦缺行或与盘上不一致，归档判断就失去依据。

本轮要落地的五条形状规则（对齐 deep_research 的 `backlog-liveness`）：

- 活跃 shelf 根只允许 `README.md`，出现平铺 `.md` 即失败；
- 每个研究题目录必须有 `README.md`，且含 `> 问题：` / `> 消费者：` / `> 产出的卡：` 三行；
- shelf 索引必须点名每个题目录（活跃区与归档区各有一份索引）；
- 题名页必须逐份点名目录内的 `.md` 材料（资产按组点名）；
- `pnpm backlog:status` 的 research 段列研究题目录及其 `candidates/`——2026-10-30 已随上一轮改动完成。

材料 frontmatter（`topic` / `intent`）不在本轮，理由见「方案与取舍」。

门禁只证形状，不证证据质量或判断正确性。

## 当前情况

- 2026-10-30 迁移后 `_backlog/research/` 只剩 `README.md` 与
  [一个研究题目录](../research/2026-10-29-bizsim-product-journey/README.md)；`programs/`、
  `evidence/`、`reviews/` 在活跃区已删除。
- 同一天归档区也整批改成题名目录：[`_archive/research/`](../_archive/research/README.md)
  现在是 37 个题名页，不再有 `evidence/` / `reviews/` / `programs/` 与平铺文件。
- 对盘实测（2026-10-30）：活跃 1 题、归档 37 题，五条规则当前都是 0 违规——
  两区都没有平铺 `.md`，每题都有题名页与三行头，两份索引都点名了每个目录，42 份归档材料
  全部被对应题名页点名。门禁可以先绿着进。
- `pnpm backlog:status` 的 research 段已改为列研究题目录（2026-10-30）；`research/programs`
  扫描删除，`tests/checks/backlog-audit.test.mjs` 覆盖了「有 candidates / 无 candidates」两种情形。

## 已决问题（2026-10-30）

- **门禁位置**：落 `checks/gates/openspec.mjs` 的 `checkOpenSpec()`，与 `checkCardShape` 并列，
  不新增独立 gate。`pnpm verify` 的 gate 列表已含 `openspec`，`pnpm openspec:check` 也直接调它，
  一份规则、两条入口，不会漂移。
- **归档区覆盖**：题名页、索引、平铺三类规则对活跃区与归档区都生效。两区今天都是 0 违规，
  没有理由只查一半。
- **frontmatter 规则**：本轮不做。活跃区 9 份材料只有 2 份有 `topic` / `intent`，归档 42 份只有
  16 份有；该规则目前没有消费者（归档判据用的是题名页三行），也不在本卡验收的五类失败里。
  留作独立决定，不硬塞进这次 change。

## 下一步

1. 建 tooling change `research-shelf-gate`（`.openspec.yaml` 带 `skip_specs: true`）；
2. 在 `checks/gates/research.mjs` 写 `checkResearchShape()`，由 `checkOpenSpec()` 调用；
3. 五类失败用例进 `tests/checks/research-shape.test.mjs`；
4. 更新 `_backlog/research/README.md` 与 `_backlog/README.md` 里「形状仍靠人守」的说法；
5. 跑 `pnpm verify` / `pnpm test` / `pnpm openspec:check`，归档 change 并关卡。

## 方案与取舍

- **落 `checkOpenSpec`（已选）**：`pnpm verify` 与 `pnpm openspec:check` 同时覆盖，规则只有一个
  owner。取舍：openspec gate 的职责从「卡形状」扩到「`_backlog` 形状」，名字偏窄，但比第二份规则好。
- **新开一个 verify gate**：定位更贴「结构 gate」，但 `pnpm openspec:check` 就不再覆盖 research，
  两条入口各写一遍规则，正是要避免的漂移。
- **只查活跃区**：归档区已经腐烂过一次；两区都不违规，放弃一半没有收益。
- **frontmatter 一并查（未选）**：要么改 7 份活跃材料，要么给 42 份归档写例外，且没有消费者。
- **不加门禁，只靠 README 约定**：就是上一版的做法，已验证会腐烂。

## 验收标准

- 五类失败各有失败用例：活跃 shelf 平铺文件、缺题名页、缺三行头、索引漏登、材料漏点名。
- 修复后 `pnpm verify`、`pnpm test` 全绿，且对当前仓库零告警（活跃 1 题 + 归档 37 题都不触发）。
- `pnpm backlog:status` 能列出活跃研究题及其 `candidates/`（已有，2026-10-30）。
- 不改变任何运行行为，不新增 gate 名称。

## Change map

- change_count: 1
- changes: `research-shelf-gate`
- why_this_many: 一条规则集、一个 owner、一次落地；五条检查共享同一份规则与同一批测试夹具。
- not_split_because: 拆开只会让规则漂移；`backlog:status` 的目录扫描修正已在 2026-10-30 与其他改动一起完成，不在本 change 内。
- landing_order: `research-shelf-gate`

## 落地关联

- change: `research-shelf-gate` (archived 2026-10-30)
