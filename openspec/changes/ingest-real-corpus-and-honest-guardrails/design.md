# Design

## Context

- Checked rejected: `R-023`, `R-031`, `R-050`, `R-058`
- Touched plane: deterministic software & governance plane (committed real-producer test corpus, seeded fuzz tests, backlog move guard, and policy/trigger/testing documentation; zero shipped product runtime changes).
- Issue card: `_backlog/issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md`.

## Goals / Non-Goals

- **Goals**:
  1. Commit a compact (<150KB total) real-producer ingest corpus (`bp-zh-en-chrome.pdf` produced via real headless Chrome `Page.printToPDF`, plus spec-rich `bp-rich.docx` and `bp-deck.pptx`) and verify extraction fidelity + deterministic seeded fuzz resilience in `tests/lib/run/ingest.spec.mjs`.
  2. Document the honest threat-model boundary between deterministic direct-tool interception and best-effort shell regex guardrails in `openspec/policies/human-decision-boundaries.md`, register `T-032` in `openspec/triggers.md`, and codify the 5-point UI/UX pre-merge verification contract in `docs/engineering/testing.md`.
  3. Require a non-`none` lowercase kebab-case `family` frontmatter slug in `tools/backlog/move.mjs::guardBugReady` when a live bug card's `## 修复编组` declares `- 编组: cluster`, keeping `solo` cards zero-overhead.
- **Non-Goals**:
  - Do not add runtime npm dependencies (`R-031`).
  - Do not weaken any existing `answersWriteDecision`/`shellEgressDecision` guard (`R-023`).
  - Do not edit archived bug cards (`R-050`) or expand `CHARTER.md` beyond its line budget (`R-058`).

## Decisions

1. **Real-producer golden ingest corpus (<150KB) + seeded fuzz (`tests/lib/run/ingest.spec.mjs`)**:
   - Generate `bp-zh-en-chrome.pdf` using real local headless Chrome CDP `Page.printToPDF` from a clean bilingual (ZH + EN) multi-page BP HTML document containing CJK headings/body, `$2.4M`, `2026`, and a financial table, producing genuine Chrome Skia PDF objects, compressed streams, and `/ToUnicode` CMaps under ~60KB.
   - Build spec-rich `bp-rich.docx` (real ZIP container with nested `<w:tbl>`, self-closing `<w:t xml:space="preserve"/>`, `<mc:AlternateContent><mc:Choice>...<mc:Fallback>`, `<w:del>`, XML comments, and `word/footnotes.xml`) and `bp-deck.pptx` (hidden slide `show="0"`, visible slides with `<a:br/>`, and `ppt/notesSlides/notesSlide1.xml`), keeping total fixture size well under 150KB.
   - Register the fixture directory in `tests/README.md` (enforced by `tests/contracts/doc-structure.spec.mjs`) with a concise README documenting provenance and size.
   - Add deterministic PRNG-seeded fuzz tests (LCG seed `0x5eed2026`, 40 PDF content-stream variants + 40 OOXML XML variants) in `tests/lib/run/ingest.spec.mjs` verifying zero uncaught crashes and preserved payload markers.
2. **Honest threat-model boundary, `T-032`, and UI/UX pre-merge contract**:
   - Add `## Shell regex guardrails vs OS boundaries` to `openspec/policies/human-decision-boundaries.md` clarifying that direct-tool interception (`write`/`edit` on `human/ANSWERS.json`) is a deterministic boundary while `bash`/`pwsh` string regexes (`src/hitl/answers.mjs`, `src/hitl/egress.mjs`, `src/host/trace-log.mjs`) are compliance guardrails against accidental agent drift — not an adversarial OS sandbox — and that closing adversarial shell bypasses requires host/OS isolation rather than unbounded regex escalation.
   - Register `T-032` in `openspec/triggers.md` to migrate `human/ANSWERS.json` into host-managed agent-unwritable HITL storage (or read-only mount) and retire shell regexes once upstream DSH ships that capability.
   - Add a concise 5-point `## UI/UX pre-merge verification contract` section in `docs/engineering/testing.md` (real `vendor/dsh` boundary check, 66-plugin `test:client:whole`, 390px `test:page`, bilingual copy parity, real-disk write verification).
3. **`cluster` family guard in `tools/backlog/move.mjs::guardBugReady`**:
   - Parse `## 修复编组` for `- 编组: <mode>` (trimmed, case-insensitive).
   - Only when mode is `cluster`, require frontmatter `family` to be a valid lowercase kebab-case slug (`/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/`) and not `'none'`.
   - `solo` (or absent `## 修复编组`) stays allowed with `family: none` or omitted `family` so solo bugs incur zero ceremony.
   - Add 3-state tests (`cluster` + `family: none` rejected, `cluster` + `family: dsh-client-contract` accepted, `solo` + `family: none` accepted, plus invalid uppercase/space slug rejected) in `tests/checks/backlog/backlog-move.test.mjs`, and document the one-line rule in `_backlog/AGENTS.md`.

## Alternatives

- **Adopting npm `pdf-parse` / `mammoth` runtime dependencies**: rejected (`R-031` zero-dependency portable pack contract); real-producer golden fixtures + seeded fuzz catch real PDF/OOXML regressions without expanding supply-chain surface.
- **Requiring `family` on every `solo` bug card**: rejected — would encourage bogus catch-all family names and tax one-off fixes; scoping enforcement strictly to `编组: cluster` aligns effort with real families.
- Promote to openspec/rejected/: no (existing R-023, R-031, R-050, and R-058 already govern these boundaries; the retirement path is tracked as active trigger T-032)

## Risks / Trade-offs

- **Risk**: Headless Chrome `Page.printToPDF` with system CJK fonts could embed a large font subset exceeding 150KB.
  - **Mitigation**: Keep the HTML concise with 1-2 pages and a compact set of CJK characters so Chrome's font subset stays well under 80KB (verified via `du -k` < 150KB total across all fixtures).
- **Risk**: `bp-zh-en-chrome.pdf` generated by real Chrome could expose a genuine parser bug in `ingest-pdf.mjs`.
  - **Mitigation**: Test `bp-zh-en-chrome.pdf` immediately through `extractPdfText` / `ingestFile`; inspect actual extracted output honestly before asserting.

## Migration Plan

none
