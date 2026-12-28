# run/lifecycle Specification

## Purpose

Define case lifecycle operations outside the core phase state machine: write-once identity records, atomic material reruns, run-set listing and derived indexes, agent-pack acceptance and copy-forward migration, relocatable case discovery, verifiable export/import, real-directory archive/restore/purge, contained case I/O, and named CLI error reporting. Excludes phase transitions and human decision ledgers (`run/protocol`).

## Requirements

### Requirement: Run-set listing and derived index use case language without selecting a latest

`bsim list` and `bsim index` SHALL use case language in human output (preserving `run_id` in JSON), list every active case in `<workspace>/runs/` without selecting a "latest" default, and treat `INDEX.md` strictly as manual derived data (byte-identical when unchanged, never mutating `state.json`).

#### Scenario: List and manual derived index show all cases without mutating state

- **WHEN** `bsim list` and `bsim index` run on a workspace holding multiple cases
- **THEN** all active cases are listed in case language with no "latest" selection, `INDEX.md` is byte-identical when nothing changed, and `state.json` is never modified

### Requirement: A run's identity record is write-once

`bsim init` SHALL write a `RUN_RECORD.md` matching `state.json`'s immutable identity (`run_id`, `run_type`, `bp_sha256`, `created_at`, schema version) once at creation; subsequent mutations to identity fields SHALL fail the `record` / `structure` gate.

#### Scenario: Init writes matching identity record and post-creation tamper fails

- **WHEN** `bsim init` creates a case and later `RUN_RECORD.md` disagrees with `state.json`
- **THEN** initial verification passes and any identity drift fails the `record` gate

### Requirement: Rerun executes an atomic material iteration with collision rollback

For a run at `simulated`, `reviewed`, or `validated`, `bsim rerun` SHALL archive iteration dirs under `history/`, snapshot present `basis/{basis,sources}.json` (leaving live `basis/` intact), increment `iteration`, return to `basis`, and commit atomically (rolling back on collision/symlink/commit faults). On `<9` runs, `rerun` skips `assessment/DECISION.template.json`. `bsim diff` reports cross-iteration changes read-only.

#### Scenario: Atomic rerun rotates evidence and rolls back on collision or commit failure

- **WHEN** `bsim rerun` succeeds at `simulated`, collides with an existing history target, encounters a symlinked `basis/basis.json`, or fails during state/compass commit
- **THEN** successful reruns archive evidence plus `history/iter-<n>/basis/{basis,sources}.json` while keeping live `basis/` intact and return to `basis`, while collisions, symlinks, or commit failures roll back all moves and snapshot residue

#### Scenario: bsim diff reports cross-iteration changes read-only and degrades without prior basis snapshot

- **WHEN** `bsim diff <run> [--from <n>] [--to <n>] [--json]` runs after a rerun with changed `basis`, metrics, panel verdicts, and `DECISION.json` call, versus missing `history/iter-0/basis/` or `iteration === 0`
- **THEN** it reports structured basis/metric/panel/decision diffs without mutating `state.json`, and degrades gracefully when prior `basis/` is absent or no prior iteration exists

#### Scenario: Pre-v9 rerun skips DECISION.template.json while keeping v4+ guard

- **WHEN** `bsim rerun` rotates a `v8` run versus an unversioned run
- **THEN** the `v8` run completes without copying `assessment/DECISION.template.json`, and the unversioned run fails mentioning `v4+`

### Requirement: A case records its agent pack and migrates or accepts compat explicitly

`bsim init` SHALL record `agent_pack`. Drifted same-schema `bin/bsim.mjs` allows only `accept-pack`, `migrate-case`, and `status`. Unpinned cases with matching `pack_accept` report `accepted` (recording `name`; retries exit 2). Terminal cases (`closed`/`superseded`) refuse `accept-pack` (HTTP 400). `migrate-case` preserves source bytes and refreshes manuals/`reference/*` only on current-schema sources.

#### Scenario: Explicit pack acceptance and copy-forward migration preserve source cases

- **WHEN** a case encounters a drifted same-schema pack or runs `bsim migrate-case <src> <dst>`
- **THEN** drift stays blocked until `bsim accept-pack`, and `migrate-case` creates a migrated copy leaving `<src>` byte-identical

#### Scenario: Allowlisted recovery and diagnostic commands resolve drifted same-schema cases

- **WHEN** a same-schema case records a prior pack version absent from `$DSH_HOME/profiles/*` and runs `./bin/bsim status`, `./bin/bsim accept-pack`, or `./bin/bsim migrate-case` versus `./bin/bsim decide` or `./bin/bsim advance`
- **THEN** `status`, `accept-pack`, and `migrate-case` resolve through the installed pack while unaccepted write commands remain exit-127 refused

#### Scenario: Explicit pack acceptance handles unpinned retries and refuses terminal cases

- **WHEN** an unpinned `v9` case runs `bsim accept-pack` twice, or a `closed`/`superseded` case calls `bsim accept-pack` or `POST /bizsim/case/accept-pack`
- **THEN** the first unpinned accept records `name` and reports `accepted`, the second exits 2 with `already accepted`, and terminal cases fail closed (HTTP 400) leaving `state.json` untouched

#### Scenario: migrate-case preserves historical manuals on older-schema sources

- **WHEN** `bsim migrate-case` copies a `v11` source versus a `v14` source carrying custom `AGENTS.md` and `reference/PHASES.md`
- **THEN** the `v11` copy preserves the source manuals verbatim while the `v14` copy refreshes them to the current pack, and both leave `<src>` untouched

### Requirement: Case entry and discovery are relocatable outside DSH-owned roots

A moved case directory SHALL continue running via `BSIM_PACK` (reporting invalid `BSIM_PACK` explicitly), and `bsim init` / `bsim index` SHALL refuse to create or index cases inside any DSH-owned root (`$DSH_HOME`, `~/.dsh`, or their subroots).

#### Scenario: Moved case runs via BSIM_PACK and DSH-owned roots are refused

- **WHEN** a case is moved to a new path and invoked with `BSIM_PACK`, or `bsim init`/`index` targets a DSH-owned root
- **THEN** the moved case runs cleanly (naming bad `BSIM_PACK` values) and DSH-owned targets are refused before writing

### Requirement: Export and import transfer verifiable cases without DSH session logs or pointers

`bsim export` SHALL write a manifest-first tar archive with per-file hashes and SHALL exclude any DSH session logs even if present inside the case. `bsim import` SHALL verify the manifest and hashes, create a new case leaving the source untouched, and clear any foreign `session_id` pointer from the imported case.

#### Scenario: Export/import round-trips verifiable cases while stripping session logs and foreign pointers

- **WHEN** a case containing a session log and `session_id` is exported and imported into a new case
- **THEN** the archive verifies hashes and excludes session logs, the imported case clears the foreign `session_id`, and the source remains untouched

### Requirement: Archive, restore, and purge are explicit real-directory operations

`bsim archive`, `bsim restore`, and `bsim purge` SHALL require `--yes` where destructive, hold the writer lock via `withCaseMove` (cleaning carried `.bsim.lock` in `finally`), operate only on real directories (refusing symlinked `.archive` or targets), hide archived cases from `bsim list`, leave session logs untouched, and make late writes refuse with `.archive` without recreating ghost directories.

#### Scenario: Explicit archive moves real directories and refuses symlinked .archive

- **WHEN** `bsim archive <case> --yes` runs on a real workspace versus a symlinked `.archive` destination
- **THEN** valid archives move under `.archive` and disappear from `bsim list`, while symlinked destinations fail without moving files

#### Scenario: Archive waits for a live writer and carries no lock

- **WHEN** `bsim archive` runs while another process holds the case's writer lock, or the case carries a dead lock token
- **THEN** the archive waits for the live holder and moves the case after it releases, reclaims a dead token and moves immediately, and the archived bundle contains no `.bsim.lock`

#### Scenario: Restore and purge wait for a live writer, exception exits clean carried locks, and late writes refuse without ghost directories

- **WHEN** `bsim restore` or `bsim purge` contends with a live lock, a post-rename archive step throws, or a late writer targets an archived case path
- **THEN** `restore` and `purge` wait or fail closed, exception exits leave no `.bsim.lock` in the moved bundle, late writers emit a readable `.archive` refusal, and no ghost directory is recreated to block `bsim restore`

### Requirement: Case operations use contained I/O channels and reject invalid paths

Case-domain commands, lifecycle moves, and identity transfers SHALL read and write strictly through contained I/O channels (refusing symlinked leaves via `O_NOFOLLOW` and symlinked target parents) and SHALL reject non-string or NUL-bearing path targets before touching the filesystem.

#### Scenario: Symlinked leaves, symlinked parents, and NUL paths fail before touching disk

- **WHEN** `appendContained`, `bsim adopt`, or `assertContainedPath` receives a symlinked leaf/parent, a non-string, or a NUL-bearing path
- **THEN** the operation fails closed and leaves outside targets intact

### Requirement: CLI commands report missing, unreadable, malformed, or non-object artifacts by name

`bsim calc`, `bsim research`, `bsim import`, `bsim digest`, `bsim index`, and other case CLI commands SHALL report missing artifacts, unreadable/directory artifacts (`INDEX.md` as directory, etc.), malformed flags, and non-object JSON (`null`, arrays, scalars) with explicit named diagnostics rather than raw `ENOENT` or `TypeError` crashes.

#### Scenario: Non-object JSON, wrong-kind artifacts, and missing files report explicit diagnostics

- **WHEN** `calc`, `research`, `import`, `digest`, or `index` encounters `null` JSON, a directory where a file is expected, or a missing artifact
- **THEN** the command exits non-zero naming the artifact or JSON-object error instead of throwing raw `TypeError`/`ENOENT`

### Requirement: Intake ingest copies and converts closed-format documents or directories into a workspace inbox

`bsim ingest <source> --workspace <dir>` SHALL read external sources read-only, write `raw/*`, `extracted/*`, `BP.md`, and relative-path `manifest.json` (`schema: 1`) atomically into `<workspace>/runs/_inbox-<id>/`. Standalone inputs allow `.docx`/`.pdf`/`.pptx`/`.md`/`.markdown`/`.txt`. Manifest validation checks `schema: 1` when present, and all persisted artifact schemas are registered under the `pack` gate.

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

#### Scenario: Unsupported manifest, settings, and research versions fail closed and registry stays intact

- **WHEN** `manifest.json` carries `schema: 2`, `_run-settings.json` carries `v: 2`, `research/plan.json` or `results.json` carries `schema: 2`, or `pack` checks the artifact schema registry
- **THEN** readers reject unsupported versions explicitly and the `pack` gate verifies all 27 registered artifact schemas and specimen invariants

### Requirement: Case init guards binary BPs and atomically freezes a staged inbox into input materials

`bsim init` SHALL refuse binary or NUL-bearing payloads passed to `--bp` before creating a case, and SHALL accept `--inbox <dir>` (mutually exclusive with `--bp`) for a contained `<workspace>/runs/_inbox-*` directory, atomically freezing `input/BP.md`, `input/BP.source.json`, and `input/materials/` (`manifest.json` plus `extracted/*.md`) into `<workspace>/runs/case-<slug>/` and removing the staged inbox only after the case commits.

#### Scenario: Binary --bp fails closed before creating a run set

- **WHEN** `bsim init --workspace <ws> --bp <binary-or-docx-file> --type quick_review` runs
- **THEN** `bsim init` exits non-zero guiding the caller to `bsim ingest` and creates no case directory or run-set residue

#### Scenario: Init --inbox atomically freezes materials inside the case and cleans up the inbox

- **WHEN** `bsim init --workspace <ws> --inbox <ws>/runs/_inbox-<id> --type quick_review` succeeds
- **THEN** the new case passes `structure` checks with `input/BP.md` matching `bp_sha256`, preserves `input/materials/manifest.json` and `input/materials/extracted/*.md` with relative-only paths, and removes `<ws>/runs/_inbox-<id>`

### Requirement: Setup registry and host session marks persist atomically under locks

Setup registry writes, removals, and `bsim uninstall` rollbacks SHALL serialize under the shared `withFileLock` primitive (`<home>/bizsim/.setup.lock`), refuse symlinked dirs or non-regular leaves, and replace `setup.json` atomically via temp file + rename. Host `view-sessions` and `reset-sessions` marks SHALL likewise commit atomically, preserving prior files and leaving no `.tmp` residue on failure.

#### Scenario: Concurrent setup writers preserve all profiles and failed renames preserve prior files

- **WHEN** two processes call `writeSetup` concurrently on the same DSH home, or `renameSync` fails during `writeSetup`, `markHostViewSession`, or `markHostResetSession`
- **THEN** concurrent setup writes serialize under `.setup.lock` without losing either profile, and rename failures leave the prior `setup.json`, `view-sessions`, and `reset-sessions` files byte-identical with zero leftover `.tmp` files
