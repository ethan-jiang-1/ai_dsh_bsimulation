# Proposal: intake-ingest-and-convert

## Why

BizSim currently assumes every business plan arrives as a UTF-8 Markdown or plain-text file directly readable by `tool-fs` and `bsim init --bp`. In practice, business managers bring Word (`.docx`), PDF (`.pdf`), PowerPoint (`.pptx`), or multi-file project folders located outside the BizSim workspace (or inside DSH's attachment store). Two structural gaps block safe, reliable intake:

1. **No deterministic format conversion or closed-format enforcement**: `.docx`, `.pptx`, and `.pdf` cannot be read cleanly as UTF-8 text; scanned/image-only PDFs can silently yield empty text; standalone spreadsheets (`.xlsx`/`.xls`) lack business narrative and should not be accepted as a standalone BP; and `bsim init --bp` lacks a binary fail-closed guard.
2. **External path boundary & sandbox escape risk**: Reading external files or directories in place from outside `<workspace>` exposes Lead and bash-less worker subagents (`analyst`/`critic`/`panelist`/`validator`) to permission/sandbox boundary failures, breaks `sha256` immutability if source files mutate, and violates self-contained case portability (`bsim export`).

## 可观察断言

- 入口: `bsim ingest <file-or-dir> --workspace <dir>`, `bsim init --workspace <dir> --inbox <dir> --type <type>`, and `POST /bizsim/intake/import`
- 看到: External closed-format files (`.docx`/`.pdf`/`.pptx`/`.md`/`.txt`) or multi-file project directories are read-only copied and converted into `<workspace>/runs/_inbox-<id>/` (`raw/`, `extracted/*.md`, `BP.md`, `manifest.json`) with scanned-PDF detection and strict containment/size/symlink limits, then atomically frozen into `<workspace>/runs/case-<slug>/input/` (`BP.md` + `materials/`) at `bsim init --inbox`, while standalone `.xlsx`/`.xls`, legacy `.doc`/`.ppt`, binary `--bp`, symlink escapes, and unauthenticated HTTP callers fail closed.
- 反例: Pass a raw binary/ZIP `.docx` directly to `bsim init --bp`, or drop caller auth on `POST /bizsim/intake/import`; the new ingest/init/route spec tests must turn red.

## What Changes

- Introduce one shared deterministic intake ingest & conversion kernel in `packages/bizsim-pack` (zero third-party runtime dependencies; pure Node.js built-ins `node:zlib` + `node:crypto` + `node:fs`):
  - Closed standalone BP format set: `.docx`, `.pdf`, `.pptx`, `.md`, `.markdown`, `.txt`; structured refusal for standalone `.xlsx`/`.xls`/`.csv`/`.tsv` and legacy binary `.doc`/`.ppt`.
  - Pure-Node OOXML extraction for `.docx` (headings, paragraphs, tables) and `.pptx` (true slide order via `presentation.xml` + relationships, slide body/tables, speaker notes).
  - Pure-Node PDF text extraction (deflate/hex/ASCII85 streams, `/ToUnicode` CMap including CJK BMP/surrogates, text operators) with explicit scanned-PDF (`scanned_pdf`) and encrypted-PDF (`encrypted_pdf`) detection.
  - Safe external-to-workspace staging into `<workspace>/runs/_inbox-<id>/` (`raw/`, `extracted/`, `BP.md`, `manifest.json`) enforcing read-only source handling, symlink-escape refusal, sensitive-root refusal (`$DSH_HOME`, `~/.dsh`, `~/.ssh`, `~/.aws`, `~/.gnupg`, pack root, filesystem root), and bounded budgets (≤ 30 files, ≤ 20 MB/file, ≤ 50 MB total, bounded assembly).
- Add `bsim ingest <source> --workspace <dir> [--json]` CLI command delegating directly to the shared kernel.
- Harden `bsim init`: add binary fail-closed guard on `--bp`, and add `--inbox <dir>` (mutually exclusive with `--bp`) to atomically freeze `input/BP.md` + `input/materials/` (`extracted/` + `manifest.json`) inside `runs/case-<slug>/` and remove the staged `_inbox-<id>/`.
- Add thin authenticated Host route `POST /bizsim/intake/import` (under the unified host caller-auth guard) accepting a local external file or directory path + workspace and delegating directly to the shared ingest kernel.
- 明确不做：No browser multipart upload service, no client UI slots or Lead prompt/skill changes (Change 2/2 `concierge-intake-ui-and-lead-triage`), no `vendor/dsh/` edits, no OCR engine dependency.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: Add closed-format safe intake ingest (`bsim ingest`) and binary-guarded `bsim init --bp` / atomic `bsim init --inbox` freeze into case `input/materials/`.
- `cockpit/projection`: Add authenticated `POST /bizsim/intake/import` route delegating to the shared ingest kernel and include it in the authenticated write-route requirement.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/` (new ingest/zip/ooxml/pdf modules + `init.mjs`), `packages/bizsim-pack/scripts/bsim/` (new `commands/ingest.mjs`, `commands/lifecycle.mjs`, `cli.mjs`), `packages/bizsim-pack/src/cockpit/routes.mjs`, `docs/architecture/cockpit.md`, `docs/reference/spec-trace.md`, `tests/`.
- Compatibility: Strictly additive (`bsim ingest`, `bsim init --inbox`, `POST /bizsim/intake/import`); existing `bsim init --bp <utf8-md-or-txt>` cases and schema version remain 100% compatible; `runs/_inbox-*` is already excluded from `bsim list`, `bsim index`, and `readCases`.
- Acceptance: `pnpm openspec:check`, `pnpm test`, `pnpm verify` (including `pack-install`), plus targeted unit/e2e/fault-injection suites covering all formats, scanned/encrypted PDFs, standalone Excel refusal, symlink/sensitive-dir escapes, budget caps, atomic H0 freeze, and route auth.

## Decomposition

- source_issue: `2026-12-04-executive-concierge-guided-intake`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Change 1 delivers the deterministic, independently verifiable ingest/convert/freeze backend (`run/lifecycle` + `cockpit/projection`); Change 2 (`concierge-intake-ui-and-lead-triage`) builds the DSH-native client UI and Lead orchestration on top (`cockpit/ui` + `agent/orchestration`), keeping each change within <= 2 capabilities and <= 4 requirements.
- not_split_because: `bsim ingest`, `bsim init --inbox`, and `POST /bizsim/intake/import` share one ingest kernel and one inbox-to-case contract; splitting them would duplicate tests across an incomplete boundary.
- landing_order: `intake-ingest-and-convert` -> `concierge-intake-ui-and-lead-triage`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/init.mjs` + new ingest kernel & `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: protocol
- bounded question: How does BizSim safely copy, convert, validate, and atomically freeze external closed-format documents or multi-file project folders into a contained workspace inbox and case bundle without third-party dependencies or sandbox escapes?
- adjacent contracts: `run/lifecycle` (`bsim init` / `bsim list` / `bsim index`), `cockpit/projection` (write-route auth fence, `readCases` `runs/_*` exclusion), `platform/deployment` (workspace root contains only `runs/`).
- evidence seam: deterministic unit & CLI/route e2e tests (`tests/lib/`, `tests/cli/`, `tests/lib/cockpit/`) exercising real OOXML ZIPs, real PDF streams with ToUnicode CMaps, scanned/encrypted PDFs, symlink escapes, and Cordis route auth.
- not in scope: Client UI surfaces (`cockpit/ui`), Lead/worker presets and skills (`agent/orchestration`), `vendor/dsh/` modifications.
- triggered policies: `CHARTER.md`, `docs/distribution/contract.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/intake-ingest-and-convert/`
- discovery entry: `bsim ingest --help`, `bsim init --help`, `POST /bizsim/intake/import`
- earliest capture layer: `tests/lib/` unit specs + `tests/cli/` & `tests/lib/cockpit/` seam tests
