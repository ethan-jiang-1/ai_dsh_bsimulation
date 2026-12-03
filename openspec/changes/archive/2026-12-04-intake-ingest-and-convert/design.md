# Design

## Context

This change operates strictly on the **deterministic software plane** (`packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/scripts/bsim/`, `packages/bizsim-pack/src/cockpit/routes.mjs`) with zero `vendor/dsh/` modifications and zero runtime third-party npm dependencies.

Current owners & constraints:
- `packages/bizsim-pack/package.json` ships zero runtime `dependencies` (only Node `^22.19.0 || >=24.0.0` built-ins and DSH `peerDependencies`), keeping `dsh plugin install` offline-safe and reproducible.
- `packages/bizsim-pack/src/lib/workspace.mjs` and `packages/bizsim-pack/src/cockpit/cases.mjs` already ignore `_`-prefixed entries under `<workspace>/runs/` (`!entry.name.startsWith('_')`), making `<workspace>/runs/_inbox-<id>/` strictly invisible to `bsim list`, `bsim index`, and Cockpit Cases while preserving the invariant that `<workspace>` root only creates `runs/`.
- `packages/bizsim-pack/src/cockpit/routes.mjs` enforces the host's caller decision (`ctx.connection.requestRejection(req)`) on every write route via `observeRouteErrors(ctx, routePath, handler, () => true)`.
- `packages/bizsim-pack/src/lib/init.mjs` stages a new case in an isolated `.init-*` sibling directory and atomically renames it into `<workspace>/runs/case-<slug>`.

## Goals / Non-Goals

**Goals**:
1. Single shared ingest kernel powering both `bsim ingest` and `POST /bizsim/intake/import`.
2. Closed standalone BP format set: `.docx`, `.pdf`, `.pptx`, `.md`, `.markdown`, `.txt`; explicit typed refusals for standalone `.xlsx`/`.xls`/`.csv`/`.tsv` (`unsupported_standalone_excel`), legacy `.doc`/`.ppt` (`unsupported_legacy_office`), unsupported extensions (`unsupported_format`), and binary/NUL content (`binary_bp`).
3. Pure-Node.js deterministic conversion with zero external runtime dependencies:
   - ZIP container parser with ZIP-bomb & path-traversal protection (`node:zlib`).
   - DOCX extractor preserving headings (`#`..`######`), paragraphs, and GFM tables.
   - PPTX extractor preserving presentation slide order (`ppt/presentation.xml` + `.rels`), slide text/tables, and speaker notes (`notesSlides`).
   - PDF text-layer extractor handling Flate/ASCIIHex/ASCII85 streams, `/ToUnicode` CMaps (including UTF-16BE CJK characters), text operators (`BT`/`ET`, `Tf`, `Tj`, `TJ`, `'`, `"`, `Td`/`TD`/`T*`/`Tm`), encrypted-PDF detection (`encrypted_pdf`), and low-density scanned-PDF detection (`scanned_pdf`).
4. Defense-in-depth containment before copying into `<workspace>/runs/_inbox-<id>/`:
   - Source is read-only; never mutated.
   - Rejects sensitive directories (`$DSH_HOME`, `~/.dsh`, `~/.ssh`, `~/.aws`, `~/.gnupg`, pack root, filesystem root, or any parent containing a DSH home/workspace root traversal) and rejects symlinks escaping the source directory (or symlinked source root pointing into protected roots).
   - Enforces hard caps: `MAX_FILES = 30`, `MAX_FILE_BYTES = 20 * 1024 * 1024`, `MAX_TOTAL_BYTES = 50 * 1024 * 1024`, `MAX_EXTRACTED_CHARS = 500_000`.
5. Atomic H0 freeze via `bsim init --inbox <dir>`:
   - Validates `<dir>` is a real `_inbox-*` directory inside `<workspace>/runs/` with a valid `manifest.json` and `BP.md` (rejecting symlinks and escaping paths).
   - Freezes `input/BP.md`, `input/BP.source.json`, and `input/materials/` (`manifest.json` + `extracted/*.md`) inside the staged case before atomic rename, then deletes `_inbox-<id>/` only after rename succeeds.
6. Binary fail-closed guard on `bsim init --bp <path>` (rejects NUL bytes / ZIP/PDF/Office magic headers / unsupported non-UTF8 binary payloads with an actionable message pointing to `bsim ingest`).

**Non-Goals**:
- No OCR engine for scanned PDFs (detect and surface `scanned_pdf` honestly instead).
- No browser binary multipart upload endpoint (single-file uploads remain on DSH native `dsh-client-file-upload`; `/bizsim/intake/import` only receives a local filesystem path picked by DSH `uiWorkspace.pickDirectory()`).
- No client UI or Lead prompt edits in this change (Change 2/2).

## Decisions

1. **Zero-dependency pure-Node.js extractors split into 4 focused modules** (each kept clean and well below the complexity budget `max: 40`):
   - `ingest-zip.mjs`: minimal safe ZIP EOCD + central-directory reader using `node:zlib.inflateRawSync` with uncompressed size/entry caps and traversal guard.
   - `ingest-ooxml.mjs`: DOCX (`word/document.xml`) and PPTX (`ppt/presentation.xml` + slides + notes) XML-to-Markdown extractors.
   - `ingest-pdf.mjs`: pure-JS PDF stream + `/ToUnicode` CMap + text-operator extractor with `encrypted_pdf` and `scanned_pdf` classification (`nonWhitespaceChars < Math.max(40, pageCount * 20)`).
   - `ingest.mjs`: containment/security boundary, closed-format policy, single-file vs multi-file directory staging into `<workspace>/runs/_inbox-<id>/`, and manifest/BP assembly.
2. **Multi-file directory assembly rules**:
   - Skips hidden dotfiles/dirs (`.git`, `.DS_Store`, `node_modules`, `__MACOSX`), ignores symlinks (recording them as `skipped` with reason `symlink_skipped` rather than following outside the folder), and refuses if the root itself is a protected/sensitive directory.
   - Converts all supported narrative documents (`.md`, `.markdown`, `.txt`, `.docx`, `.pptx`, `.pdf`) into `extracted/<nn>-<safe-name>.md` and copies original source bytes into `raw/<nn>-<safe-name><ext>` for full provenance.
   - In multi-file directory mode, spreadsheets (`.xlsx`/`.xls`/`.csv`/`.tsv`) and other unsupported files are **recorded in `manifest.json` as skipped with clear reason** (rather than aborting the whole folder if at least one readable narrative document exists), whereas a **standalone single file** of `.xlsx`/`.xls` or `.doc`/`.ppt` fails immediately with its typed error code (`unsupported_standalone_excel` / `unsupported_legacy_office`).
   - If a directory has zero readable text-bearing documents (e.g. only Excel files, only images, or only scanned PDFs), ingest refuses cleanly with a structured error (`no_readable_documents` or `all_scanned_pdf`) and removes the temporary inbox so no empty junk remains under `runs/`.
   - Synthesizes `<inbox>/BP.md`: for a single file, `BP.md` is the clean converted Markdown directly; for a multi-file directory, `BP.md` is a bounded structured compilation (`# Intake Materials Summary` + source index table + per-file sections citing `input/materials/extracted/<name>.md` within budget).
3. **Inbox staging location & atomic cleanup**:
   - `<workspace>/runs/_inbox-<timestamp>-<rand>/` is written inside a `.staging-` sibling or directly created with `0o700` and cleaned up on any error so failed ingests leave zero residue.
   - `bsim init --inbox <dir>` verifies `<dir>` is contained inside `<workspace>/runs/` with basename matching `/^_inbox-[a-z0-9-]+$/i`, contains no symlinks, reads `BP.md` + `manifest.json` + `extracted/*.md` into the staged case's `input/BP.md` + `input/materials/`, commits the case via atomic `renameSync`, and only then removes `_inbox-<id>/`.
   - `input/BP.source.json` records `schema: 1`, `name` (basename only — never leaking host absolute paths, preserving `structure` gate rule), `sha256`, `captured_at`.
   - `manifest.json` stores only relative names/paths (`relPath`, `extractedRel`, `rawRel`, `sha256`, `bytes`, `format`, `status`, `warnings`, `pageCount`/`slideCount`) — never leaking host absolute paths into case artifacts!
4. **Thin Host route `POST /bizsim/intake/import`**:
   - Registered in `registerCockpitRoutes` with `observeRouteErrors(ctx, '/bizsim/intake/import', intakeImportRoute(ctx, defaultWorkspaceConfig), () => true)`.
   - Accepts JSON `{ workspace: string, sourcePath: string }` (capped at 64 KB body).
   - Validates `workspace` via `workspaceOfRequest` (refusing DSH default-workspace and non-absolute/protected workspaces) and delegates to `ingestToInbox({ workspace, sourcePath, home })`.
   - Returns `201` with `{ inboxRel, manifestRel, bpRel, summary, files, warnings }` (all paths workspace-relative, e.g. `runs/_inbox-...`). Refusals return `400` with `{ error, code, details? }`.

## Alternatives

1. **Adding `pdf-parse` / `pdfjs-dist` / `mammoth` as runtime npm dependencies**:
   - Rejected: `packages/bizsim-pack/package.json` intentionally ships zero runtime dependencies (`pack` and offline tarball install stay minimal, deterministic, and immune to supply-chain or native canvas/worker bundling failures). Pure Node.js OOXML + PDF text/CMap extraction covers business documents cleanly with zero install footprint.
2. **Shelling out to OS binaries (`pdftotext`, `textutil`, `python3`)**:
   - Rejected: violates cross-platform portability (`AGENTS.md` / `docs/engineering/repo-hygiene.md`), breaks on minimal Windows/Linux hosts, and introduces subprocess/quoting attack surface.
3. **Passing external absolute paths directly to Lead/subagents without copying**:
   - Rejected: violates DSH sandbox containment for bash-less workers, exposes cases to external mutation (breaking `sha256` provenance), and breaks `bsim export` self-containment.

## Risks / Trade-offs

- **Complex PDF font encodings**: Some exotic PDFs use custom Type0/CIDFont encodings without `/ToUnicode` CMaps or vector-outlined text. Mitigation: detect low printable/meaningful text density and explicitly classify as `scanned_pdf` with clear remediation guidance instead of silently producing garbled or empty text.
- **Route count assertions in existing cockpit tests**: Existing tests (`tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/contracts/dsh-plugin-lifecycle.spec.mjs`) assert the exact list of registered routes. We will update those exact route lists alongside dedicated tests for `POST /bizsim/intake/import`.

## Migration Plan

none
