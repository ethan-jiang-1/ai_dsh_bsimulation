## MODIFIED Requirements

### Requirement: Rubric precedes verdicts

The Lead SHALL write `panel/RUBRIC.md` and a filled `panel/brief.md` before any panelist writes a verdict. The brief SHALL bind `- Run:` to `state.json`'s `run_id`, fill every `- <label>:` field, and freeze at least one `B-*` Basis input and one scenario input (`S-*` or base/upside/downside). Missing rubrics, blank labels, foreign run IDs, absent frozen inputs, or (on `v14+`) conclusion labels / leaked recommendation or verdict enums SHALL fail `bsim check --gate panel`.

#### Scenario: Missing rubric, blank brief field, foreign run id, or absent frozen inputs fail

- **WHEN** `panel/RUBRIC.md` is absent, `panel/brief.md` leaves `- Decision question:` empty, binds another `run_id`, or omits `B-*` / scenario references
- **THEN** `bsim check --gate panel` fails naming the missing rubric, field, run binding, or frozen input

#### Scenario: v14 panel brief rejects anchoring conclusion labels and leaked enums while allowing neutral questions

- **WHEN** a `v14+` `panel/brief.md` contains `- Recommendation: ...`, `- Verdict: ...`, `- 结论: ...`, or leaked enums (`conditional_go`, `no_go`, `insufficient_evidence`, `strong_oppose`, `strong_support`), versus a neutral `- Decision question: Should we go ahead or stop?` (or a `v13` case)
- **THEN** `v14+` fails `checkPanel` naming the anchoring line/token while neutral questions and `v7–v13` pass

### Requirement: Verdicts are independent and structured

A panel SHALL contain at least three distinct lens verdict files (`panel/verdicts/<lens>.json`) written independently. Each file SHALL declare a closed verdict value, finite numeric `confidence`, `top_strengths`, `top_risks`, `must_answer_questions`, `kill_criteria` (MAY be empty), and `basis_refs`. Duplicate lenses, fewer than three lenses, blank fields, non-finite confidence, or (on `v14+`) `basis_refs` absent from `basis/basis.json` SHALL fail `bsim check --gate panel`.

#### Scenario: Three distinct structured verdicts pass while duplicate lenses or blank verdicts fail

- **WHEN** three distinct lens files carry valid closed verdicts, finite confidence, and non-empty evidence fields (even with empty `kill_criteria`) versus duplicate lenses or blank evidence arrays
- **THEN** valid distinct verdicts pass `bsim check --gate panel`, while missing/duplicate lenses or blank fields fail naming the file and field

#### Scenario: v14 panel verdicts require every basis_refs entry to exist in basis/basis.json

- **WHEN** a `v14+` verdict cites `B-999` or a non-`B-*` token (or `basis/basis.json` is unreadable), versus a `v13` case
- **THEN** `v14+` fails `checkPanel` naming the offending ref while `v7–v13` stays exempt
