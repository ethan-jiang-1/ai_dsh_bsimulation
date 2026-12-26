# OPERATIONS — commands, HITL, control, traces (1-hop index)

Each checkpoint is one card (`ask_user_question`); Lead-only one-way `send_message`, no `bash sleep` polling, children lack `bash` shell.

| Topic | File | Contents |
|---|---|---|
| HITL, goal, roster | `reference/OPERATIONS-HITL.md` | Human checkpoints (H0/H1/H2), run goal, worker roster, headless HITL |
| State and decisions | `reference/OPERATIONS-STATE.md` | `advance`, `decide`, blocker, rerun, pack identity, publish sequence |
| Commands, export, logs | `reference/OPERATIONS-COMMANDS.md` | `./bin/bsim` CLI table, export/archive, feedback/traces/logs |
| Brief & guardrails | This file | Decision brief (v9+), failure/control, hard prohibitions |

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
