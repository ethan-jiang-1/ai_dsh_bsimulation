# Method library

Methods are on-demand procedures. Read only the one the task or skill names.

| Method | Use when | Output |
|---|---|---|
| `start` | a new project with no case yet | H0 card, then the run bundle |
| `intake` | a new BP arrives | claims/numbers/assumptions/gaps list |
| `basis` | building B-* rows | `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` |
| `simulate` | turning the BP into a model | engine scenario JSON (`model.json` / `timeseries.json` / `funnel-cohort.json` / `inventory-wc.json` / `pricing-mix.json`), `scenarios/SCENARIOS.md` |
| `domain-analysis` | analyst lens work under `work/<lens>.md` | `work/<lens>.md` |
| `sim-engines` | choosing, switching, or modeling across the 5 deterministic engines (`bizsim_methods`) | engine scenario JSON, `scenarios/SCENARIOS.md` |
| `red-team` | adversarial review | `work/red-team.md` |
| `panel-review` | preparing and chairing the independent panel | `panel/RUBRIC.md`, `panel/brief.md`, `panel/PANEL.md` |
| `pev-validate` | independent PEV-A/PEV-C validation | `pev/*/VALIDATE.md`, `candidates/*/pev/c/*/VALIDATE.md` |
| `synthesize` | reviewing, H1 route, and assessment | `assessment/ASSESSMENT.md`, `assessment/DECISION.json` |
| `candidate` | candidate route after H1 `candidates` | `candidates/<id>/PLAN.md`, `candidates/DISPOSITION.md` |
| `deliver` | H2 and the decision brief | `deliverables/FINAL.md` |

Each method lives as the skill of that name in the preset that owns it; this
page is a pointer, not a second copy. If a method is missing, record the gap in
`human/FEEDBACK.md` and the journal rather than inventing one silently.
