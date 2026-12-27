# OPERATIONS-HITL — checkpoints, run goal, worker roster, headless HITL

> Index: `reference/OPERATIONS.md`.

## Human checkpoints

Only H0, H1, H2. Use one `ask_user_question` call per checkpoint. H0 puts the
recommended option first with `(Recommended)` (usually Confirm; if material is
critically missing or unusable, `Stop / add material` may be marked
`(Recommended)` first). Each checkpoint is one card: for a
run without candidates, H1 records `review_route finalize`, then H2 asks
`candidate_disposition` on its own card (no timeout, no `(Recommended)` tag; the recommendation is
in the body). A candidate run keeps a second H2 card after PEV-C. Do not ask mid-phase. Ordinary gaps become
assumptions, branches, or backlog.

- H0: fill `frame/GOAL.md`, write the exact question in `RUN.md`, record
  `frame_run confirm`; then advance to `framed`. If a decision-critical fact
  needs public research, prepare the plan file outside the case and write it
  with `bsim research plan <run> --file <file>` (at H0 or once `B-*` ids exist
  in `basis`, before `basis_authorize`), then ask the human to approve the plan
  (agents never run `bsim research approve`). Do not fetch before approval.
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

## Headless HITL

A headless run can answer H0 from `human/ANSWERS.json`; copy
`human/ANSWERS.example.json` and fill every question id. The answerer reads only
that file, requires `schema: 1` and `operatorSupplied: true`, and falls through
when anything is missing. It never answers H1/H2 for you; record every answer
with `--owner operator` in `decisions/DECISIONS.md` or `human/FEEDBACK.md`.
