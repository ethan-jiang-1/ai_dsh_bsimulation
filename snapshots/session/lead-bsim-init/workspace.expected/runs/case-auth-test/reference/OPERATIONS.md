# OPERATIONS — commands, HITL, control, traces

## Human checkpoints

Only H0, H1, H2. Use one `ask_user_question` call per checkpoint. H0 puts the
recommended option first with `(Recommended)`. Each checkpoint is one card: for a
run without candidates, H1 records `review_route finalize`, then H2 asks
`candidate_disposition` on its own card (no timeout, no `(Recommended)` tag; the recommendation is
in the body). A candidate run keeps a second H2 card after PEV-C. Do not ask mid-phase. Ordinary gaps become
assumptions, branches, or backlog.

- H0: fill `frame/GOAL.md`, write the exact question in `RUN.md`, record
  `frame_run confirm`; then advance to `framed`. If a decision-critical fact
  needs public research, prepare the plan file outside the case and write it
  with `bsim research plan <run> --file <file>` (at H0 or once `B-*` ids exist
  in `basis`, before `basis_authorize`), then record `research approve` after
  human approval. Do not fetch before approval.
- Basis: record `basis_authorize approve --digest <bsim digest>`; then advance to
  `simulated`.
- H1: record `review_route finalize|candidates|stop`; `stop` stays reviewed.
- H2: record `candidate_disposition`; it is the publication gate. Pass the
  rationale as `--note`.

## Run goal

- The Lead creates one run goal at the first human turn, before H0. The
  objective names the published decision brief and the HITL contract; the round
  budget is a run budget, not a phase budget.
- H0/H1/H2 are hard gates. A pending Ask does not authorize a phase advance or
  a `state.json` write; the goal may do read-only preparation.
- After `publish`, mark the goal complete. Mark it blocked only for a concrete
  hard stop; a human turn can resume a blocked goal. A session resume/fork is
  disarmed until the human says continue.
- The goal is not a phase or retry scheduler; PEV attempts are counted by the
  PEV gate.

## Worker roster

| Run type | Roster |
|---|---|
| `quick_review` | Lead + analyst ×2 + critic |
| `stress_test` | Lead + analyst ×3 + critic + panelist ×3 + validator (PEV-A) |
| `decision_review` | above + panelist ×5 + PEV-C + validator |

A role earns a preset only for an authority boundary, context isolation, a
different tool face, or root entry. Otherwise use a lens/skill. The roster is
made of fixed subagent tools: `analyst`, `critic`, `panelist`, `validator`.
Each tool binds its Agent Preset, so a child does not inherit the Lead
composition. `send_message` is Lead-only one-way steering (`list_agents`
inspects status; children lack `send_message` and `bash` shell, reporting back
via final output/`subagent-settled` without `bash sleep` polling); Lead owns
`bsim` shell checks and routes `VALIDATE.md` fixes to `validator`. No task board.

## State and decisions

- Advance only with `./bin/bsim advance <this-dir> --to <phase>`.
- Record a human decision with `./bin/bsim decide ...` (`--owner human`, the
  default); an operator-supplied answer uses `--owner operator`. H2
  (`candidate_disposition`) is recorded at `reviewed` or `validated`; a closed
  run rejects new decisions.
- `frame_run`, `basis_authorize`, and `review_route` have finite options and
  fixed phases. `basis_authorize approve` needs the digest printed by
  `./bin/bsim digest <run>`. An unknown option or a wrong phase writes no row.
- `candidate_selection` is `select|build_alternatives|revise` at `reviewed` and at
  `candidates` (the retry reconfirmation);
  `select` needs a `candidates/<id>/` directory. `candidate_disposition` is
  `adopt|revise|alternative|reject`; a `decision_review` disposition applies to
  `active_candidate`, and a non-candidate run records `none`.
- A blocker: run `./bin/bsim block <this-dir> --reason ...` to request a block;
  it does not change status. A human records `block_disposition block|resume|supersede`.
  While blocked, advance and other decisions fail.
- A rerun: `./bin/bsim rerun <this-dir> --reason ...` at
  `simulated|reviewed|validated`; it archives evidence under `history/iter-<old>/`,
  increments the iteration, and returns to `basis`. A changed question/context
  is a new case, not a rerun.
- The BP digest is frozen at `framed`; the Basis digest is frozen before
  `simulated`.
- A case records its agent pack identity. `bsim status` names a same-schema
  drift; `advance`, `decide`, `publish`, `rerun`, `brief --write`, and `calc`
  refuse to write until `bsim accept-pack <case>` records the current identity (if an older case's `./bin/bsim` exits 127, invoke the installed profile CLI `node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" accept-pack <case>`).
  A different schema fails closed; `bsim migrate-case <old> <new>` copies a supported case forward but does not transform an unsupported schema.
- `advance --to closed` writes `closed_unpublished`; only `publish` writes
  `accepted_working_view`. A closed-unpublished run still needs `present` plus
  `publish`.
- One case answers one question. A new decision question or corrected BP is a
  new `runs/<slug>`; there is no project tree. A material rerun keeps the same
  question. D89/D90 record this; T-006 was re-scoped and is not a re-open condition.
- Write `FINAL.md` after H2 and before `advance --to closed`; call `present`
  before `publish`; publish accepts a case-relative `logs/present.jsonl`
  receipt or the session log and writes `accepted_working_view`. A case moved
  with a receipt can publish; without one, the log is local execution evidence
  and publish cannot be re-proven on another home.

## Decision brief (v9+)

A v9+ case (`run_schema_version >= 9`) authors `assessment/DECISION.json` as the only brief; start
from the shipped `assessment/DECISION.template.json`. The blocks are
`call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`,
and `provenance`; the `brief` gate and the `decision-brief` spec own the fields.
Each rendered row names its fields: `against.dissent[]` uses `lens`, `claim`,
and `what_would_resolve` (or `resolved_by`); `against.red_team[]` uses
`failure_mode` and `kill_criterion`; `change[]` uses `current` and `source` (or
`reason`). An older brief may use `dissent` / `criterion` and omit `current`;
the renderer prints `(not stated)`, and `--write` refuses a template
`undefined`. Write it in `synthesize` before the reviewed advance, then
`./bin/bsim brief <this-dir> --write`. That replaces only the marked
`## Decision brief` region in ASSESSMENT (and FINAL when present) and records the
digest. After H2, re-render once before `check --gate brief` and `--gate final`:
a region whose digest is stale fails. A v8 or earlier case is brief-legacy and
does not need the JSON. The decision ledger's last column is `note`; `--note`
carries the rationale.

## Commands

`./bin/bsim` is the run-local CLI; it resolves `BSIM_PACK`, then the pack
installed in a profile under `DSH_HOME`, then `bsim` on `PATH`. `bsim` in prose
means it. `bsim list --workspace <project>`
reads the project's `runs/`; the legacy `BSIM_CASES` path was removed in 0.3.0.

```sh
./bin/bsim status <this-dir>
./bin/bsim digest <this-dir>
./bin/bsim calc <this-dir>
./bin/bsim research plan|approve|record|accept <this-dir> ...
./bin/bsim list --workspace <project> [--json]
./bin/bsim index --workspace <project>
./bin/bsim check <this-dir> --gate <structure|pack|record|frame|basis|sources|authorize|assessment|brief|scenario|panel|pev|plan|final|review|trace|all|full>
./bin/bsim brief <this-dir> [--write] [--json]
./bin/bsim pack <this-dir> [--out <file>] [--json]   # one-page decision pack
./bin/bsim advance <this-dir> --to <phase>
./bin/bsim block <this-dir> --reason <text>
./bin/bsim rerun <this-dir> --reason <text>
./bin/bsim decide <this-dir> --type <...> --option <...> [--candidate <id>] [--digest <64-hex>] [--owner human|operator] [--note <text>]
./bin/bsim session <this-dir> --id <sessionId>
./bin/bsim feedback <this-dir> --text <text> [--source human|system] [--disposition <state>] [--route <route>] [--evidence <ref>]
./bin/bsim trace <this-dir> [--write] [--json] [--events] [--orphans] [--tail <n>]
./bin/bsim publish <this-dir>
./bin/bsim export <this-dir> [--out <file>] [--no-history] [--force] [--json]
./bin/bsim import <archive.tar> <new-dir>
./bin/bsim archive <this-dir> --yes
./bin/bsim restore <archived-dir> [--to <dir>]
./bin/bsim purge <archived-dir> --id <run_id> --yes
```

`--gate` is required; `all` and `full` evaluate every gate, not the phase set.

## Export and archive

- `bsim export` is a portable copy: USTAR tar + `manifest.json` (pack identity,
  case identity, file hashes). It never includes a DSH session log, `.git/`,
  `node_modules/`, `manifest.json`, `*.tmp`, `*.tar`, or `*.tgz`. `--no-history`
  leaves `history/` out; `--force` replaces an existing output.
- `bsim import` verifies the manifest and every hash, refuses absolute/`..`
  paths, and creates a new directory with the same `run_id`; the directory name
  may differ, so `bsim status` warns as for any renamed case.
- `bsim archive` moves the case to `<root>/.archive/`; `restore` returns it;
  `purge --id <run_id> --yes` removes only an archived case and appends an audit
  row. There is no automatic retention/prune; `history/` and `logs/` are
  user-controlled.

## Feedback, traces, logs

- The **DSH session log** is the raw execution trace. Do not copy it into the
  case, and do not invent a parallel event stream.
- `state.json#session_id` links this case to its DSH session. Set it once with
  `./bin/bsim session <this-dir> --id <sessionId>`.
- `human/FEEDBACK.md` is the curated feedback ledger. Append with
  `./bin/bsim feedback <this-dir> --text "..." --source human|system`.
- `logs/checks.md` is the product gate audit. `bsim init`, `advance`, and
  `publish` write it; a failing `bsim check` appends one FAIL row, a pass adds
  nothing.
- `journal.md` is the human-readable diary; keep it short.
- `TRACE.md` is derived: `./bin/bsim trace <this-dir> --write`.
- A feedback item that changes behavior is recorded in `human/FEEDBACK.md` (and
  the journal) so the next iteration or the operator can act on it; this run has
  no repository card or test suite.

## Headless HITL

A headless run can answer H0 from `human/ANSWERS.json`; copy
`human/ANSWERS.example.json` and fill every question id. The answerer reads only
that file, requires `schema: 1` and `operatorSupplied: true`, and falls through
when anything is missing. It never answers H1/H2 for you; record every answer
with `--owner operator` in `decisions/DECISIONS.md` or `human/FEEDBACK.md`.

## Failure and control

- A blocker requests a human decision; it does not self-declare `blocked`.
- A rerun archives evidence and returns to `basis`; a changed question is a new
  case.
- A failed gate names the owning artifact; fix it, then re-run the gate.

## Do not

- Do not create a second `state.json` or hand-edit it.
- Do not write `FINAL.md` before the H2 `candidate_disposition` decision.
- Do not let the Lead write `VALIDATE.md`.
- Do not let the Validator read `EXECUTE.md`.
- Do not let a panelist read another verdict.
- Do not turn an evidence gap into a default number.
- Do not use the cockpit as a write surface or a second answer path.
