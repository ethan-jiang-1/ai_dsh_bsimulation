# Tasks

## 1. Implementation

- [x] 1.1 Write failing RED tests in `tests/contracts/cockpit-documents.spec.mjs` for `BUG-292` (symlinked `deliverables`) and `BUG-298` (missing `FINAL.md` on `not_ready`).
- [x] 1.2 Enforce `finalExists === true` in `FinalLink` and `EvidenceFooter` (`primitives.mjs`) and thread `finalExists` across `brief.mjs` and `process.mjs`, then rebuild `client.js` via `pnpm build:client`.
- [x] 1.3 Verify GREEN, run `pnpm backlog:prove-red` for both `BUG-292` and `BUG-298`, update `docs/spec-trace.md`, and close/archive both cards.

## 2. Sighting

- [x] 2.1 Real entry: `CaseDetailPane` / `Brief` / `DecisionView` / `ProcessTab` never render or dispatch `openDocument(..., 'deliverables/FINAL.md')` when `p.final.exists` is false.
- [x] 2.2 Falsifier: revert `primitives.mjs`/`brief.mjs`/`process.mjs`/`client.js` and re-run `cockpit-documents.spec.mjs`; both tests must fail.

## Delivery Record

- 外部行为: `FinalLink` and `EvidenceFooter` omit `deliverables/FINAL.md` and never invoke `openDocument` / `openResource` unless `p.final.exists === true`.
- 影响面: `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-documents.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-documents.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/lib/cockpit/reachability.spec.mjs` (77/77 pass)
- 证据坐标: `tests/contracts/cockpit-documents.spec.mjs`
- 先红检查: both `BUG-292` and `BUG-298` confirmed RED with `AssertionError` before fix
- 未执行的检查: none

## Deviation Register

- none: matches Step 2 plan
