# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-806` | Substantive Lead intake calls `ask_user_question` before `create_goal`; human replies via question card (`source.kind === 'user-question-reply'`) | `create_goal` is rejected (`requires a direct human turn`) and subsequent `bsim check --gate trace` fails `no run goal recorded in the Lead log` | `tests/contracts/agent-preset-default.spec.ts` :: `a Lead goal created after answering the intake question card is accepted by the goal authority and satisfies the trace gate` |

## Context

- Checked rejected: `R-014`, `R-015`, `R-016`, `R-017`, `R-018` in `openspec/rejected/agent.md`. None are violated: Lead stays within the 5-role roster (`R-014`), resident patches stay under byte ceilings (`R-015`), ask timeout bounds remain intact (`R-016`), and pure greetings still create no goal (`R-017`).
- DSH 0.3.0 authority seam (`vendor/dsh/packages/goal/tool-goal/src/authority.ts` + `projection.ts`) sets `directHuman: true` only for `user/message` events with `source.kind === 'user'`, whereas `user-question-reply` turns have `directHuman: false` and cannot invoke `create_goal`. Meanwhile `completionAuthority` allows `update_goal` (`complete` / `blocked`) on matching goal rounds or direct human turns.

## Goals / Non-Goals

- Goal: Guarantee that on any substantive business intake (material or idea), Lead creates its one durable run goal in the direct human turn BEFORE invoking triage or H0 `ask_user_question`, and closes cleanly via `update_goal` on H0 stop or `publish`, satisfying `checkRunGoal`.
- Non-Goal: Altering DSH host goal authority (`vendor/dsh` is read-only under `R-001`) or forcing goal creation on pure greetings/Q&A (`R-017`).

## Decisions

1. **Pre-ask goal creation in `start/SKILL.md` + `preset.patch.yml`**:
   - Tighten line 18 of `packages/bizsim-pack/presets/lead/preset.patch.yml` (preserving the canonical phrase tested by `carrier-consistency.spec.ts` and keeping `totals.patchBytes <= 16500`) to state explicitly that `create_goal` must run on the direct human turn before any clarifying/H0 ask (`直发回合即问前创建，问询回复无建权限`).
   - Add an explicit step/guard in `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` before Step 2 (`Triage`) and clarify `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` step 0 so pre-case intake never defers `create_goal` past `ask_user_question`.
2. **Contract + real DSH authority verification**:
   - In `tests/contracts/agent-preset-default.spec.ts`, test against real `@deepseek-ai/dsh` goal authority (`goalToolTurnProjectionDefinition`, `requireDirectHuman`, `completionAuthority`) and `checkTrace` to prove both: `user-question-reply` alone cannot execute `create_goal` (negative control), while following the pre-ask `create_goal` protocol on Turn 1 + `user-question-reply` checkpoint progression + `update_goal complete` passes both authority checks and `checkRunGoal` (and keeps subagents blocked from creating goals).

## Alternatives

- Modify `vendor/dsh/packages/goal/tool-goal/` to treat `user-question-reply` as `directHuman`: rejected by iron law `R-001` (`vendor/dsh` is strictly read-only) and openspec host policy.
- Relax `checkRunGoal` in `src/lib/gates/trace.ts` to omit goal verification when intake used question cards: rejected because `run/gates::Trace gate requires provable turn provenance and goal completion` and `agent/orchestration::Lead maintains one durable run goal` explicitly require a recorded durable goal per run.
- Promote to openspec/rejected/: no (local prompt/skill sequencing bug already covered by R-001 and R-017)

## Risks / Trade-offs

- Editing `preset.patch.yml` shifts the resident Lead system prompt snapshot (`snapshots/session/lead-short/system-prompt.expected.md` and `snapshots/surface/assembled.json`) and must stay under `16,500` total patch bytes (`R-015`). Both snapshots will be verified and updated in the same diff if required by the repo contracts/gates.

## Migration Plan

none
