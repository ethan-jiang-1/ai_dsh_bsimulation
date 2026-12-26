# Design

## Context

- Plane: deterministic software plane (`bsim ingest`, `bsim check --gate sources`).
- Checked rejected: `R-001` (no `vendor/dsh` edits), `R-003` (zero third-party runtime dependencies — pure XML & PDF stream parsing only), `R-015` (no `preset.patch.yml` edits), `R-024` (contained reads via `readJsonObject` and AST/structured helpers), `R-025` (typed `absent` vs `unreadable`/malformed distinction when reading optional `input/materials/manifest.json`), `R-049` (2 capabilities, 2 modified requirements, 2 delta blocks).
- Active triggers checked: none fired for this slice.

## Goals / Non-Goals

- Goals:
  1. Single zero-`node:*` shared contract (`ingest-contract.ts` under `packages/bizsim-pack/src/shared/`) consumed by ingest, `sources` gate, and later cockpit projection/UI (change 2/3).
  2. Deterministic pure-Node extraction of OOXML native XML charts (`ppt/charts/chart*.xml`, `word/charts/chart*.xml`).
  3. Accurate PDF 1-based page ordering via `/Root -> /Pages -> /Kids` plus `/Subtype /Form` expansion prior to image-only page detection.
  4. Honest `raw_only` classification for folder `.xls`/`.xlsb`, accurate XLSX uncached-formula & hidden-sheet counts, accurate truncation messages, and `bpTruncated` / `omittedFromBp` manifest fields.
  5. Fail-closed `input/materials/manifest.json` verification inside `bsim check --gate sources`.
- Non-Goals:
  - No OCR or external binary dependencies (`R-003`).
  - No hard blocking of `bsim ingest` or `bsim init --inbox` on partial/blind-spot documents.
  - No cockpit UI or `start/SKILL.md` changes in this slice (2/3 and 3/3).

## Decisions

1. **Zero-`node:*` shared readability contract**: Place `IngestFileSignals`, `IngestNoticeCode`, `IngestSummary`, `deriveIngestFileNotices`, `summarizeManifestCoverageGaps`, and pure-string `coverageItemMatchesFile` under `packages/bizsim-pack/src/shared/`. Use POSIX string splitting instead of `node:path` so browser bundles in change 2/3 can import the same module directly.
2. **Chart extraction**: Parse DrawingML chart XML (`c:chart` / `c:title` / `c:ser` / `c:tx` / `c:cat` / `c:val` / `c:xVal` / `c:yVal`) with namespace-prefix stripping and existing balanced-tag helpers in `ingest-ooxml.ts`. Render series × categories as a GFM Markdown table inline at the slide (PPTX) or document body block (DOCX).
3. **PDF page tree & Form XObjects**: Walk `/Root` → `/Pages` → `/Kids` with cycle protection and depth cap (64), falling back to object iteration with `pageOrderApprox: true` only when a multi-page PDF has an unresolvable/broken page tree. Resolve `/Resources /XObject` root-down (matching existing font inheritance), expand `/Subtype /Form` recursively (depth cap 8, cycle-guarded) when extracting page text and checking image draw operators (`Do` targeting `/Subtype /Image` or inline `BI...EI`). Mark a 1-based page in `imageOnlyPages` iff extracted text on that page has 0 non-whitespace characters AND it draws/references an image.
4. **Honest `raw_only` & truncation**: Folder `.xls`/`.xlsb` return `status: 'raw_only'` (`rawOnly: true`), still copy raw bytes to `raw/`, write an honest unparsed note to `extracted/` and `BP.md`, and increment `summary.rawOnly` (excluded from both `summary.converted` and `summary.skipped`). Fix truncation notes across XLSX/CSV/TSV to point at the source workbook rather than claiming `preserved in raw/` inside frozen cases. Return `{ markdown, bpTruncated, omittedFromBp, truncatedInBp }` from `buildDirectoryBpMarkdown`, attach `'bp_assembled_truncated'` (a gating notice) to any partially truncated file record, and emit a warning whenever `bpTruncated` is true. Preserve `signals`/`notices` (e.g. `xlsx_hidden_sheets`) on skipped all-hidden `.xlsx` files.
5. **Deterministic Coverage disclosure matching**: `coverageItemMatchesFile(coverageItem, relPath)` strips backticks, normalizes `\` to `/`, lowercases, and accepts either the full `relPath` or exact `basename` bounded by start/end/whitespace/punctuation (`()[]<>:,;/"'`), preventing `extra.pdf` from falsely matching `a.pdf`. `checkIngestManifestCoverage` reads `input/materials/manifest.json` with `{ rejectSymlinks: true }` and runs `validateIngestManifestShape` before summarizing gaps (also flagging bare `{ bpTruncated: true }`).

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `checkIngestManifestCoverage` | `input/materials/manifest.json` absent (`status === 'absent'`) → no-op, gate stays green for plain `--bp` runs | invalid JSON, non-object JSON (`null`/`[]`), malformed subfields (`files`, `signals`, `notices`, `omittedFromBp`, `bpTruncated`), or unreadable file → fail closed naming `input/materials/manifest.json` | v2+ run without manifest passes; manifest without `signals` / `notices` / `omittedFromBp` / `bpTruncated` yields zero gaps and passes (except `status: 'raw_only'` or `'scanned_pdf'`, which always require disclosure) | manifest with gating `notices` (incl. `bp_assembled_truncated`), `signals`, `raw_only`/`scanned_pdf`, `bpTruncated: true`, or `omittedFromBp` requires a matching `BASIS.md ## Coverage` row (`coverageItemMatchesFile`) with `state ∈ { partial, missing }` | pure filesystem/artifact check; identical result in same or new session | adding the missing `partial`/`missing` row to `BASIS.md ## Coverage` passes `bsim check --gate sources` cleanly |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checkIngestManifestCoverage` | `readJsonObject(runDir, 'input/materials/manifest.json', { rejectSymlinks: true })` rejects external, internal, dangling-internal, and parent-dir symlinks fail closed | permission/directory/IO failure surfaces as non-`absent` read failure and fails the `sources` gate naming `input/materials/manifest.json` |

## Alternatives

- **Hard-block `bsim ingest` / `bsim init` on mixed PDFs or truncation**: Rejected — blocks real startup decks that mix text slides with screenshot financial tables; transparent warning + `BASIS.md ## Coverage` disclosure preserves usability while preventing silent hallucinations.
- **Add native OCR dependency**: Rejected — violates `R-003` (zero third-party runtime dependencies) and degrades cross-platform portability.
- **Duplicate coverage matching logic inside `sources.ts` and cockpit UI**: Rejected — centralizing in `packages/bizsim-pack/src/shared/` keeps one truth source across host, gate, and client.
- Promote to openspec/rejected/: no (local contract tightening within existing ingest and sources boundaries)

## Risks / Trade-offs

- Reclassifying `.xls`/`.xlsb` from `converted` to `raw_only` changes `summary.converted` on folders containing binary Excel files (`tests/lib/run/ingest.spec.ts` asserts the honest `converted === 2, rawOnly === 1`).
- Complex PDFs with unusual indirect `/Resources` or compressed object streams may still fall back to `pageOrderApprox: true`, which is explicitly surfaced rather than silently assumed ordered.

## Migration Plan

none (additive fields on `manifest.json`; historical runs without `manifest.json` or without `signals` stay valid).
