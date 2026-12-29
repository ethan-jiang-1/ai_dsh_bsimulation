# PHASES — phase contract

Three rules: **file as interface**, **content = done** (presence is necessary,
not sufficient), **template = schema instance**. A gate may check presence; the
Lead owns the content. A phase minimum here is a contract, not a green check.
**The pack's code is not a reading surface**: `lib/` and `scripts/`
implement the gates; skills and `*.template.*` files are the contract, and a
gate's `check` message names what it rejects; follow it.

| Phase | Entry skill | Read | Produce | Gate to next | Next |
|---|---|---|---|---|---|
| `intake` | `intake` | BP | `frame/GOAL.md`, the `RUN.md` question, `frame_run` | `frame` | `framed` |
| `framed` | `basis` | BP, frame | `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` | none to `basis`; `basis`+`sources`+`authorize` to `simulated` | `basis` |
| `basis` | `basis` | basis files | `basis_authorize`, digest | `basis`+`sources`+`authorize` | `simulated` |
| `simulated` | `simulate` → `synthesize` | basis, scenarios | `scenarios/`, `work/`, `panel/`, `pev/a/`, `assessment/` | `authorize`+`structure`+`brief`+`assessment`+`scenario` (+`panel`+`pev` for long runs) | `reviewed` |
| `reviewed` | `synthesize` without a route; `deliver` on finalize; `candidate` on candidates without H2; `deliver` after PEV-C/H2; none on stop | assessment, panel | H1 `review_route`; H2 and FINAL on finalize | `review` to `candidates`; final set to `closed` | `candidates` / `closed` / stop |
| `candidates` | `candidate` | H1, basis | `candidates/C*/PLAN.md`, PEV-C | `structure`+`pev`+`plan` | `validated` |
| `validated` | `deliver` | candidate, PEV-C | H2, FINAL | `authorize`+`structure`+`brief`+`record`+`final`+`review` (+`panel`+`pev`) | `closed` / `reviewed` |
| `closed` | `deliver` until publish, then none | FINAL | `present`, `publish` | none; `publish` checks the session log | end |

Control states: `blocked` and `superseded` name no entry skill; the compass
points to the block disposition or the handoff. A `reviewed` case with an active
candidate but no H2 is still a `candidate` step; H2 is the discriminator.

## Per-phase minimum

- `intake`: BP copied; `state.json` valid; `input/BP.md` matches `bp_sha256`;
  a versioned run has a matching `RUN_RECORD.md` and a `frame/GOAL.md`; a
  research plan may be drafted/approved at H0 (opt-in).
- `framed`: a filled `frame/GOAL.md`, the exact `RUN.md` decision question, and
  a `frame_run confirm` row at intake; an approved research plan is frozen at H1.
- `basis`: at least one `B-*` row; every Markdown row and `basis.json` item has
  role, source_ref, value_kind, materiality, use_mode, status, and route;
  `decision_critical` missing/conflicting rows route `human_now` or `hard_stop`;
  the source ledger and coverage are valid; captured research sources are
  `reference_only`; a `basis_authorize approve` row carries the current digest.
- `simulated`: `scenarios/SCENARIOS.md` has a base; a base-only matrix has a
  `no_alternative_reason`; for `what-if`, every driver has a formula and `B-*`
  refs and every `## Derived Metrics` row matches `scenarios/model.json`; for
  `multi-period-cashflow`, `scenarios/timeseries.json` (`bizsim-timeseries/1`)
  carries valid base-unit cashflow strategies; `bsim calc` computed the outputs;
  every scenario has a trigger and human owner; `work/` has at least one analyst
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
  PASS. The phase starts as `closed_unpublished`; `present` and
  `./bin/bsim publish` are the separate terminal step that writes
  `accepted_working_view`.

## Candidate PEV path

The candidate lane is `candidates/C*/pev/c/iter-<n>`; PEV-C names
`source_iteration`, `plan_digest`, and `PLAN.md`.

## Gate set

The advance gate table is owned by the installed pack's `bsim check` gate table (what
`bsim check <runDir> --gate ...` runs against `state.json`). The gate column
above is a summary; when they disagree, the code wins.

## See also

- The case manual: `AGENTS.md` (injected; not a template file)
- The static case map: [README](../README.md)
