# OWNERS — who writes what

| File / area | Owner |
|---|---|
| `state.json`, `CURRENT.md`, `logs/checks.md` | `bsim` only |
| `RUN_RECORD.md` | `bsim` at init only; write-once |
| `frame/GOAL.md` | Lead at H0; the human confirms it |
| `RUN.md` `## Decision question` | Lead at H0; never a frame duplicate |
| `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` | Lead |
| `scenarios/SCENARIOS.md`, `scenarios/model.json` or `scenarios/timeseries.json` | Lead |
| `work/<lens>.md` | the analyst for that lens |
| `work/red-team.md` | Critic |
| `panel/RUBRIC.md`, `panel/brief.md`, `panel/PANEL.md` | Lead |
| `panel/verdicts/<lens>.json` | that panelist |
| `pev/<lane>/iter-<n>/PLAN.md`, `EXECUTE.md`, `DISPOSITION.md` | Lead / Planner / Executor |
| `pev/<lane>/iter-<n>/VALIDATE.md` | Validator |
| `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `assessment/DECISION.json` | Lead |
| `candidates/C*/PLAN.md` | Lead |
| `deliverables/FINAL.md` | Lead |
| `decisions/DECISIONS.md` | `bsim decide` only (human or operator decision; write-protected against direct agent edits) |
| `journal.md` | `bsim journal` / `bsim` only (append-only; write-protected against direct agent edits) |
| `README.md`, `reference/` | pack; copied at init; not authority |
| `TRACE.md` | `bsim trace --write`; derived |

The Lead does not write `VALIDATE.md`; the Validator does not modify the
validated artifact and does not read `EXECUTE.md` reasoning. A panelist does not
read another verdict.
