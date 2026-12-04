# Tasks

## 1. Real-producer ingest golden corpus and seeded fuzz

- [ ] 1.1 Generate `bp-zh-en-chrome.pdf` via real headless Chrome `Page.printToPDF` and create spec-rich `bp-rich.docx`, `bp-deck.pptx`, and fixture README under `tests/fixtures/` (total < 150KB); register the fixture directory in `tests/README.md`.
- [ ] 1.2 Add golden-corpus fidelity assertions and deterministic seeded PDF/OOXML fuzz tests to `tests/lib/run/ingest.spec.mjs`.

## 2. Honest threat-model boundary, T-032, and UI/UX pre-merge contract

- [ ] 2.1 Add the shell-regex guardrail vs OS-sandbox boundary section to `openspec/policies/human-decision-boundaries.md` (keeping all `R-023` guards intact).
- [ ] 2.2 Register `T-032` in `openspec/triggers.md` and add the 5-point UI/UX pre-merge verification contract to `docs/engineering/testing.md`.

## 3. Cluster family guard in backlog:move

- [ ] 3.1 Enforce non-`none` lowercase kebab-case `family` for `- 编组: cluster` live bug cards in `tools/backlog/move.mjs::guardBugReady` (keeping `solo` zero-overhead).
- [ ] 3.2 Add 3-state tests in `tests/checks/backlog/backlog-move.test.mjs` and sync `_backlog/AGENTS.md` and `checks/test/suite-census.json`.

## 4. Sighting

- [ ] 4.1 Real entry: run `tests/lib/run/ingest.spec.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `tests/contracts/doc-structure.spec.mjs`, `pnpm test:checks`, `pnpm verify:fast`, and `pnpm openspec:check`.
- [ ] 4.2 Falsifier: prove red on `cluster` + `family: none` and invalid family slugs, prove real Chrome PDF and rich OOXML golden extraction + 80 seeded fuzz cases pass without crash or truncation.

## Delivery Record

- 外部行为: Planned process/testing/policy hardening (real-producer ingest golden corpus + seeded fuzz, honest shell-regex boundary + `T-032` + UI/UX pre-merge verification contract, and `cluster` bug `family` guard); no runtime product delta.
- 影响面: `tests/README.md`, `tests/lib/run/ingest.spec.mjs`, `openspec/policies/human-decision-boundaries.md`, `openspec/triggers.md`, `docs/engineering/testing.md`, `tools/backlog/move.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `_backlog/AGENTS.md`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: Synthetic-only ingest test blindness, unbounded shell-regex security illusion, dormant `defect-family-loop` cluster tracking
- 选层理由: Real headless-Chrome PDF & rich OOXML fixtures + seeded fuzz catch real producer formats in `.spec.mjs` without npm dependencies; `guardBugReady` enforces `cluster` family at `修就绪` with zero solo overhead.
- 台阶: 4
- 实际跑了什么: Opened change; verification commands run on landing (`tests/lib/run/ingest.spec.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`).
- 证据坐标: `tests/lib/run/ingest.spec.mjs`, `tests/checks/backlog/backlog-move.test.mjs`, `openspec/policies/human-decision-boundaries.md`, `openspec/triggers.md`
- 先红检查: Planned negative controls for `cluster` + `family: none` rejection and real-producer ingest golden assertions.
- 未执行的检查: Landing verification not yet run (change just opened).

## Deviation Register

- none
