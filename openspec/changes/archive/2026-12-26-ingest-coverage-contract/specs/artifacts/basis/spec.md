## MODIFIED Requirements

### Requirement: Source readiness and sensitivity are declared

Both `## Sources` Markdown and `basis/sources.json` SHALL validate `kind`, `readiness`, `sensitivity`, and `sha256` with one shared predicate; a `secret` source in either view SHALL fail. `## Coverage` SHALL use `required|useful` and `available|partial|missing`, requiring a route on `required` + `missing` rows and disclosing blind spots or omitted files from `input/materials/manifest.json`.

#### Scenario: Secret source or unknown enum in either view fails the sources gate

- **WHEN** `sources.json` or `BASIS.md ## Sources` declares `sensitivity: secret` or an unknown `kind`, or a `required` + `missing` coverage row lacks a route
- **THEN** `bsim check --gate sources` fails naming the offending row and value

#### Scenario: Ingested readability blind spots require honest Coverage disclosure and fail closed on corrupt manifests

- **WHEN** a case contains `input/materials/manifest.json` (read contained fail-closed) with any gating notice (`pdf_image_pages`, `pptx_embedded_images`, `docx_embedded_images`, `xlsx_uncached_formulas`, `spreadsheet_truncated`, `raw_only_spreadsheet`, `scanned_pdf`, `bp_assembled_truncated`) or `omittedFromBp` entry, versus malformed/non-object/unreadable/symlinked JSON, versus a plain `--bp` case with no manifest
- **THEN** missing disclosures, `state: available` rows, partial-filename collisions (such as `extra.pdf` for `a.pdf`), and malformed/unreadable/symlinked manifests fail `bsim check --gate sources`, matching exact `relPath` or basename-boundary `partial`/`missing` rows pass, and absent manifests remain allowed
