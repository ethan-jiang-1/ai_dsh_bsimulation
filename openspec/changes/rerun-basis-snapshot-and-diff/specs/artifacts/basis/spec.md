## MODIFIED Requirements

### Requirement: Source readiness and sensitivity are declared

Both `## Sources` Markdown and `basis/sources.json` SHALL validate `kind`, `readiness`, `sensitivity`, and `sha256` with one shared predicate; `secret` SHALL fail. `## Coverage` SHALL use `required|useful` and `available|partial|missing`, requiring routes on `required` + `missing` rows and disclosing `input/materials/manifest.json` gaps. On `v14+`, `evidence: bp_only` SHALL reject `kind: url` sources and unreadable `frame/GOAL.md` SHALL fail closed.

#### Scenario: Secret source or unknown enum in either view fails the sources gate

- **WHEN** `sources.json` or `BASIS.md ## Sources` declares `sensitivity: secret` or an unknown `kind`, or a `required` + `missing` coverage row lacks a route
- **THEN** `bsim check --gate sources` fails naming the offending row and value

#### Scenario: Ingested readability blind spots require honest Coverage disclosure and fail closed on corrupt manifests

- **WHEN** a case contains `input/materials/manifest.json` (read contained fail-closed) with any gating notice (`pdf_image_pages`, `pptx_embedded_images`, `docx_embedded_images`, `xlsx_uncached_formulas`, `spreadsheet_truncated`, `raw_only_spreadsheet`, `scanned_pdf`, `bp_assembled_truncated`) or `omittedFromBp` entry, versus malformed/non-object/unreadable/symlinked JSON, versus a plain `--bp` case with no manifest
- **THEN** missing disclosures, `state: available` rows, partial-filename collisions (such as `extra.pdf` for `a.pdf`), and malformed/unreadable/symlinked manifests fail `bsim check --gate sources`, matching exact `relPath` or basename-boundary `partial`/`missing` rows pass, and absent manifests remain allowed

#### Scenario: v14 sources gate enforces bp_only against url sources and fails closed on corrupt GOAL.md

- **WHEN** a `v14+` case declares `evidence: bp_only` with a `kind: url` source or carries an unreadable/invalid `frame/GOAL.md` posture, versus `public_research` or a `v13` case
- **THEN** `v14+` fails `bsim check --gate sources` naming the violation while `public_research` and `v7–v13` stay allowed
