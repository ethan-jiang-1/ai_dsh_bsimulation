# Tasks

## 1. Intake goal authority alignment (BUG-806)

- [x] 1.1 Add RED regression test in `tests/contracts/agent-preset-default.spec.ts` (`a Lead goal created before intake questions satisfies goal authority across question-reply and the trace gate`) exercising real DSH `goalToolTurnProjectionDefinition` / `requireDirectHuman` / `completionAuthority` + `checkTrace` alongside `preset.patch.yml` & `start/SKILL.md` pre-ask `create_goal` contract assertions; confirm RED before edits.
- [x] 1.2 Align `packages/bizsim-pack/presets/lead/preset.patch.yml` (within `R-015` byte caps), `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, and `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` (plus `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, and `snapshots/session/lead-bsim-init/workspace.expected/`) so substantive direct-human intake creates the durable run goal before any `ask_user_question`.
- [x] 1.3 Update `_backlog/bugs/BUG-806-goal-after-question-reply-rejected.md` with RED/GREEN evidence + `## 最小逆向补丁`, mark `已落修`, verify `pnpm backlog:prove-red`, complete independent subagent review, and archive.

## 2. Sighting

- [x] 2.1 Real entry: `packages/bizsim-pack/presets/lead/preset.patch.yml` + `presets/lead/skills/start/SKILL.md` tell Lead on initial substantive intake to invoke `create_goal` before calling `ask_user_question`; confirmed via `tests/contracts/agent-preset-default.spec.ts`, `tests/evidence/snapshot-scenarios.e2e.ts`, and `tests/contracts/surface.spec.ts`.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-806-goal-after-question-reply-rejected` reverts the pre-ask `create_goal` prompt/skill alignment and fails `tests/contracts/agent-preset-default.spec.ts`.

## Delivery Record

- 外部行为: Lead 在首条直发人类商业请求回合（任何 `ask_user_question` 前）即创建 `create_goal`；问询卡回复后不再补建 goal，直接完成审批并闭合 `update_goal complete`，使 `trace` 门禁 `checkRunGoal` 稳定通过，同时保持纯寒暄不建 goal 且不改 `vendor/dsh/`。
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`、`packages/bizsim-pack/presets/lead/skills/start/SKILL.md`、`packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`、`snapshots/`、`tests/contracts/agent-preset-default.spec.ts`。
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt / skill sequencing drift causing `requireDirectHuman` rejection & `checkRunGoal` failure
- 选层理由: 纯静态文本 grep 无法证明与 DSH 0.3.0 `goalToolTurnProjectionDefinition` / `requireDirectHuman` 的真实回合语义及 `trace` 门禁一致性，而 `tests/contracts/agent-preset-default.spec.ts` 直接加载真实 DSH goal authority 与 `checkTrace` 并在 L0 秒级运行。
- 台阶: 5（L0 真实 DSH goal authority + pack prompt/skill 组合检查，配合 `snapshot-scenarios.e2e.ts` / `surface.spec.ts`）
- 实际跑了什么: `npx vitest run tests/contracts/agent-preset-default.spec.ts tests/contracts/presets.spec.ts tests/contracts/carrier-consistency.spec.ts tests/contracts/surface.spec.ts tests/evidence/snapshot-scenarios.e2e.ts`（46/46 通过）；`pnpm build && pnpm typecheck && pnpm lint`（全绿）；`tsx checks/release/profile-smoke.ts --record-surface`（profile/shared/standalone smoke 全通过）
- 证据坐标: `tests/contracts/agent-preset-default.spec.ts`
- 先红检查: `pnpm backlog:prove-red BUG-806-goal-after-question-reply-rejected` 已在提交 `47cebdf7` 实跑通过（RED `× a Lead goal created before intake questions satisfies goal authority across question-reply and the trace gate 2ms` → GREEN `tests/contracts/agent-preset-default.spec.ts`）
- 未执行的检查: live real-model L3 session (not required for prompt/skill deterministic contract regression)

## Deviation Register

- none: fixed cleanly at the prompt/skill orchestration boundary without touching `vendor/dsh/`.
