# artifacts/expert-panel Specification

## Purpose

Define the independent expert panel (`panel/RUBRIC.md`, `panel/brief.md`, `panel/verdicts/<lens>.json`, `panel/PANEL.md`) whose verdicts serve as structured evidence rather than votes. Excludes subagent dispatch mechanics (`agent/orchestration`).

## Requirements

### Requirement: Rubric precedes verdicts

The Lead SHALL write `panel/RUBRIC.md` and a filled `panel/brief.md` before any panelist writes a verdict. The brief SHALL bind `- Run:` to `state.json`'s `run_id`, fill every `- <label>:` field, and freeze at least one `B-*` Basis input and one scenario input (`S-*` or base/upside/downside). Missing rubrics, blank labels, foreign run IDs, or absent frozen inputs SHALL fail `bsim check --gate panel`.

#### Scenario: Missing rubric, blank brief field, foreign run id, or absent frozen inputs fail

- **WHEN** `panel/RUBRIC.md` is absent, `panel/brief.md` leaves `- Decision question:` empty, binds another `run_id`, or omits `B-*` / scenario references
- **THEN** `bsim check --gate panel` fails naming the missing rubric, field, run binding, or frozen input

### Requirement: Verdicts are independent and structured

A panel SHALL contain at least three distinct lens verdict files (`panel/verdicts/<lens>.json`) written independently (no panelist reads another's verdict). Each file SHALL declare a closed verdict value, finite numeric `confidence`, `top_strengths`, `top_risks`, `must_answer_questions`, `kill_criteria` (MAY be empty), and `basis_refs`. Duplicate lenses, fewer than three distinct lenses, blank judgment/evidence fields, or non-finite confidence SHALL fail the panel gate.

#### Scenario: Three distinct structured verdicts pass while duplicate lenses or blank verdicts fail

- **WHEN** three distinct lens files carry valid closed verdicts, finite confidence, and non-empty evidence fields (even with empty `kill_criteria`) versus duplicate lenses or blank evidence arrays
- **THEN** valid distinct verdicts pass `bsim check --gate panel`, while missing/duplicate lenses or blank fields fail naming the file and field

### Requirement: The chair preserves dissent

`panel/PANEL.md` SHALL report consensus, dissent, conditions, and unanswered questions as four non-placeholder labelled sections without averaging or hiding disagreement. Under split verdicts, consensus SHALL indicate split opinion (English or Chinese) with substantive dissent, and false unanimity or empty dissent SHALL fail the gate. Any `strong_oppose` verdict SHALL surface H1 options for more evidence, rerun, or conditional progression.

#### Scenario: Chair preserves Chinese or English split dissent while false unanimity fails

- **WHEN** verdicts diverge and `PANEL.md` writes split consensus (English or Chinese) with substantive dissent versus claiming unanimous approval or empty dissent
- **THEN** honest split consensus passes `bsim check --gate panel`, while contradictory consensus, empty dissent, or missing sections fail naming the offending line
