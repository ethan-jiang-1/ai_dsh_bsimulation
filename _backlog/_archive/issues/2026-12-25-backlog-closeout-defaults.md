---
status: 已结
opened: 2026-12-25
type: Task
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-backlog-defaults
review_note: Independent review VERDICT: APPROVED (re-check of eafc6c50 resolved the research-archive wording blocker).
---

# Issue: 把 backlog 的 research→issue→OpenSpec→归档默认流程内化（含 bug 族编组与收口 sweep）

## 问题与期望结果

用户 2026-12-25 明确要求把 backlog 的默认工作流内化，不想每次再提醒 agent 归档：

1. 问题还要预研、调研、实验时，默认先走 `_backlog/research/`；吃透后把结论显式立成 issue。issue 是“这回要实现”的承诺。
2. issue 要容易转成 OpenSpec change：ready 时不仅要问题、验收标准、方案取舍和 Change map，还要有 capability、可观察断言、证据面与明确不做这些 change 种子。
3. change 按 OpenSpec 全流程一口气做完，不许为常规动作停下要确认；最后用 delta spec 归档，并在同一次 closeout 归档 issue/bug 及其不再有活跃消费者的 research。
4. bug 修法按 contract family 合组：一个 change 尽量承载同族 bug，但每张卡保留自己的 RED→GREEN 证据。
5. “收口 / 告一段落”就是 backlog sweep：把已落地的 issue/bug 和无活跃消费者的 research 清干净，不留下待提醒的尾巴。
6. OpenSpec 按顺序加工：默认同时只有一个 active change，前一个归档后再开下一个；`Change map` 的 N 是落地个数，不是并行许可。这样 delta spec 的合并更简单。

期望：这些默认动作写在 agent 每次会读到的地方，并有与现流程一致的机械 guard，后续不再依赖用户点名归档。

## 当前情况

这些要求的大部分语义已散落在现有 owner 文档里：

- `_backlog/AGENTS.md`：五道门、转场、Change map、closeout 的原子归档；
- `_backlog/issues/README.md` 与 `openspec/methods/issues-to-openspec.md`：issue 的 ready guard、capability 与 change 划分；
- `openspec/methods/bug-fix.md`：bug 按 contract family 编组、每卡 prove-red；
- `_backlog/research/README.md`：最后一个消费者离开后整题目录归档。

缺的是把它们变成“默认动作”而不是查得到的手册：research-first 没有写清；issue ready 不要求 OpenSpec 落点材料；没有把“收口”定义为 sweep 的入口；research 归档仍只在 research 册子里靠人记；`待落地` guard 也不检查 change 种子；文档允许 N 个 change，却没有“一次只开一个 active change”的顺序约定。

## 未决问题

无。用户 2026-12-25 已确认上述理解与处理方式（见本卡 `## 方案与取舍`）。

## 下一步

按 `## Change map` 开 1 个 `backlog-closeout-defaults` OpenSpec change：更新各 owner 文档与 issue 模板，给 `待落地` 加共享的 OpenSpec 落点 guard 与测试，跑针对性测试和 verify，最后 closeout 连同本卡一起归档。无需 research：没有未知问题，用户已把规则说定。

## 方案与取舍

已查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：

- **R-047**：不新增 `notes/`、`_backlog/plans/` 或第二决策台账；规则写回既有 owner 文档。
- **R-048**：这是 repo 流程规则，不进 `openspec/specs/`；本 change `skip_specs: true`。
- **R-049**：1 个 issue 对应 1 个 change，不按文档与 guard 拆开。
- **R-050**：bug 仍必须走 fix change 并逐卡 RED→GREEN；合组只改默认动作，不降证据要求。
- `openspec/triggers.md`：无新增触发。

落地决定：

- 默认工作流写进根 `AGENTS.md` 的小段 always-loaded 文字，并让 `_backlog/AGENTS.md`、issue/research README、`openspec/AGENTS.md` 与两个 method 的 owner 文案各自收紧；不新增目录或第二台账。
- issue 加 `## OpenSpec 落点`（capability / 入口 / 看到 / 反例 / 证据面 / 明确不做）。`待落地` 用一个共享 reader 在 `backlog:move` 与 `checkCardShape` 两处都拒绝缺项或占位符，并补正反例测试。
- 不新增自动归档 CLI：当前一手动作仍是 closeout / `git mv`；把「change 归档 = 卡归档」「最后消费者走了 = research 归档」「收口 = sweep」写成默认进入条件与句义，避免再造一套 runner。
- OpenSpec 的 active change 按顺序开工：owner 文档写明默认同时一个 active change，N 个 change 依 `landing_order` 逐个落地、逐个归档；`openspec:new` 看到其他 active change 时给出非阻塞 warning，不把合法例外硬禁掉。
- 不越过既有硬门：`protected` 的 Approval 与 `需要人` 仍停；常规确认不再停。

## OpenSpec 落点

- capability: none: repo workflow docs/tooling，`skip_specs: true`
- 入口: root `AGENTS.md` 的默认流程、`pnpm backlog:move <issue> --status 待落地`、`pnpm openspec:new`、`pnpm closeout -- --apply`
- 看到: issue 缺 `## OpenSpec 落点` 或占位字段时不能变 `待落地`；agent 读到 research-first、同族 bug 合组、change 与卡和 research 一起归档、收口 sweep、active change 串行；已有其他 active change 时 `openspec:new` 发 warning
- 反例: 删掉落点 guard 或字段，对应 test 变红；删掉「收口 = sweep」句，默认文案检查失败
- 证据面: `tests/checks/backlog/backlog-move.test.ts`、`tests/checks/gates/openspec-flow.test.ts`、`tests/contracts/doc-contract.spec.ts`
- 明确不做: 不新增自动归档 runner；不改产品 specs；不改变 bug 的逐卡 prove-red；不新增决策台账或目录

## 验收标准

- AC1: root `AGENTS.md` 与 backlog/openspec owner 文档写清 research 先于 issue、issue 是显式实现承诺、change 归档同次关闭 issue/bug、最后消费者离开即归档 research、`收口` 触发 backlog sweep，且常规归档不再请示用户。
- AC2: issue 模板与 `_backlog/issues/README.md` 有 `## OpenSpec 落点` 的完整 seed；`backlog:move` 与 `checkCardShape` 通过同一 reader 拒绝缺失或占位的 capability/入口/看到/反例/证据面/明确不做。
- AC3: `issues-to-openspec` 把 ready issue 的 OpenSpec 落点纳入 Step 1；`bug-fix` 把「先扫同族候选、默认合组」写成默认，并保留每卡 prove-red 与 `skippedCarried` 未关完的说法。
- AC4: 补正反例测试，`pnpm verify:fast`、相关测试和 `pnpm openspec:check` 通过；`skip_specs: true` 的 change 与这张 issue 在同一 closeout 归档，当前没有需要归档的 research。
- AC5: owner 文档写清默认同时只开一个 active change、N 个 change 顺序落地；`openspec:new` 在另有 active change 时打印非阻塞 warning，并有测试证明 warning 与无 warning 两种情形。

## Change map

- change_count: 1
- changes: backlog-closeout-defaults
- why_this_many: research→issue→OpenSpec→closeout 的默认动作是同一套 repo 流程契约族
- not_split_because: 文档入口、issue seed guard 与 closeout/sweep 句义共享同一条流水线；拆开会让默认流程一半有约束一半没有
- landing_order: backlog-closeout-defaults

## 落地关联

- change: `backlog-closeout-defaults` (archived 2026-12-25)
- AC1: `AGENTS.md` Work defaults; `_backlog/AGENTS.md` Defaults; `openspec/AGENTS.md`
- AC2: `tools/backlog/card.ts` `openSpecSeedErrors`; `tests/checks/backlog/backlog-move.test.ts`; `tests/checks/gates/openspec-flow.test.ts`
- AC3: `openspec/methods/issues-to-openspec.md` Step 1; `openspec/methods/bug-fix.md` clustering
- AC4: `tests/checks/backlog/backlog-move.test.ts` (126 passed); `pnpm verify:fast` PASS; `pnpm openspec:check` PASS
- AC5: `tools/openspec/new-change.ts`; `tests/checks/openspec/new-change.test.ts`
