# Proposal: intake-goal-authority-alignment

## Why

DSH 0.3.0 restricts `create_goal` via `requireDirectHuman` so only turns whose user message carries `source.kind === 'user'` (`directHuman: true`) can create a goal; turns triggered by `ask_user_question` answers arrive with `source.kind === 'user-question-reply'` (`directHuman: false`) and are rejected with `this goal operation requires a direct human turn on a top-level agent`. Because Lead's `preset.patch.yml` and `start/SKILL.md` currently ask triage/clarifying `ask_user_question` cards before calling `create_goal`, runs entered via idea-triage or pre-case questioning have no active goal, cannot create one after the question reply arrives, and later fail `checkRunGoal` in the `trace` gate when closing (`no run goal recorded in the Lead log`).

## 可观察断言

- 入口: Lead 会话首回合收到实质商业想法/BP（`presets/lead/preset.patch.yml` 与 `presets/lead/skills/start/SKILL.md`）
- 看到: Lead 在调用任何 `ask_user_question`（包括 triage 与 H0）之前先于 direct human 回合完成 `create_goal`；随后 `user-question-reply` 回合无需再建 goal，待匹配 goal round 或 direct human 回合通过 `update_goal complete` 闭合，最终 `trace` 门禁 `checkRunGoal` 通过
- 反例: 删除 `start/SKILL.md` 与 `preset.patch.yml` 中“直发消息问询前建 goal / 问询回复无建权限”指令，新增契约测试 `tests/contracts/agent-preset-default.spec.ts` 变红

## What Changes

- 对齐 `packages/bizsim-pack/presets/lead/preset.patch.yml`（保持 `totals.patchBytes <= 16500`）与 `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`（及 `intake/SKILL.md` 的防御性说明），明确要求 Lead 在首条直接人类实质商业请求回合、任何 `ask_user_question` 之前创建 run goal；纯寒暄/产品问答不建 goal（维持 `R-017`）；问询卡回复回合不调用 `create_goal`，H0 止步或发布收口时用 `update_goal` 闭合。
- 同步更新 `snapshots/session/lead-short/system-prompt.expected.md`（及如 surface 门禁要求则同步 `snapshots/surface/assembled.json`）。
- 在 `tests/contracts/agent-preset-default.spec.ts` 新增真实 DSH goal authority + trace gate 回归测试（含 `user-question-reply` 负例对照与 direct-human pre-ask -> `user-question-reply` -> `update_goal complete` -> `checkTrace` 正例）。
- 明确不做：不修改只读 `vendor/dsh/` 中的 `requireDirectHuman` 或 `user-questions` 逻辑（严格遵守 `R-001`）；不放松 `R-017` 对纯寒暄免建 goal 的约束。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/presets/lead/preset.patch.yml`
  - `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
  - `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`
  - `snapshots/session/lead-short/system-prompt.expected.md`
  - `tests/contracts/agent-preset-default.spec.ts`
- Compatibility: Backwards compatible with existing cases; preserves resident byte caps (`R-015`) and `vendor/dsh` read-only invariant (`R-001`).
- Acceptance: `pnpm openspec:check`, `npx vitest run tests/contracts/agent-preset-default.spec.ts tests/contracts/presets.spec.ts tests/contracts/carrier-consistency.spec.ts`, `npx tsx checks/verify/verify.ts --fast`, `pnpm backlog:prove-red BUG-806-goal-after-question-reply-rejected`.

## Decomposition

- source_issue: `BUG-806-goal-after-question-reply-rejected`
- change_count: 1
- this_change: `intake-goal-authority-alignment`
- carried_issues: none
- why_this_many: Single contract surface aligning Lead's pre-ask `create_goal` ordering in pack prompts/skills with DSH 0.3.0 `requireDirectHuman` turn provenance without touching read-only `vendor/dsh`.
- not_split_because: Persona rule, `start`/`intake` skill sequencing, snapshot expectation, and regression proof validate one atomic orchestration invariant.
- landing_order: `1` (final cluster; closes `BUG-806`)

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` + `packages/bizsim-pack/presets/lead/preset.patch.yml`
- seam: skill
- bounded question: Does Lead create its single durable run goal on the initial substantive direct-human turn before issuing any triage or H0 `ask_user_question`, so `user-question-reply` turns never require `create_goal` and `trace` `checkRunGoal` succeeds?
- adjacent contracts: `R-001`, `R-015`, `R-017`, `agent/orchestration`, `run/gates`
- evidence seam: `tests/contracts/agent-preset-default.spec.ts`
- not in scope: Modifying `vendor/dsh/packages/goal/tool-goal/` or `user-questions/`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
- discovery entry: `tests/contracts/agent-preset-default.spec.ts`
- earliest capture layer: `tests/contracts/` (L0 Vitest importing real DSH `goalToolTurnProjectionDefinition` + `requireDirectHuman` + `completionAuthority` + `checkTrace`)
