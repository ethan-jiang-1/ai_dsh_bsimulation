## ADDED Requirements

### Requirement: journal.md is append-only through bsim journal and fenced from direct writes

`bsim journal <runDir> --text <text> [--actor <actor>]` SHALL append dated entries at the bottom of `journal.md` under the run lock after `assertAgentPack(runDir)`, validating `--actor` against `[A-Za-z0-9._-]+`. Direct agent write/edit and shell mutations targeting `journal.md` SHALL be denied with `BIZSIM_JOURNAL_WRITE_DENIED`, while `bsim journal` and read-only shell commands remain allowed.

#### Scenario: bsim journal appends under lock while direct writes are denied

- **WHEN** a caller invokes `bsim journal <runDir> --text <note>` versus direct `write`/`edit`/shell mutation on `journal.md`
- **THEN** `bsim journal` exits 0 and appends at the bottom of `journal.md` (rejecting missing `--text`, invalid `--actor`, or unknown flags), and direct mutations are denied with `BIZSIM_JOURNAL_WRITE_DENIED`

### Requirement: Present non-template work artifacts fail closed on v14+ full runs without breaking legacy or minimal runs

On `v14+` `stress_test` and `decision_review` runs, `checkTrace` SHALL validate every present non-template `work/*.md` file (excluding `*.template.md`) for regular-file containment, non-empty non-placeholder required sections (`failure modes` + `attacked assumptions` for `work/red-team.md`; `conclusion` + `evidence` for `work/<lens>.md`), and `B-*` citation. Runs omitting `work/`, holding only `*.template.md`, running `quick_review`, or at `v7..v13` SHALL remain unaffected.

#### Scenario: Present bad work artifacts fail v14 checkTrace while absent, template-only, v13, and quick_review pass

- **WHEN** `checkTrace` runs on a `v14` full run with valid vs empty/placeholder/header-only `work/*.md`, versus absent `work/`, template-only `work/`, `v13`, or `quick_review`
- **THEN** valid `work/finance.md` and `work/red-team.md` pass, empty/placeholder/template-copied/missing-`B-*` artifacts fail closed, and absent, template-only, `v13`, and `quick_review` runs pass unchanged
