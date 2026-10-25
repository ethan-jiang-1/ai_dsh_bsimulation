# Issue: shape v2 closeout — 把 01fc7e8 的“已声明”变成“可验证”

> 立卡: 2026-10-24 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

01fc7e8 把 `class` 取代 `L2/L3`、把模板搬进 `openspec/schemas/bizsim/`、加了 2/4 envelope 和
archive index。方向对、证据真，但 fresh-agent review 发现五处“声明了却没 detector”：

1. `schema: bizsim` 没被 gate 强制：method 的 0-change 行和 `openspec-flow` 测试仍写
   `schema: spec-driven`，`checkChangeShape` 只读 `skip_specs`，两条路径都能过。
2. process gate 的 capability map 只保护六个老 capability；`assessment` / `candidate-plan` /
   `cockpit` 的 spec 缺失不会被它拦住，新检查也没有 negative test。
3. `protected` 仍可被 `approver: operator` / `agent` 通过；`decision: approved | rejected`
   占位能过；`D*` line 不检查；`contract` 不写 `- none:` 也能过。
4. design 只检查 heading，五个 section 全写 `<!-- todo -->` 也能过；`Capabilities` 不解析，
   proposal 声明 1 个而 delta 写 2 个也能过；`What Changes` 的“明确不做”、Change Focus
   字段、Delivery Record 四字段都不检查。
5. `run-protocol-split` 说“5 条 legacy”，但 spec 里有 10 条提到 v7/v8/legacy；验收
   “run-protocol no longer carries any v7/v8 requirement” 用本卡两个 change 达不到。

期望结果：review 的 P1/P2 全部有可观察的 detector 或明确的政策记录；`pnpm verify`、
`pnpm test`、`pnpm openspec:check` 绿；文档、config、method、测试四处不再互相打脸。

## 方案与取舍

- 一个 tooling change（`skip_specs: true`）收口，不按文件拆成四个半绿 change；这些检查共享
  一套 shape fixture，拆开会让每个 change 都重复改同一批测试。
- 先改 gate 与测试，再改文档；文档以改完的 detector 为准，而不是先写“已经强制”。
- `protected` 用可检查的约定：`approver: human: <name>`、`decision: approved`、
  `decision_id: D<n>` 在 `docs/decisions.md` 可解析；`operator`/`agent` 明确拒绝。
- `contract` 明确写 `- none: not a protected surface`；不再允许用完整 approval 冒充
  contract，否则 class 又变成“填了就能过”的标签。
- envelope 不做 retroactive 重判：active change 用 v2；archive 保留 v1，并在 D-line /
  archive README 里写清楚。这样 `config.yaml` 的“tightening 不 invalidate history”
  才不是一句空话。
- archive index 加 `Requirements` 列，`D` 列只匹配精确 change 链接，不再用 capability 名
  模糊匹配；`INDEX.md` 头不再说“edit the archived change”，改说“archive 是 history，
  index 由它派生”。

## Change map

- change_count: 1
- changes: `shape-v2-closeout`
- why_this_many: 一个 admission contract 的收口；schema / process / protected / content / index 共享同一套 detector 和 fixtures
- not_split_because: 拆成四个 change 会让每个 change 都要重复改 `openspec-flow` fixture 和 docs，且中间状态没有任何一个能单独 review 成“shape v2”
- landing_order: 1/1

## 验收标准

- `pnpm openspec:check` 对 `schema: spec-driven`、受保护 change 的 `operator` / `agent` /
  `approved | rejected` / 缺失 `decision_id`、只有 comment 的 design、声明与 delta 目录
  不一致的 proposal、process 表缺行/缺 spec 都返回非零，并各有一条 negative test。
- `pnpm openspec:new --no-issue --no-spec` 生成的 change 能通过 `checkChangeShape`（不再
  被 `source_issue: none: no card...` 卡住）；wrapper 有 temp-dir 测试。
- `openspec schema validate bizsim` 进入 `pnpm openspec:check`，schema 坏了不再只靠手跑。
- `pnpm openspec:index` 幂等；`INDEX.md` 有 `Requirements` 列；`pnpm openspec:check` 对
  stale index 变红。
- `run-protocol-split` 卡点名五条 headline requirement，验收改为“no headline v7/v8
  requirement”，五条 embedded 条款列进后续 `run-protocol-slim` 的范围。
- `docs/00-index.md`、`openspec/changes/archive/README.md`、`openspec/changes/archive/INDEX.md`
  的导航/历史陈述与新的 index、schema、class 一致；`docs/guides/60-dev-loop.md`、
  `docs/evaluation.md`、`README.md`、`checks/README.md`、`openspec/config.yaml` 的 closeout
  都包含 `pnpm openspec:index`。
- `pnpm verify` 9/9、`pnpm test` 全绿、`pnpm openspec:check` PASS；commit 的 Delivery
  Record 写实际跑过的命令，未跑的检查明确写未跑。

## 落地关联

- change: `2026-10-24-shape-v2-closeout` (archived 2026-10-24)

## Trigger scan (closeout 2026-10-24)

None fired; this change edits OpenSpec checks, templates, and docs, not a run,
page, BP, or model behavior.

- T-001 Finance preset: not fired — no Finance calculator need.
- T-003 Monte Carlo: not fired — no distribution request.
- T-005 model-free replay: not fired — no page regression.
- T-006 project baseline: not fired — no second question or corrected BP.
- T-007 advisory mode: not fired — no real advisory request.
- T-008 execution/retro: not fired — no adopted FINAL or execution request.
- T-009 non-BP input: not fired — no real non-BP request.
- T-010 operator profile: not fired — no ≥3-run repeated preference.
- T-011 reopen closed case: not fired — no closed case needs a second round.
- T-012 compass refresh: not fired — no fresh-agent probe showing stale CURRENT.
- T-014 case tree map: not fired — no fresh-agent probe scanning the tree.

