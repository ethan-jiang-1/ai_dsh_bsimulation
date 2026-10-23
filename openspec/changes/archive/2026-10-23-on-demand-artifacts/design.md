# Design

## Context

`init` copies the whole run template, then the four manuals, the CLI, the BP,
the Basis seed, state, RUN, RUN_RECORD, and CURRENT. The template has 44 files;
13 are later-phase real artifacts. The v7 `structure` list is the union of every
phase and is evaluated at `reviewed`, `validated`, and `closed`; it includes
`panel/RUBRIC.md`, `panel/brief.md`, `assessment/ASSESSMENT.md`,
`scenarios/SCENARIOS.md`, `basis/BASIS.md`, and the ledgers. The content gates
already prove content; the missing piece is a phase-aware shape.

A v7 run has no schema branch; its `structure` must not change. A1-era runs are
v7 and keep the old gate.

## Goals / Non-Goals

- Goal: a v8 fresh case contains L0 + intake outputs + scaffolds + run-wide
  ledgers, and no later-phase real artifact.
- Goal: the v8 structure gate requires the current phase's real outputs, with
  run-type exceptions; a missing artifact fails and a blank artifact still fails
  its content gate.
- Goal: v7 behavior is byte-for-byte unchanged; no migration.
- Non-goal: a new phase, a second writer, a new `work/` requirement, migration,
  template renaming, UI.

## Decisions

1. **v8 is the boundary.** `RUN_SCHEMA_VERSION` moves from 7 to 8. A v8 run uses
   the new init set and structure gate; a v7 run (including an A1-era run) keeps
   the old 19-file list and the old frame/record behavior.
2. **Init keeps L0, intake, scaffolds, and run-wide ledgers.** L0 is `AGENTS.md`,
   `README.md`, `CURRENT.md`, `RUN.md`, `RUN_RECORD.md`, `state.json`,
   `input/BP.md`, `frame/GOAL.md`, `bin/bsim`, `reference/`. The ledgers are
   `decisions/DECISIONS.md`, `human/FEEDBACK.md`, `logs/checks.md`, and
   `journal.md`; they are run-wide, not phase outputs, and the v7 trace gate
   expects them. Scaffolds are `*.template.md`, `*.template.json`,
   `.example.json`.
3. **Removed from init:** `basis/BASIS.md`, `basis/basis.json`,
   `basis/sources.json`, `scenarios/SCENARIOS.md`, `scenarios/model.json`,
   `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `panel/RUBRIC.md`,
   `panel/brief.md`, and the four blank `research/` files. The `basis` seed
   (`SRC-1`) moves to the `basis` skill.
4. **The agent writes the real artifact.** `init`/`advance` do not fabricate a
   blank real file; the skill names the output and the agent writes it. This
   keeps one content writer and avoids "presence = done".
5. **Structure requires the current phase, not the target.** `bsim advance
   --to reviewed` runs `structure` while the state is `simulated`; it requires
   the simulated set, and `assessment`/`scenario`/`panel`/`pev` content gates
   also run. The v8 required set is:
   - base: `state.json`, `RUN.md`, `RUN_RECORD.md`, `AGENTS.md`, `README.md`,
     `CURRENT.md`, `input/BP.md`, `frame/GOAL.md`, `bin/bsim`,
     `logs/checks.md`, `reference/PHASES.md`, and the run-wide ledgers;
   - `framed`: + `frame/GOAL.md` filled (content gate) and the frame decision;
   - `basis`: + the three basis files;
   - `simulated`: + `scenarios/SCENARIOS.md`, `scenarios/model.json`,
     `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`; long runs also
     `panel/RUBRIC.md`, `panel/brief.md`, a `panel/verdicts/` dir, and
     `pev/a/` with an iteration;
   - `reviewed`: the H1 row is content-checked by `review`; FINAL may exist;
   - `candidates`: + `candidates/<active>/PLAN.md`;
   - `validated`: + the active PEV-C lane and H2 row;
   - `closed`: + `deliverables/FINAL.md` and H2; `human/FEEDBACK.md` exists from
     init.
   `work/` and red-team are **not** added as a structure requirement; v7 did
   not require them and the content gates own the evidence. `quick_review`
   excludes panel/PEV/candidates; `stress_test` excludes candidates;
   `decision_review` includes the candidate lane.
6. **The frame gate checks the question at v8.** `readQuestion` must not return
   `(H0 pending)`; the `intake` skill writes it; v7 is unchanged.
7. **Fixtures change, not gates.** `tests/helpers/run.mjs` writes the H0 question
   in `writeFrame`, writes `panel/RUBRIC.md` in `writePanel`, and the v8 tests
   create only what they exercise. The blank-vs-missing test asserts missing.
8. **The cockpit is unchanged.** It reads known files and degrades when an
   optional artifact is absent; it already handles missing `basis/basis.json`,
   scenarios, panel, and FINAL.

## Alternatives

- Keep the 49-file init and rely on content gates: the tree still says every
  phase ran; rejected.
- Per-case `phases/` directories: duplicates the method; rejected.
- `bsim` creates blank real artifacts: makes presence look complete and adds a
  content writer; rejected.
- One v9 for the panel/PEV change: v8 is the only required-set change; no v9.
- Migrate v7 runs: breaks the snapshot contract; rejected.
- Require `work/` in the structure gate: adds a new content requirement the v7
  gate never had; rejected.
- Change the cockpit to list only phase artifacts: UI scope; rejected.

## Risks / Trade-offs

- **Gate weakening:** a phase-aware list could accept a case missing a later
  output. Mitigation: require at-or-before current phase, run-type exceptions,
  content gates, and negative tests for each phase.
- **Fixture churn:** tests assumed 49 files. Mitigation: update the shared
  helpers first; red tests for the v8 set.
- **v7 regression:** a v8 branch in `structure`/`frame` could change v7.
  Mitigation: a v7 fixture passes the old 19-file gate and frame behavior.
- **Hollow artifacts:** a blank file at the real path might pass structure.
  Mitigation: content gates remain; test a blank basis/assessment.
- **The `work/` omission:** a run could have no work files; the content gates
  and skill still own it; recorded as a deliberate non-requirement.

## Migration Plan

- `init` creates v8; v7 runs keep the old gate; no migration.
- Existing A1-era runs are v7; they keep the old list and frame behavior.
- `docs/design/50` and `61` document the v8 boundary.
- The cockpit/test fixtures create the optional artifacts they read.
