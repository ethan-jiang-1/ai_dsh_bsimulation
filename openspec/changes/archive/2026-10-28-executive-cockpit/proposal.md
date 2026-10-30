# Proposal: executive-cockpit

## Why

Cockpit 已经有决策简报、案件页和过程页，但三个面都是按"数据完备"组织的，不是按"管理者要做的判断"组织的：

- 过程页把 `check:basis FAIL (13)` 与"完成"并排展示。真实案例的 25 行校验记录里有 14 行 FAIL，多为格式修正后重跑；管理者读到的是"失败了 13 次还说完成"。
- Brief 侧栏有推荐、置信、负责人、3 条关键点和 ask，但没有反方摘要、缺口影响、独立验证结果，也没有一句可核对的可靠性。
- 案件页按更新时间平铺，没有"待我决定"的优先序；空态仍是宿主的"描述你想要构建的内容"。

本 change 只改投影与渲染，不改运行状态、不改 gate、不做一页纸导出（C3）。来源是 [issue 2026-10-28-executive-ux](../../../../_backlog/_archive/issues/2026-10-28-executive-ux.md) 与 [方案第 5.2、5.3、5.7 节](../../../../_backlog/_archive/research/2026-10-28-executive-ux/2026-10-28-executive-ux.md)。

## What Changes

- 投影新增派生 `reliability`：证据覆盖、独立评审席位数与分布、独立验证结论；缺文件时逐段降级。
- 过程投影新增阶段叙事：`完成 / 进行中 / 返工 / 阻塞 / 待走 / 不适用`、一句产出摘要、未解决异常；主视图不再出现 gate 代码，技术明细折叠保留原始 gate。
- Brief 增加反方摘要（≤2 条）、缺口（≤3 个，含影响/负责人/期限）、可靠性一行、下一步；关键点显示验证状态与"什么会推翻"。
- 案件页按"待你决定 / 进行中 / 已关闭"分组；空态给"提交 BP / 打开已有案件"。
- 明确不做：不改 `state.json`、不改 gate、不做一页纸导出、不遮蔽宿主工具卡、不自动切换 `conversation.view`、不新增第二写入口。

## Capabilities

### New Capabilities

- none: `cockpit` owns the projection, the tabs, the cases home, and the copy boundary.

### Modified Capabilities

- `cockpit`: derived reliability, narrated process stages, a decision-first brief, and a needs-you cases home.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/projection.mjs`; `packages/bizsim-pack/src/cockpit/process.mjs`; `packages/bizsim-pack/src/client/client.js`; `tests/lib/cockpit/*`; `tests/contracts/cockpit-client.test.mjs`.
- Compatibility: additive projection fields and client rendering; no state, schema, or gate change; old cases degrade per segment (no reliability block, no narrated stage) and stay readable.
- Acceptance: projection tests for `reliability` and stage states; client tests for the four surfaces; one live page render on a real case.

## Decomposition

- source_issue: `2026-10-28-executive-ux`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: the issue spans three capability contracts — `run-protocol` (what the run says), `cockpit` (how the surfaces render), and `decision-brief` (the portable one-pager).
- not_split_because: the cockpit surfaces share one projection and one read-through standard; splitting by tab would duplicate the projection work and the walkthrough.
- landing_order: executive-language -> executive-cockpit -> decision-pack

## Change Focus

- primary owner: the host projection and the four cockpit surfaces
- seam: ui
- bounded question: can a manager answer "where is it, is it sound, what do I decide" from the cockpit without reading gate codes or raw audit strings?
- adjacent contracts: `run-protocol` decisions and phases (read-only), `decision-brief` brief schema (read-only), the single state writer (`bsim`)
- evidence seam: `tests/lib/cockpit/*` plus a live page render and a three-person read-through
- not in scope: one-pager export, host shell chrome, tool-card replacement, a second HITL path
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: the three sidebar tabs and the `conversation.view` decision entry
- earliest capture layer: `src/cockpit/projection.mjs` and `src/cockpit/process.mjs`, then the client renderers
