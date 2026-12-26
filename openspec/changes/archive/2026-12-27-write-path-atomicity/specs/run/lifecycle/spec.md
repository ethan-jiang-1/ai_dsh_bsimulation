## MODIFIED Requirements

### Requirement: Intake ingest copies and converts closed-format documents or directories into a workspace inbox

`bsim ingest <source> --workspace <dir>` SHALL read external sources read-only, write `raw/*`, `extracted/*`, `BP.md`, and relative-path `manifest.json` atomically in a staging dir, and rename it into `<workspace>/runs/_inbox-<id>/`. Standalone inputs SHALL accept only `.docx`, `.pdf`, `.pptx`, `.md`, `.markdown`, and `.txt` with zero residue on failure. `assertContainedInbox()` SHALL run `validateIngestManifestShape()` (`invalid_inbox`). Extracted files carry `signals`/`notices`.

#### Scenario: Single DOCX, PPTX, PDF, and Markdown files convert deterministically into a workspace inbox

- **WHEN** `bsim ingest` receives a `.docx` with headings, footnotes/endnotes, tracked changes, alternate-content frames, self-closing text runs, tables, native XML charts (`word/charts/chart*.xml`), and embedded images, a `.pptx` with ordered visible slides (skipping hidden slides), speaker notes, native XML charts (`ppt/charts/chart*.xml`), and embedded images, a text-layer `.pdf` (including CJK `/ToUnicode` text), or a UTF-8 `.md`/`.txt` file
- **THEN** each source is copied read-only into `<workspace>/runs/_inbox-<id>/raw/`, converted cleanly without XML comments, raw XML leakage, deleted text, duplicated fallback frames, or hidden slides into `extracted/*.md` and `BP.md` (with native XML charts rendered as GFM Markdown tables) with relative-path `manifest.json` carrying `signals` (`chartCount`, `imageCount`, `imageSlides`, `hiddenSlideCount` as applicable) and `notices`, and hidden from `bsim list` and `bsim index`

#### Scenario: Standalone spreadsheets, legacy Office binaries, scanned PDFs, and unsafe targets fail closed

- **WHEN** `bsim ingest` receives a standalone `.xlsx`/`.xls`, legacy `.doc`/`.ppt`, image-only scanned PDF, encrypted PDF, sensitive root (`$DSH_HOME`, `~/.dsh`, `~/.ssh`), escaping symlink, or over-budget directory
- **THEN** the command fails closed with a typed diagnostic code, never mutates the source, and leaves no partial `_inbox-*` residue in `<workspace>/runs/`

#### Scenario: Multi-file directory ingests readable documents and records skipped or scanned entries

- **WHEN** `bsim ingest` runs on an external directory containing mixed narrative documents alongside spreadsheets (`.xlsx`/`.xlsm`/`.csv`/`.tsv` or binary `.xls`/`.xlsb`), mixed text-and-image PDFs (including `/Subtype /Form` XObjects), unsupported asset files, scanned PDFs, or total converted content exceeding `maxAssembledChars`
- **THEN** readable narrative documents and `.xlsx`/`.xlsm`/`.csv`/`.tsv` spreadsheets are copied and converted into `extracted/` (hidden/veryHidden XLSX sheets skipped with `signals.hiddenSheetCount`; uncached formula cells lacking `<v>` counted in `signals.uncachedFormulaCount`; truncation notes avoid misleading `preserved in raw/` claims), binary `.xls`/`.xlsb` files are preserved raw in `raw/` with an unparsed placeholder and recorded with `status: 'raw_only'` (`rawOnly: true`) counted in `summary.rawOnly` rather than `summary.converted` or `summary.skipped`, mixed PDFs walk `/Root -> /Pages -> /Kids` (falling back with `signals.pageOrderApprox: true` when broken on multi-page PDFs) and expand `/Subtype /Form` XObjects before recording true 1-based `signals.imageOnlyPages`, `manifest.json` records `bpTruncated` and `omittedFromBp` when `BP.md` assembly truncates, skipped/unsupported assets and scanned PDFs are itemized without counting non-document assets toward `maxFiles`, and internal symlinks are skipped without escaping the folder

#### Scenario: Atomic staging faults clean up without residue and malformed inbox manifests fail closed

- **WHEN** an atomic rename fails mid-ingest or `assertContainedInbox()` receives a `manifest.json` with invalid `files`, `signals`, `notices`, `omittedFromBp`, or `bpTruncated` structure
- **THEN** ingest throws without leaving `_inbox-*`, staging, `.tmp`, or newly created empty `runs/` residue, and `assertContainedInbox()` fails closed with error code `invalid_inbox`

## ADDED Requirements

### Requirement: Setup registry and host session marks persist atomically under locks

Setup registry writes, removals, and `bsim uninstall` rollbacks SHALL serialize under the shared `withFileLock` primitive (`<home>/bizsim/.setup.lock`), refuse symlinked dirs or non-regular leaves, and replace `setup.json` atomically via temp file + rename. Host `view-sessions` and `reset-sessions` marks SHALL likewise commit atomically, preserving prior files and leaving no `.tmp` residue on failure.

#### Scenario: Concurrent setup writers preserve all profiles and failed renames preserve prior files

- **WHEN** two processes call `writeSetup` concurrently on the same DSH home, or `renameSync` fails during `writeSetup`, `markHostViewSession`, or `markHostResetSession`
- **THEN** concurrent setup writes serialize under `.setup.lock` without losing either profile, and rename failures leave the prior `setup.json`, `view-sessions`, and `reset-sessions` files byte-identical with zero leftover `.tmp` files
