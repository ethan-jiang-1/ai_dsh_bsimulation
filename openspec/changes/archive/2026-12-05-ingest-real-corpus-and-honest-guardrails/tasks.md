# Tasks

## 1. Real-producer ingest golden corpus and seeded fuzz

- [x] 1.1 Generated `tests/fixtures/ingest/bp-zh-en-chrome.pdf` (~45 KiB) via real headless Chrome (`--headless=new --print-to-pdf`, Skia PDF producer, FlateDecode + real CJK `/ToUnicode` CMaps) and created spec-rich `tests/fixtures/ingest/bp-rich.docx` (~2 KiB), `tests/fixtures/ingest/bp-deck.pptx` (~3 KiB), and `tests/fixtures/ingest/README.md` (50,121 bytes total, well under 150 KiB); registered `fixtures/ingest/` in `tests/README.md`.
- [x] 1.2 Added golden-corpus fidelity assertions (`extractPdfText`, `extractDocxMarkdown`, `extractPptxMarkdown`, `ingestToInbox`) and 80 deterministic PRNG-seeded PDF/OOXML fuzz tests to `tests/lib/run/ingest.spec.mjs` (30/30 pass).

## 2. Honest threat-model boundary, T-032, and UI/UX pre-merge contract

- [x] 2.1 Added `## Shell regex guardrails vs OS boundaries` to `openspec/policies/human-decision-boundaries.md` separating deterministic direct-tool interception from compliance shell regex guardrails while keeping all `R-023` guards intact.
- [x] 2.2 Registered `T-032` in `openspec/triggers.md` and added `## UI/UX pre-merge verification contract` (5 real-seam checks) to `docs/engineering/testing.md`.

## 3. Cluster family guard in backlog:move

- [x] 3.1 Enforced non-`none` lowercase kebab-case frontmatter `family` on live bug cards declaring `- 编组: cluster` in `tools/backlog/move.mjs::guardBugReady` (keeping `solo` zero-overhead).
- [x] 3.2 Added 4-case 3-state tests (`cluster` + `family: none` rejected, `cluster` + invalid slug rejected, `cluster` + valid slug accepted, `solo` + `family: none` accepted) in `tests/checks/backlog/backlog-move.test.mjs`, and synced `_backlog/AGENTS.md` and `checks/test/suite-census.json`.

## 4. Sighting

- [x] 4.1 Real entry: ran `tests/lib/run/ingest.spec.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/doc-contract.spec.mjs` (87/87 pass), `pnpm test:checks`, `pnpm verify:fast` (21 gates, 0 warnings), and `pnpm openspec:check` (PASS).
- [x] 4.2 Falsifier: proved red on `cluster` + `family: none` and invalid `Bad_Family` slug in `backlog-move.test.mjs`, proved `<w:del>`/`<!-- comment -->`/`<mc:Fallback>`/hidden `show="0"` slide exclusion and real Chrome Skia PDF + 80 seeded fuzz cases pass in `ingest.spec.mjs`.

## Delivery Record

- 外部行为: Committed compact (~49 KiB) real-producer ingest golden corpus (headless Chrome `printToPDF` PDF + spec-rich DOCX/PPTX) with 80 deterministic seeded fuzz cases in `tests/lib/run/ingest.spec.mjs`, documented the honest shell-regex vs OS threat-model boundary in `openspec/policies/human-decision-boundaries.md` with `T-032` in `openspec/triggers.md` and the 5-point UI/UX pre-merge verification contract in `docs/engineering/testing.md`, and enforced non-`none` kebab-case frontmatter `family` on live `cluster` bug cards in `tools/backlog/move.mjs` while keeping `solo` bugs zero-overhead.
- 影响面: `tests/fixtures/ingest/bp-zh-en-chrome.pdf`, `tests/fixtures/ingest/bp-rich.docx`, `tests/fixtures/ingest/bp-deck.pptx`, `tests/fixtures/ingest/README.md`, `tests/README.md`, `tests/lib/run/ingest.spec.mjs`, `checks/gates/hygiene.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `docs/engineering/repo-hygiene.md`, `openspec/policies/human-decision-boundaries.md`, `openspec/triggers.md`, `docs/engineering/testing.md`, `tools/backlog/move.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `_backlog/AGENTS.md`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: Synthetic-only ingest test blindness, unbounded shell-regex security illusion, dormant `defect-family-loop` cluster tracking
- 选层理由: Real headless-Chrome PDF & rich OOXML fixtures + seeded fuzz catch real producer formats in `.spec.mjs` without npm dependencies; `guardBugReady` enforces `cluster` family at `修就绪` with zero solo overhead.
- 台阶: 4
- 实际跑了什么: `pnpm test:census`, `node --import ./checks/test/preload.mjs --test tests/lib/run/ingest.spec.mjs tests/checks/backlog/backlog-move.test.mjs tests/contracts/doc-structure.spec.mjs tests/contracts/doc-contract.spec.mjs` (87/87 pass), `pnpm test:checks`, `pnpm verify:fast` (21 gates, 0 warnings), `pnpm openspec:check` (PASS).
- 证据坐标: `tests/fixtures/ingest/README.md`, `tests/lib/run/ingest.spec.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `openspec/policies/human-decision-boundaries.md`, `openspec/triggers.md`, `docs/engineering/testing.md`
- 先红检查: Verified red on `cluster` + `family: none` and `Bad_Family` slug in `backlog-move.test.mjs`; verified real Chrome Skia PDF & rich OOXML golden extraction (and non-leakage of `<w:del>`, XML comments, `<mc:Fallback>`, hidden `show="0"` slides) plus 80 seeded fuzz cases in `ingest.spec.mjs`.
- 未执行的检查: Full `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:client:whole`, and `pnpm test:page` run in final settlement immediately after Issue 3 archives.

## Deviation Register

- Scoped a size-capped (`<= 150 KiB` total) allowlist `INGEST_FIXTURE_ALLOWED` in `checks/gates/hygiene.mjs` (backed by tests in `tests/checks/gates/repo-gates.test.mjs` and documented in `docs/engineering/repo-hygiene.md`) specifically for flat synthetic golden `.pdf`/`.docx`/`.pptx` files under `tests/fixtures/ingest/` so real-producer binary fixtures remain directly readable without relaxing global binary hygiene.
