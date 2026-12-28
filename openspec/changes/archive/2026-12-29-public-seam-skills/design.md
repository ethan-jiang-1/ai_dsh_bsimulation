# Design

## Context

- Touched plane: model-visible shipped carriers only (`presets/lead/skills/{intake,basis}/SKILL.md`, `presets/validator/skills/pev-validate/SKILL.md`, `presets/validator/preset.patch.yml`) + surface snapshot + contract test. No runtime/CLI change (`public-seam-cli` owns that).
- Evidence: W2 h0 T1 read `human/ANSWERS.json` after `intake/SKILL.md:51` named it; validator T1/T2/T3 had 12/5/3 failed reads before `pev/a/iter-1/PLAN.md`; basis T2 wrote `schema_version` and hit `basis/sources.json schema must be 1` after 36 calls.
- Checked rejected: `R-015` (no full procedure in resident prompt), `R-054` (eval truth untouched), `R-062` (this is not prompt slimming; it removes a wrong pointer and adds missing facts), `T-034` (learnable gate fields).
- x-conforms-to: `agent/orchestration::Lead maintains one durable run goal that yields at human checkpoints` — the requirement already says shipped `basis`, `intake`, `simulate`, and `validator` carriers give schema/command order and forbid source fishing.

## Goals / Non-Goals

- Goals: remove the `human/ANSWERS.json` name from `intake`; write the concrete assessment/candidate lane paths in validator skill+preset; add the `sources.json` minimal schema and `--seed-sources` prerequisite to `basis`; re-record the surface snapshot; lock with a contract assertion.
- Non-Goals: change CLI/gate code; change oracle/legacy; add a gate; add new prohibition paragraphs; change byte budgets.

## Decisions

1. **Delete the lure, don't add a prohibition.** `intake/SKILL.md:51` loses the `human/ANSWERS.json` name; `--owner operator` guidance becomes "when the answer was operator-supplied". A positive statement, no pink elephant.
2. **Concrete lane paths in the validator carrier.** `pev-validate/SKILL.md` says `pev/a/iter-<n>/PLAN.md` (assessment) and `candidates/<id>/pev/c/iter-<n>/PLAN.md` (candidate); the validator preset gets the same assessment path in its prefix. Iteration rule (`iter-1`, never `iter-0`) stays.
3. **The sources schema lives in the basis skill.** Add the minimal JSON: top-level `"schema": 1` (not `schema_version`), `sources` array with the `SRC-*` fields; note that `--seed-sources` needs an existing `basis/BASIS.md` with `## Sources` and the Lead writes that file before seeding. Reorder step 1 accordingly.
4. **Snapshot is part of the change.** `pnpm surface:record` re-records `snapshots/surface/assembled.json`; the byte budgets (lead patch ≤6200, totals ≤16500, catalog ≤2200) stay green.
5. **One contract test** (`preset-instruction-truth.spec.ts`) asserts the absent lure, the concrete lanes in skill+preset, and the sources schema / seed prerequisite.

## Alternatives

- Put the lane paths in the Lead `simulate` skill only — rejected: the validator is the agent that must find the PLAN; the Lead's skill is not in its context.
- Add "do not read human/ANSWERS.json" to intake — rejected: pink elephant, more bytes; deleting the name is the fix.
- Change the sources gate message instead — rejected: `public-seam-cli` already added the `schema` hint; the carrier must state the schema.
- Promote to openspec/rejected/: no (no new rejected route)

## Risks / Trade-offs

- Skill body bytes grow (+~560 B); besides the patch/catalog budgets (lead 5792 ≤ 6200, totals 16408 ≤ 16500, catalog 1853 ≤ 2200), the unbudgeted-surface threshold is 4096 B per file (basis SKILL.md trimmed to 3957 B).
- Wording assertions can be brittle: they pin the actual lane addresses, the schema key, and the seed prerequisite wording.
- `surface` snapshot must be re-recorded or `surface` gate fails; we do it in the same change.

## Migration Plan

none (skill text only; no data or schema migration).

## Open Questions

none
