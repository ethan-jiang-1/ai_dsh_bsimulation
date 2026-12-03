# Spec Delta

## ADDED Requirements

### Requirement: Intake ingest copies and converts closed-format documents or directories into a workspace inbox

`bsim ingest <source> --workspace <dir>` SHALL read an external file or directory read-only and stage converted Markdown, raw copies, `BP.md`, and a relative-path `manifest.json` under `<workspace>/runs/_inbox-<id>/`. Standalone inputs SHALL accept only `.docx`, `.pdf`, `.pptx`, `.md`, `.markdown`, and `.txt`, refusing standalone spreadsheets, legacy `.doc`/`.ppt`, scanned or encrypted PDFs, unsafe paths, and budget overflows without leaving residue.

#### Scenario: Single DOCX, PPTX, PDF, and Markdown files convert deterministically into a workspace inbox

- **WHEN** `bsim ingest` receives a `.docx` with headings and tables, a `.pptx` with ordered slides and speaker notes, a text-layer `.pdf` (including CJK `/ToUnicode` text), or a UTF-8 `.md`/`.txt` file
- **THEN** each source is copied read-only into `<workspace>/runs/_inbox-<id>/raw/`, converted into `extracted/*.md` and `BP.md` with relative-path `manifest.json`, and hidden from `bsim list` and `bsim index`

#### Scenario: Standalone spreadsheets, legacy Office binaries, scanned PDFs, and unsafe targets fail closed

- **WHEN** `bsim ingest` receives a standalone `.xlsx`/`.xls`, legacy `.doc`/`.ppt`, image-only scanned PDF, encrypted PDF, sensitive root (`$DSH_HOME`, `~/.dsh`, `~/.ssh`), escaping symlink, or over-budget directory
- **THEN** the command fails closed with a typed diagnostic code, never mutates the source, and leaves no partial `_inbox-*` residue in `<workspace>/runs/`

#### Scenario: Multi-file directory ingests readable documents and records skipped or scanned entries

- **WHEN** `bsim ingest` runs on an external directory containing mixed narrative documents alongside a skipped spreadsheet or scanned PDF
- **THEN** readable narrative files are copied and converted into `extracted/` and assembled into bounded `BP.md`, skipped/scanned files are itemized in `manifest.json` with reasons, and internal symlinks are skipped without escaping the folder

### Requirement: Case init guards binary BPs and atomically freezes a staged inbox into input materials

`bsim init` SHALL refuse binary or NUL-bearing payloads passed to `--bp` before creating a case, and SHALL accept `--inbox <dir>` (mutually exclusive with `--bp`) for a contained `<workspace>/runs/_inbox-*` directory, atomically freezing `input/BP.md`, `input/BP.source.json`, and `input/materials/` (`manifest.json` plus `extracted/*.md`) into `<workspace>/runs/case-<slug>/` and removing the staged inbox only after the case commits.

#### Scenario: Binary --bp fails closed before creating a run set

- **WHEN** `bsim init --workspace <ws> --bp <binary-or-docx-file> --type quick_review` runs
- **THEN** `bsim init` exits non-zero guiding the caller to `bsim ingest` and creates no case directory or run-set residue

#### Scenario: Init --inbox atomically freezes materials inside the case and cleans up the inbox

- **WHEN** `bsim init --workspace <ws> --inbox <ws>/runs/_inbox-<id> --type quick_review` succeeds
- **THEN** the new case passes `structure` checks with `input/BP.md` matching `bp_sha256`, preserves `input/materials/manifest.json` and `input/materials/extracted/*.md` with relative-only paths, and removes `<ws>/runs/_inbox-<id>`
