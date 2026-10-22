# NODES — phase I/O contract

Three rules: **file as interface**, **content = done** (presence is necessary,
not sufficient), **template = schema instance**. A gate may check presence; the
Lead owns the content. The advance gates are the subset in
`docs/design/50-run-state.md`; a phase minimum here is a contract, not a green
check.

| Phase | Actor | Input | Output | Next |
|---|---|---|---|---|
| `intake` | Lead | BP | `input/BP.md`, `state.json`, `RUN_RECORD.md`, `frame/GOAL.md` | `framed` after H0 |
| `framed` | Lead | BP, H0 answers | `frame_run` decision | `basis` |
| `basis` | Lead | BP, basis method | `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json`, `basis_authorize` | `simulated` |
| `simulated` | Lead + team | Basis, methods | `scenarios/`, `work/`, `panel/`, `pev/a/`, `assessment/` | `reviewed` |
| `reviewed` | Lead | Assessment, panel | H1 `review_route` | `candidates` or `closed` |
| `candidates` | Lead | H1 route, Basis | `candidates/C*/PLAN.md` | `validated` |
| `validated` | Lead + Validator | Candidate, PEV-C | `candidates/C*/pev/c/iter-<n>/`, H2 decision | `closed` or `reviewed` |
| `closed` | Lead | Terminal state | `deliverables/FINAL.md`, `present`, publish | end |

## Per-phase minimum

- `intake`: BP copied; `state.json` valid; `input/BP.md` matches `bp_sha256`;
  a versioned run has a matching `RUN_RECORD.md` and a `frame/GOAL.md`; a
  research plan may be drafted/approved at H0 (opt-in).
- `framed`: a filled `frame/GOAL.md` and a `frame_run confirm` row at intake;
  an approved research plan is frozen at H1.
- `basis`: at least one `B-*` row; every Markdown row and `basis.json` item has
  role, source_ref, value_kind, materiality, use_mode, status, and route;
  `decision_critical` missing/conflicting rows route `human_now` or `hard_stop`;
  the source ledger and coverage are valid; captured research sources are
  `reference_only`; a `basis_authorize approve` row carries the current digest.
- `simulated`: `scenarios/SCENARIOS.md` has a base; a base-only matrix has a
  `no_alternative_reason`; every driver has a formula and `B-*` refs; every
  `## Derived Metrics` row has a `formula_ref` and a matching
  `scenarios/model.json` entry; `bsim calc` computed the outputs; every
  scenario has a trigger and human owner; `work/` has at least one analyst
  output and red team; `panel/` has rubric + 3 verdicts; `pev/a/iter-<n>/` has
  PLAN/EXECUTE/VALIDATE/DISPOSITION with `source_iteration` +
  `source_basis_digest`; `assessment/ASSESSMENT.md` + `assessment/DECISIONS.md`
  present with the same headers and a settled D-ID register (status, reviewer,
  ready evidence).
- `reviewed`: H1 `review_route` recorded (finalize/candidates/stop); for a
  `quick_review`, the H2 `candidate_disposition` row is recorded here. FINAL may
  be written from here; it carries `outcome_kind` and the source-map table.
  Research is frozen; `research accept` may make a captured source
  evidence-ready with a DEC reviewer.
- `candidates`: at least one `C*/PLAN.md` with the required sections and the
  current `source_iteration`/`source_basis_digest`; `active_candidate` selected.
- `validated`: the active `candidates/C*/pev/c/iter-<n>/` lane is complete and
  its newest Validator verdict is `pass`; PEV-C names `source_iteration` +
  `plan_digest` and `PLAN.md`; the active `PLAN.md` passes `--gate plan` at its
  `plan_level`; for a candidate run, the H2 row is recorded here.
- `closed`: `FINAL.md` has required sections and an H2 `candidate_disposition`
  row recorded at `reviewed`/`validated`; the H1 route is finalize or a
  validated decision_review candidates route; `./bin/bsim check --gate final`
  PASS; `present` observed; `./bin/bsim publish` PASS.

## Trace and feedback

- Link the session once: `./bin/bsim session <run> --id <sessionId>`.
- At every H node, append what the human said: `./bin/bsim feedback <run> --text`.
- Gate results go to `logs/checks.md` via `./bin/bsim advance`; do not hand-edit it.
- `./bin/bsim trace <run> --write` regenerates the derived `TRACE.md`.
- The DSH session log is the raw trace; the run bundle stores only pointers and
  curated notes.

## Failure and control

- A blocker: `./bin/bsim block <run> --reason ...` writes a human-decision
  feedback row; a human records `block_disposition block|resume|supersede`.
  While blocked, `advance` and other decisions fail; `supersede` is terminal.
- A rerun: `./bin/bsim rerun <run> --reason ...` at
  `simulated|reviewed|validated` archives the evidence under `history/iter-<old>/`,
  increments the iteration, and returns to `basis`. A changed question/context
  is a new run, not a rerun.

## Do not

- Do not create a second `state.json` or hand-edit it.
- Do not write `FINAL.md` before the H2 `candidate_disposition` decision.
- Do not let the Lead write `VALIDATE.md`.
- Do not let the Validator read `EXECUTE.md`.
- Do not let a panelist read another verdict.
- Do not turn an evidence gap into a default number.

## See also

- The run manual: [AGENTS](AGENTS.md)
- The method library: [method-library](method-library.md)
