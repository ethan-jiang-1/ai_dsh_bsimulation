# NODES — phase I/O contract

Three rules: **file as interface**, **presence = done**, **template = schema
instance**. Missing input means the phase does not start; do not guess.

| Phase | Actor | Input | Output | Next |
|---|---|---|---|---|
| `intake` | Lead | BP | `input/BP.md`, `state.json` | `framed` after H0 |
| `framed` | Lead | BP, H0 answers | `state.json#active_decision` | `basis` |
| `basis` | Lead | BP, basis method | `basis/BASIS.md`, `basis/basis.json` | `simulated` |
| `simulated` | Lead + team | Basis, methods | `scenarios/`, `work/`, `panel/`, `pev/a/`, `assessment/` | `reviewed` |
| `reviewed` | Lead | Assessment, panel | H1 decision | `candidates` or `closed` |
| `candidates` | Lead | H1 route, Basis | `candidates/C*/PLAN.md` | `validated` |
| `validated` | Lead + Validator | Candidate, PEV-C | `pev/c/`, H2 decision | `closed` or `reviewed` |
| `closed` | Lead | Terminal state | `deliverables/FINAL.md`, `present`, publish | end |

## Per-phase minimum

- `intake`: BP copied; `state.json` valid; `input/BP.md` matches `bp_sha256`.
- `framed`: H0 decision recorded; run type set; scope and non-goals in `RUN.md`.
- `basis`: at least one `B-*` row; every row has role/status/use_mode; critical
  gaps have a route.
- `simulated`: `scenarios/SCENARIOS.md` has base + one alternative, every driver
  has a formula and `B-*` refs, and every scenario has a trigger and human owner;
  `work/` has at least one analyst output and red team; `panel/` has rubric + 3
  verdicts; `pev/a/` has PLAN/EXECUTE/VALIDATE/DISPOSITION;
  `assessment/ASSESSMENT.md` + `assessment/DECISIONS.md` present.
- `reviewed`: H1 decision recorded; route valid.
- `candidates`: at least one `C*/PLAN.md` with the required sections.
- `validated`: `pev/c/` complete; Validator verdict present; H2 decision.
- `closed`: `FINAL.md` has required sections; `./bin/bsim check --gate final` PASS;
  `present` observed; `./bin/bsim publish` PASS.

## Trace and feedback

- Link the session once: `./bin/bsim session <run> --id <sessionId>`.
- At every H node, append what the human said: `./bin/bsim feedback <run> --text`.
- Gate results go to `logs/checks.md` via `./bin/bsim advance`; do not hand-edit it.
- `./bin/bsim trace <run> --write` regenerates the derived `TRACE.md`.
- The DSH session log is the raw trace; the run bundle stores only pointers and
  curated notes.

## Do not

- Do not create a second `state.json` or hand-edit it.
- Do not write `FINAL.md` before `closed`.
- Do not let the Lead write `VALIDATE.md`.
- Do not let the Validator read `EXECUTE.md`.
- Do not let a panelist read another verdict.
- Do not turn an evidence gap into a default number.
