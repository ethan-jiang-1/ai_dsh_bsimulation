# Proposal: kickoff-briefing-script

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

用户把 BP 丢进来后第一句话是在检查工作区路由，随后出现文件名、技能名和 `H0`；第一张决策卡先于依据弹出，用户不知道分几步、何时轮到自己。`COMMUNICATION.md` 只有建案后才被读，且没有「开场」一段（2026-10-28 executive-ux 设计过、落地时丢失）。来源卡：`_backlog/issues/2026-12-09-kickoff-briefing-and-stage-spine.md`（本变更为 1/2，另一件是 `stage-spine-copy`）。

## 可观察断言

- 入口: 用户在 BizSim Lead 会话里发出一份 BP 或决策问题，Lead 加载 `start` 技能
- 看到: 第一张决策卡之前出现一段 ≤12 行的开场交底（决策、先看到的发现、五段路线与「需要你」标记），此前的助手文字没有内部词，卡头是人话
- 反例: 删掉 `start` 技能的开场交底步骤或把五段名改掉一个；`tests/contracts/kickoff-briefing.spec.ts` 必须红

## What Changes

- `start` 技能新增「开场一句话」与「开场交底」两步（交底在 H0 卡之前，发现先于卡片），H0 卡头改人话，建案后首个待办用五段名。
- `COMMUNICATION.md` 新增 §0 开场交底（中）与 §8.0（英），阶段简报抬头改 `n/5`，禁用词补 `schema`/`fixture`/「基座」。
- Lead persona 加一句指向开场交底的指针；`basis` 技能的依据授权不再把摘要哈希写给用户。
- 明确不做：不改阶段机、门禁、HITL 次数与顺序（R-017）；不改任何客户端代码与词典（另一变更 `stage-spine-copy`）；不新增 slot/路由/组件/状态文件；不接 DSH plan mode；不承诺分钟数；不声称模型一定照做——活体 n≥3 轨迹验收未采集。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: ADDED「Lead 在第一张决策卡前以开场交底开场」，规定开场交底形状、五段名、建案前禁用词与 `n/5` 抬头。

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `tests/contracts/kickoff-briefing.spec.ts`, `tests/contracts/README.md`, `docs/reference/spec-trace.md`, `snapshots/surface/assembled.json`
- Compatibility: 向后兼容；已建案的旧运行手册里 COMMUNICATION 是建案时的拷贝，不受影响（`bsim accept-pack` 语义不变）；Lead 常驻 patch 仍 ≤ 6,200 B（R-015）。
- Acceptance: `tests/contracts/kickoff-briefing.spec.ts`、`presets.spec.ts`（字节预算）、`carrier-consistency.spec.ts`、`executive-language.spec.ts`、`surface.spec.ts`；`pnpm verify`、`pnpm test`。活体 `probe:trajectory` n≥3：未采集。

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `2026-12-09-kickoff-briefing-and-stage-spine`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Lead 话术载体是 `agent/orchestration` 的一条可独立落地、独立验证的行为；进度条与词典属 `cockpit/ui`，是第 2 个变更。
- not_split_because: `start` 技能、COMMUNICATION、persona 指针、依据授权同属一条「开场交底」行为，拆开会让载体互相矛盾。
- landing_order: 1. kickoff-briefing-script → 2. stage-spine-copy

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
- seam: skill
- bounded question: Lead 在第一张卡之前怎样用不超过 12 行讲清「决策、先看到的、五段路线、何时需要你」，且建案前不泄漏内部词？
- adjacent contracts: `agent/orchestration`「阶段简报与检查点卡」（卡数量与顺序不变）、`run/protocol`（HITL 与状态机不动）、`cockpit/ui`（五段名由下一变更对齐）
- evidence seam: keyless 契约测试读 shipped 载体文字；活体行为靠 `probe:trajectory`，本变更未采集
- not in scope: 客户端进度条与词典；Lead 翻 CLI 源码的问题（另开 bug 卡）；任何门禁/状态机改动
- triggered policies: `openspec/policies/human-decision-boundaries.md`（不改 HITL 边界，仅预告）

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface

## Routing

- class: contract
- single home: `agent/orchestration`
- discovery entry: `start` 技能（Lead 在无案件会话里加载）与 `reference/COMMUNICATION.md`
- earliest capture layer: `tests/contracts/kickoff-briefing.spec.ts`（载体层）
