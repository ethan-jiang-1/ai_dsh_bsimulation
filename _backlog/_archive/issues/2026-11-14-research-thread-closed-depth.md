---
status: 已结
opened: 2026-11-14
type: Task
review: agent
reviewed: 2026-11-14
reviewer: agent:deepseek-v4.1-flash
review_note: Red-first tests: 5 new rules failed before the implementation, 16/16 pass after. Real entry: a nested analysis/raw.md failed pnpm openspec:check with the unknown-subdirectory error, then was removed. Falsifier: removing the branch failed the focused test, then was restored. test:checks 285/285. openspec:check PASS. verify:fast is red only on 3 pre-existing docs-links errors from untracked bug cards; this change adds none. Full pnpm test/verify not run; this is a tooling shape gate.
---

# Issue: research 题的第三层闭合：材料平铺、子目录闭集、索引反向校验

> 来源：[notes-discipline-borrow](../../research/2026-11-13-notes-discipline-borrow/README.md)
> 的 §5.2 / §6（候选 B）。
>
> 结论/去向：补 research shape gate 的深度与索引对称；不新增载体、不改产品行为。
> 一个 tooling change，`skip_specs: true`。

## 问题与期望结果

research 题是三层：`_backlog/research/<thread>/<material>.md`。题名页契约是「材料平铺在
题目录下，材料表逐份点名」，但门禁只读题目录根：

- `checks/gates/research.mjs:43` 的 `materialsOf` 只 `readdirSync` 题目录根并筛 `.md`；
  子目录既不被读、也不被拒；
- `tests/checks/research-shape.test.mjs:151` 的合规样例写入 `candidates/kept.md` 与
  `shot.png`，期望 `ok: true`；门禁对任何子目录都不表态；
- `checks/gates/research.mjs:74` 只查「盘上有、索引没提」，不查「索引提了、盘上不存在」；
- 今天 51 个归档题、1 个活跃题下没有任何嵌套目录，所以这是潜在缺口，不是现症。

DSH 的 `walkAgentNoteTree` 把深度钉死在 3 段（`dsh:scripts/agent-note-tree.ts:67`），
理由是多一层就会让文件「invisible to the walk below」。我们要借的正是这条：**每多一层，
就要有闭集与校验**；否则「材料表 = 题目录的权威清单」在第一次出现 `analysis/` 或
`notes/` 时失效。

**期望结果：** 题目录的深度与子目录是一个闭集；嵌套 `.md` 只有 `candidates/` 合法；
资产组只在 ≥2 个文件时存在；shelf 索引与目录双向一致；题名页仍然逐份点名根材料。

## 当前情况

- 活跃题 1 个：本卡来源的研究题；归档题 51 个（8 个有 frontmatter，43 个 legacy）。
- 盘上嵌套目录 0；现有 10 条 research shape 测试全绿。
- 现有契约的开放措辞在 `_backlog/research/README.md` 的「资产子目录按内容命名，只在
  ≥2 个文件同组时才建」；没有 gate 对应。
- 相关门禁：`checkResearchShape` 同时跑 live 与 archive 两个 shelf；归档区对 legacy 题
  保留三行头回退。

## 未决问题

- `candidates/` 之外是否允许通用 `assets/` 组？还是只留 `diagrams/`、`ux/`？
- `candidates/` 下的 `.md` 是否完全不查 frontmatter（草稿不是材料）？
- 归档 shelf 是否同样要求反向索引，还是只对 live shelf 查？
- 资产组的「≥2 个文件」是否只数 tracked 文件？二进制资产常是本地-only。

这四个问题留给 change 的 `design.md`；本卡只钉住「闭集 + 双向 + 不误伤 legacy」。

## 下一步

`pnpm openspec:new research-thread-depth --issue 2026-11-14-research-thread-closed-depth`，
在 design 里回答上面的四个未决项，先写负例再改 gate。

## 方案与取舍

| 方案 | 做法 | 取舍 |
|---|---|---|
| A 只拍平 | 禁止一切子目录，草稿也放题目录根 | 最简单；但草稿会混进材料表，题名页要逐份点名草稿，反而更难读 |
| B 闭集（推荐） | 允许 `candidates/` + `diagrams/` + `ux/`；其他目录红；资产组 ≥2 文件 | 与 README 现有措辞最接近；新增一个组要同时改 gate 与 README 两份 |
| C 自由目录 + 题名页点名 | 任意子目录，题名页必须点名 | 最灵活；但「点名」会退化成第二份材料表，gate 无法判断哪些算材料，且看不见的文件正是要防的 |

推荐 B。它把「不可见文件」变成红灯，同时保留草稿与资产的既有用法；DSH 借的是
「每层有闭集与校验」，不是「一律禁止」。A 太窄，C 等于不做。

**不做：** 不新增 notes 层、不改 `_backlog/research` 的位置、不把材料改成目录状态；
不碰 `candidates/` 的现有语义。

## 验收标准

- 嵌套 `.md`（非 `candidates/`）变红，错误点名路径与规则；
- 未知子目录（`analysis/`、`notes/` 等）变红；
- `candidates/`、`diagrams/`、`ux/` 在满足 ≥2 文件时通过；单文件资产组变红；
- shelf README 点到不存在的题时变红（反向检查）；现有「索引没提盘上题」仍变红；
- 51 个归档题（含 43 个 legacy）不被误伤；legacy 回退保留；
- `tests/checks/research-shape.test.mjs` 每条新规则至少一个负例；
- `_backlog/research/README.md` 的资产子目录措辞改为闭集，并与 gate 一致；
- `node --test tests/checks/research-shape.test.mjs` 绿；`pnpm openspec:check` 绿；
  `pnpm verify:fast` 的 docs-links 不因本卡新增错误。

## Change map

- change_count: 1
- changes: research-thread-depth
- why_this_many: 一个工具缝：research shape gate + 它的测试 + shelf README；独立可落地，不跨 capability。
- not_split_because: 闭集、反向索引、README 措辞是同一个形状契约的三面；拆开会让 gate 与文档不同步。
- landing_order: research-thread-depth

## 落地关联

- change: `research-thread-depth` (archived 2026-11-14)
