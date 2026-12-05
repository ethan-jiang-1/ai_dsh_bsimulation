# Tasks

## 1. Projection and UI fixes

- [x] 1.1 Added four failing contract tests in `tests/contracts/cockpit-documents.spec.mjs` covering `BUG-576`, `BUG-581`, `BUG-582`, and `BUG-585` (`4/4` observed RED).
- [x] 1.2 Implemented fixes in `packages/bizsim-pack/src/cockpit/{process,cases}.mjs`, `packages/bizsim-pack/src/client/{cases,primitives,dictionaries-zh,dictionaries-en,surfaces/{brief,process,cases}}.mjs`, and rebuilt `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Verified `cockpit-documents`, `cockpit-process`, `cockpit-cases`, `cockpit`, `cockpit-cases-client`, `cockpit-client`, and `test:bilingual` (`136/136`).

## 2. Sighting

- [x] 2.1 Real entry: `buildProcessDetail` (`packages/bizsim-pack/src/cockpit/process.mjs`), `readCases` (`packages/bizsim-pack/src/cockpit/cases.mjs`), `briefDocument` (`packages/bizsim-pack/src/client/surfaces/brief.mjs`), `processDocument` (`packages/bizsim-pack/src/client/surfaces/process.mjs`), `CaseCard`/`groupCases` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/cases.mjs`).
- [x] 2.2 Falsifier: Reversing any card's minimal fix patch reproduces the corresponding failure in `tests/contracts/cockpit-documents.spec.mjs` via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: Direct-lane PEV passes label `validated` as direct-only instead of skipped validation; open PEV conditions appear in Brief and Process; `detail=process` errors show a degraded banner naming the artifact; `human_review_needed` cases without a protocol HITL group under `needsYou`.
- 影响面: `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-576-process-validated-skipped-but-verdict-pass.md`, `_backlog/bugs/BUG-581-pev-conditions-never-rendered.md`, `_backlog/bugs/BUG-582-process-detail-errors-swallowed.md`, `_backlog/bugs/BUG-585-human-review-needed-shown-as-in-progress.md`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: projection state classification / React UI rendering omission / bilingual copy drift
- 选层理由: `cockpit-documents.spec.mjs` exercises real `initRun`, `buildProcessDetail`, `readCases`, and client surface functions directly in Node without needing slow browser E2E, while `cockpit-client.spec.mjs` and `test:bilingual` verify the built bundle and dictionary parity.
- 台阶: 3
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-documents.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs` (214/214 pass), `pnpm test:bilingual` (136/136 pass)
- 证据坐标: `tests/contracts/cockpit-documents.spec.mjs:816-945`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="direct-lane PEV pass never renders|major open PEV condition|process detail errors render|human_review_needed without a protocol HITL" tests/contracts/cockpit-documents.spec.mjs` -> 4 failed prior to implementation; 4 passed after implementation.
- 未执行的检查: `pnpm test:coverage` and `pnpm test:mutants` deferred to final settlement after all bug changes land.

## Deviation Register

- none: all changes follow the planned cluster design and preserve existing row schemas and bilingual parity.
