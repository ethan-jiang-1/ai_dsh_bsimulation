# BizSim run manual

You are in one **run bundle**: `runs/<slug>/` (or a user-provided directory).
This directory is the complete variable set for one business-plan simulation.
Conversation history is not state; the files here are.

## Read order

1. this manual;
2. `NODES.md` — phase I/O contract;
3. `state.json` — only mutable state (read-only to you);
4. `frame/GOAL.md` — H0 frame, authoritative;
5. `RUN_RECORD.md` — write-once identity; never edit;
6. `CURRENT.md` — derived navigation;
7. the files named for the current phase.

## Owners

| File / area | Owner |
|---|---|
| `state.json`, `CURRENT.md`, `logs/checks.md` | `bsim` only |
| `RUN_RECORD.md` | `bsim` at init only; write-once |
| `frame/GOAL.md` | Lead at H0; the human confirms it |
| `basis/BASIS.md`, `basis/basis.json` | Lead |
| `scenarios/SCENARIOS.md` | Lead |
| `work/<lens>.md` | the analyst for that lens |
| `work/red-team.md` | Critic |
| `panel/RUBRIC.md`, `panel/brief.md`, `panel/PANEL.md` | Lead |
| `panel/verdicts/<lens>.json` | that panelist |
| `pev/<lane>/iter-<n>/PLAN.md`, `EXECUTE.md`, `DISPOSITION.md` | Lead / Planner / Executor |
| `pev/<lane>/iter-<n>/VALIDATE.md` | Validator |
| `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md` | Lead |
| `candidates/C*/PLAN.md` | Lead |
| `deliverables/FINAL.md` | Lead |
| `decisions/DECISIONS.md` | Lead, after a human or operator decision |
| `journal.md` | any role, append-only |

## Phases

```text
intake -> framed -> basis -> simulated -> reviewed -> closed
                        \-> candidates -> validated -> reviewed/closed
```

- `intake`: BP copied, digest computed.
- `framed`: H0 confirmed question, type, boundary.
- `basis`: B-* ledger and gaps.
- `simulated`: analysis + red team + panel + PEV-A.
- `reviewed`: H1 route chosen.
- `candidates`: optional candidate plans.
- `validated`: PEV-C complete.
- `closed`: FINAL written, presented, and published.

## Human checkpoints

Only H0, H1, H2. Use one `ask_user_question` call per checkpoint; put the
recommended option first with `(Recommended)`. Do not ask mid-phase. Ordinary
gaps become assumptions, branches, or backlog.

- H0: fill `frame/GOAL.md`, record `frame_run confirm`; then advance to `framed`.
  If a decision-critical fact needs public research, draft `research/plan.json`
  and include it in the H0 card; record `research approve` after the human
  approves. Do not fetch before approval.
- Basis: record `basis_authorize approve --digest <bsim digest>`; then advance to
  `simulated`.
- H1: record `review_route finalize|candidates|stop`; `stop` stays reviewed.
- H2: record `candidate_disposition`; it is the publication gate.

## State rules

- Never hand-edit `state.json` or `CURRENT.md`.
- Advance only with `./bin/bsim advance <this-dir> --to <phase>`.
- Record a human decision with `./bin/bsim decide ...` (`--owner human`, the
  default); an operator-supplied answer uses `--owner operator`. H2
  (`candidate_disposition`) is recorded at `reviewed` or `validated`; a closed
  run rejects new decisions, so do not call `decide` after `publish`.
- `frame_run`, `basis_authorize`, and `review_route` have finite options and
  fixed phases. `basis_authorize approve` needs the digest printed by
  `./bin/bsim digest <run>`. An unknown option or a wrong phase writes no row.
- `candidate_selection` is `select|build_alternatives|revise` at `reviewed`;
  `select` needs a `candidates/<id>/` directory. `candidate_disposition` is
  `adopt|revise|alternative|reject`; a `decision_review` disposition applies to
  `active_candidate`, and a non-candidate run records `none`.
- A blocker: run `./bin/bsim block <this-dir> --reason ...` to request a block;
  it does not change status. A human records `block_disposition block|resume|supersede`.
  While blocked, advance and other decisions fail.
- A rerun: `./bin/bsim rerun <this-dir> --reason ...` at
  `simulated|reviewed|validated`; it archives evidence under `history/iter-<old>/`,
  increments the iteration, and returns to `basis`. A changed question/context
  is a new run, not a rerun.
- The BP digest is frozen at `framed`; the Basis digest is frozen before
  `simulated`.
- One run answers one question. A new decision question or a corrected BP is a
  new `runs/<slug>`, not an edit of this bundle; there is no project tree. A
  material rerun keeps the same question. D20 records this; T-006 is the
  re-open condition for a project baseline.
- Write `FINAL.md` after the H2 `candidate_disposition` decision and before
  `advance --to closed`; the structure gate rejects it earlier and the final gate
  rejects it at `closed`. `./bin/bsim publish` then verifies the session log's
  `deliverables/presented` record for FINAL; call `present` before publish.

## Evidence rules

- Every material claim cites `B-*`, `D-*`, or a named evidence file.
- Every `B-*` `source_ref` is a `SRC-*` from `basis/sources.json`; fill the
  `## Sources` and `## Coverage` tables. A `restricted` source blocks web for
  the whole run; a `secret` source must not enter the bundle.
- No default numbers; a missing input is a visible gap.
- ASSESSMENT and the active candidate `PLAN.md` name `source_iteration`
  and `source_basis_digest`; PEV-A names the same, PEV-C names `plan_digest`.
  The PEV gate checks only `active_candidate`; a non-active lane is superseded.
- A D-* row has status (`draft|accepted|revised|rejected`), reviewer, and plan
  effect; accepted/revised cite a `DEC-*`/`human:<name>` reviewer and at least
  one `evidence_ready` `SRC-*`. Only settled D-IDs support a conclusion.
- FINAL carries `outcome_kind` matching H2 and a source-map table; key judgments
  and the source map cite only settled D-IDs. FINAL may be written from
  `reviewed` once H2 exists.
- Derived Metrics name a closed `formula_ref` and mirror `scenarios/model.json`
  inputs as `B-*`; run `bsim calc` and never hand-write the output. The scenario
  gate recomputes and compares.
- Public research is opt-in and exact-URL: a human-approved `research/plan.json`
  bounds `web_fetch`; `web_search` is denied; a result enters the source ledger
  as `reference_only` and `research accept` (with a `DEC-*`) makes it
  `evidence_ready`.
- Panel verdicts are evidence, not a vote. Preserve dissent.
- A read-only `BizSim Cockpit` tab may be open in the Web client; it reads the
  host projection of this run. Do not use it as a write surface or a second
  answer path.
- Validator does not read `EXECUTE.md` reasoning.

## Feedback, traces, logs

- The **DSH session log** is the raw execution trace. Do not copy it into the
  run bundle, and do not invent a parallel event stream.
- `state.json#session_id` links this run to its DSH session. Set it once with
  `./bin/bsim session <this-dir> --id <sessionId>`.
- `human/FEEDBACK.md` is the curated feedback ledger. Append with
  `./bin/bsim feedback <this-dir> --text "..." --source human|system`.
- `logs/checks.md` is the product gate audit. `./bin/bsim init`, `advance`, and
  `publish` write it; a failing `./bin/bsim check` appends one FAIL row
  (`check:<gate>`), a pass appends nothing.
- `journal.md` is the human-readable run diary; keep it short and curated.
- `TRACE.md` is derived: `./bin/bsim trace <this-dir> --write`. It is never authority.
- A feedback item that changes behavior gets a `_backlog` card and a red test
  before the fix. Do not fix by prose alone.

## Headless HITL

A headless run can answer H0 from `human/ANSWERS.json`; copy
`human/ANSWERS.example.json` and fill every question id. The answerer reads only
that file, requires `schema: 1` and `operatorSupplied: true`, and falls through
when anything is missing. It never answers H1/H2 for you; record every answer
with `--owner operator` in `decisions/DECISIONS.md` (or in
`human/FEEDBACK.md`).

## Commands

The run-local CLI is `./bin/bsim`; `bsim` in prose below is shorthand for it.

```sh
./bin/bsim status <this-dir>
./bin/bsim digest <this-dir>
./bin/bsim calc <this-dir>
./bin/bsim research plan|approve|record|accept <this-dir> ...
./bin/bsim list <runsRoot> [--json]
./bin/bsim index <runsRoot>
./bin/bsim check <this-dir> --gate <structure|record|frame|basis|sources|authorize|assessment|scenario|panel|pev|plan|final|review|trace|all|full>
# --gate is required; `all` and `full` evaluate every gate, not the phase set.
./bin/bsim advance <this-dir> --to <phase>
./bin/bsim block <this-dir> --reason <text>
./bin/bsim rerun <this-dir> --reason <text>
./bin/bsim decide <this-dir> --type <frame_run|basis_authorize|review_route|block_disposition|candidate_selection|candidate_disposition> --option <...> [--digest <64-hex>] [--owner human|operator]
./bin/bsim session <this-dir> --id <sessionId>
./bin/bsim feedback <this-dir> --text <text>
./bin/bsim trace <this-dir> [--write] [--json] [--events] [--orphans]
./bin/bsim publish <this-dir>
```

## See also

- Phase I/O: [NODES](NODES.md)
- Method library: [method-library](method-library.md)
- Every link in this bundle stays inside the bundle; the run is portable.
