# Proposal: research-shelf-gate

## Why

`_backlog/research` 的形状规则（题名 = 目录 + 题名页）目前只写在 README 里，没有任何检查。
上一版按材料类型分 `evidence/` / `reviews/` / `programs/`，就是这样腐烂的：shelf 根落了平铺文件、
归档区没有索引、program README 长成 22KB 正文。

这条形状不是排版问题：研究题的归档判据是「最后一个消费者离开」，消费者写在题名页上。题名页缺行或
与盘上不一致，归档判断就失去依据；索引漏登一个目录，下一个接手的人就看不到这轮研究。2026-10-30
的迁移已经把两个 shelf 整理成题名目录，实测活跃 1 题、归档 37 题五条规则全部 0 违规——现在正是
把规则钉死的窗口。

## What Changes

- 新增 `checks/gates/research.mjs` 的 `checkResearchShape(root)`，由 `checkOpenSpec()` 调用：
  1. shelf 根只允许 `README.md`，出现平铺 `.md` 即失败；
  2. 每个研究题目录必须有 `README.md`，且含 `> 问题：` / `> 消费者：` / `> 产出的卡：` 三行；
  3. shelf 索引必须点名每个题目录；
  4. 题名页必须逐份点名目录内根级的 `.md` 材料（资产按组点名，不逐个要求）；
  5. `candidates/` 不算材料，不参与第 4 条。
- 活跃区与归档区使用同一套规则；`pnpm verify` 与 `pnpm openspec:check` 通过同一个 `checkOpenSpec()`
  入口执行，不新增 gate 名称。
- 更新两份 README 里「形状仍靠人守」的说法，让文档指向门禁而不是指向人。
- 明确不做：材料 frontmatter（`topic` / `intent`）规则（活跃 9 份只有 2 份有、归档 42 份只有 16 份有，
  且没有消费者）；证据质量或判断正确性；任何产品运行行为；新增独立 verify gate。

## Capabilities

### New Capabilities

- none: 仓库门禁，不是产品能力，不产生 delta spec

### Modified Capabilities

- none: 无行为 delta；本 change 只读 `_backlog` 的形状

## Impact

- Owner files: `checks/gates/research.mjs`（新增）、`checks/gates/openspec.mjs`（接线）、`tests/checks/research-shape.test.mjs`（新增）、`_backlog/research/README.md`、`_backlog/README.md`
- Compatibility: 不改变产品行为与 `bsim` 任何命令；`pnpm verify` 多一条对今日仓库为绿的检查；已归档 change 不被重新评级
- Acceptance: 五类失败各有 keyless 用例；对当前仓库零告警（活跃 1 题 + 归档 37 题）；`pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿

## Decomposition

- source_issue: `2026-10-30-research-thread-shape-gate`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一条规则集、一个 owner（`checkOpenSpec`）、一次落地；五条检查共享同一份规则与同一批测试夹具
- not_split_because: 拆开只会让规则漂移；`backlog:status` 的目录扫描修正已于 2026-10-30 随上一轮改动完成，不在本 change 内
- landing_order: `research-shelf-gate`

## Change Focus

- primary owner: `checkOpenSpec()` in `checks/gates/openspec.mjs`，规则体在新模块 `checks/gates/research.mjs`
- seam: gate
- bounded question: 两个 research shelf 是否还保持着让「最后一个消费者离开」可判断的形状？
- adjacent contracts: `_backlog` 卡形状（`checkCardShape`）、两份 shelf 索引、`backlog:status` 的 research 段
- evidence seam: `pnpm verify` / `pnpm test` 的失败夹具；对真实仓库跑一次的零告警
- not in scope: 材料 frontmatter、证据质量、研究结论正确性、产品运行行为
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checkResearchShape()` in `checks/gates/research.mjs`, called from `checkOpenSpec()`
- discovery entry: `pnpm verify` / `pnpm openspec:check` print the failing shelf path and rule
- earliest capture layer: the gate, on every verify run; no runtime capture
