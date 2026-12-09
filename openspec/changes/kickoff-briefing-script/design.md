# Design

## Context

Model-visible agent plane only: the Lead `start`/`basis` skills, the Lead persona patch, and the case communication reference that `bsim init` copies into each run. No deterministic-plane code, no client code, no gate.

Two constraints shape the carrier choice. First, before a case exists the Lead cannot read `reference/COMMUNICATION.md` (it is copied by `bsim init`), so the pre-case rules and the briefing shape must live in the `start` skill itself; the communication reference carries the same shape for the case-bound phase. Second, R-015 caps the resident Lead patch at 6,200 B (total 16,500 B), so the persona gets one pointer sentence and the procedure lives in the on-demand skill.

- Checked rejected: R-014, R-015, R-016, R-017, R-018 (`pnpm openspec:rejected --domain agent`). R-015: persona +1 sentence, body in the skill and reference, byte budgets asserted by `presets.spec.ts`. R-017: no change to the number or order of cards; the briefing only announces them. R-018: structural headings and IDs stay English; the stage names are prose. R-014/R-016: tool faces and ask timeouts untouched. Active triggers T-012/T-014 (per-turn compass, case tree map) do not fire: nothing new is injected per turn.

## Goals / Non-Goals

Goals: one plain opening sentence; a ≤12-line briefing before the first card with findings first; one five-stage vocabulary shared by the Lead's words, the todo list, the phase brief header and (next change) the progress bar; no internal words before the case exists.

Non-goals: proving a model follows the prompt (needs live `probe:trajectory` runs, n≥3 — not collected here); changing the state machine, gates or HITL count; any UI change.

## Decisions

- The briefing shape is defined twice, deliberately, because the two readers are in different phases: `start` (pre-case, no reference files) and `COMMUNICATION.md` §0/§8.0 (case-bound). `tests/contracts/kickoff-briefing.spec.ts` asserts both carry the same five stage names, the human-needed markers and the 12-line cap, so they cannot drift silently.
- Stage names are fixed: 确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 / Frame · Basis · Simulate · Review · Decide. Per-pace trimming: quick review drops 专家会审; stress test's route step is adopt-or-stop.
- Duration is a level, never minutes, until `probe:trajectory` has measured real runs.
- The Basis authorization card keeps the digest for the record (`bsim decide --digest`) but must not print the hash; the user sees a plain-word summary under 整理依据.
- The phase brief header changes from an undefined `n/6` to `n/5` with the stage name.

## Alternatives

- DSH native plan mode for the roadmap: automatic entry needs new host behaviour (`ctx.planMode.set`), `ui-plan` is disabled in this pack, and the plan-approval card would be a second approval beside H0 whose decision must go through `bsim decide`.
- A structured roadmap card component: no projection exists before the case does; it would need a new data channel and state, against the single-writer rule.
- Put everything in the persona: breaks R-015's resident budget on every turn of every conversation.
- Promote to openspec/rejected/: no (local to this change, the rejected routes above already cover the traps)

## Risks / Trade-offs

- Prompt compliance is model-dependent; the static suite proves the carriers, not behaviour. Mitigation: fixed shape + banned-word list; live n≥3 trajectory evidence remains **uncollected** and is named as such. If live runs fail, the fallback is emitting the briefing text from `bsim` output for the Lead to relay verbatim (a new contract, not done here).
- The briefing adds one message before the first card; capped at 12 lines to bound that cost.
- Two carriers hold one shape; guarded by the shared-name test.

## Migration Plan

none: existing run directories keep the COMMUNICATION copy they were created with; new cases get the updated copy. No state schema or pack-identity semantics change beyond the pack digest moving with the shipped files.
