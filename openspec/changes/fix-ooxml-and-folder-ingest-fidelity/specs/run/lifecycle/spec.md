## MODIFIED Requirements

### Requirement: Intake ingest copies and converts closed-format documents or directories into a workspace inbox

`bsim ingest <source> --workspace <dir>` SHALL read an external file or directory read-only and stage converted Markdown, raw copies, `BP.md`, and a relative-path `manifest.json` under `<workspace>/runs/_inbox-<id>/`. Standalone inputs SHALL accept only `.docx`, `.pdf`, `.pptx`, `.md`, `.markdown`, and `.txt`, refusing standalone spreadsheets, legacy `.doc`/`.ppt`, scanned or encrypted PDFs, unsafe paths, and budget overflows without leaving residue.

#### Scenario: Single DOCX, PPTX, PDF, and Markdown files convert deterministically into a workspace inbox

- **WHEN** `bsim ingest` receives a `.docx` with headings, footnotes/endnotes, tracked changes, alternate-content frames, self-closing text runs, and tables, a `.pptx` with ordered visible slides (skipping hidden slides) and speaker notes, a text-layer `.pdf` (including CJK `/ToUnicode` text), or a UTF-8 `.md`/`.txt` file
- **THEN** each source is copied read-only into `<workspace>/runs/_inbox-<id>/raw/`, converted cleanly without XML comments, raw XML leakage, deleted text, duplicated fallback frames, or hidden slides into `extracted/*.md` and `BP.md` with relative-path `manifest.json`, and hidden from `bsim list` and `bsim index`

#### Scenario: Standalone spreadsheets, legacy Office binaries, scanned PDFs, and unsafe targets fail closed

- **WHEN** `bsim ingest` receives a standalone `.xlsx`/`.xls`, legacy `.doc`/`.ppt`, image-only scanned PDF, encrypted PDF, sensitive root (`$DSH_HOME`, `~/.dsh`, `~/.ssh`), escaping symlink, or over-budget directory
- **THEN** the command fails closed with a typed diagnostic code, never mutates the source, and leaves no partial `_inbox-*` residue in `<workspace>/runs/`

#### Scenario: Multi-file directory ingests readable documents and records skipped or scanned entries

- **WHEN** `bsim ingest` runs on an external directory containing mixed narrative documents alongside spreadsheets (`.xlsx`/`.xlsm`/`.csv`/`.tsv` or binary `.xls`/`.xlsb`), unsupported asset files, or scanned PDFs
- **THEN** readable narrative documents and `.xlsx`/`.xlsm`/`.csv`/`.tsv` spreadsheets are copied and converted into `extracted/` (binary `.xls`/`.xlsb` preserved raw in `raw/`) and assembled into bounded `BP.md` (while requiring at least one readable narrative document), skipped/unsupported assets and scanned PDFs are itemized in `manifest.json` without counting non-document assets toward `maxFiles`, and internal symlinks are skipped without escaping the folder
