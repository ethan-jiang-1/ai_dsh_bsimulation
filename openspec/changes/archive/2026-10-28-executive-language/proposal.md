# Proposal: executive-language

## Why

管理者读到的输出目前是三套语言：壳按部署可为英文，产品文案中文，而模型写出的 panel verdict、crux 理由、FINAL brief 区大量是英文。同一份交付里三种语域并存，管理者会把它归类为"技术工具"，而不是"决策系统"。

同时，对话里的阶段汇报没有固定结构：有时是一段过程叙述，有时是工具调用后的空白，有时把内部阶段号和 gate 名直接抛给用户。管理者无法在 30 秒内判断"走到哪、结论是什么、需要我做什么"。

触发来自 [issue 2026-10-28-executive-ux](../../../../_backlog/_archive/issues/2026-10-28-executive-ux.md) 与 [方案第 2、5.4、5.5、7 节](../../../../_backlog/_archive/research/2026-10-28-executive-ux/2026-10-28-executive-ux.md)。本 change 只改"人读到的文字与对话形态"，不改界面渲染（C2）与一页纸导出（C3）。

## What Changes

- 5 个 preset 的人设增加一条硬规则：面向用户的文字用简体中文，标识符、枚举、文件名、代码保持英文。
- 新增 `workspace/templates/run/reference/COMMUNICATION.md`：阶段简报 5 行模板、H0/H1/H2 决策卡模板、异常与收尾模板、禁用词表。
- Lead 的人设引用该文件；`workspace/AGENTS.md` 的 detail 索引增加一行，case 的 `README.md` 路径映射跟随。
- 明确不做：不改 cockpit 渲染与投影；不做一页纸导出；不改壳语言（部署配置）；不遮蔽宿主工具卡；不新增状态、schema 或第二写入口。

## Capabilities

### New Capabilities

- none: `run-protocol` already owns checkpoint asks and the run's user-facing protocol.

### Modified Capabilities

- `run-protocol`: user-facing output language, the five-line phase brief, and one decision card per checkpoint.

## Impact

- Owner files: `packages/bizsim-pack/presets/{lead,analyst,critic,panelist,validator}/preset.patch.yml`; `packages/bizsim-pack/workspace/templates/run/reference/COMMUNICATION.md`; `packages/bizsim-pack/workspace/AGENTS.md`; `packages/bizsim-pack/workspace/templates/run/README.md`.
- Compatibility: preset text and a new reference file only; no state, schema, or gate change; existing cases keep their copied reference and are unaffected.
- Acceptance: `tests/contracts/executive-language.test.mjs` proves the five presets carry the rule and the communication file carries the templates; one real run transcript is read against the five-line shape and the three cards.

## Decomposition

- source_issue: `2026-10-28-executive-ux`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: the issue spans three capability contracts — `run-protocol` (what the run says to a human), `cockpit` (how the surfaces render it), and `decision-brief` (the portable one-pager). Each has its own delta spec and acceptance.
- not_split_because: the three share one problem statement and one read-through standard; splitting by file or task would create artificial changes.
- landing_order: executive-language -> executive-cockpit -> decision-pack

## Change Focus

- primary owner: preset personas and the run communication reference
- seam: protocol
- bounded question: can a manager get the phase conclusion and the three checkpoint cards from the conversation without reading engineering detail?
- adjacent contracts: cockpit copy boundary (design/45), finite checkpoint options (run-protocol), the single state writer (`bsim`)
- evidence seam: `tests/contracts/executive-language.test.mjs` plus one real run transcript read against the templates
- not in scope: UI rendering, one-pager export, host shell locale, tool-card replacement
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: the Lead persona and `workspace/AGENTS.md` detail index both name `reference/COMMUNICATION.md`
- earliest capture layer: the Lead persona points at the reference; the detailed template lives in the case reference copy
