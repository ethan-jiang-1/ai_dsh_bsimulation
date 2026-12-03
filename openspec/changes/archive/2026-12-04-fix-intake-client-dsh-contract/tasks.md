# Tasks

## 1. Fix & regression proof

- [x] 1.1 Add 5 red-first regression tests in `tests/contracts/cockpit-intake-concierge.spec.mjs` (`BUG-425..429`) and confirm all 5 fail RED on unpatched code
- [x] 1.2 Implement DSH `TokenSpan` insertion, `resolveDraftAttachments` Excel detection, dismiss-safe import cues, `IconFolderOpenOutlineRegular` + nowrap + cue-only borderless styling, and shared Lead preset gate + workspace-switch error handling (`intake-actions.mjs`, `quickstart.mjs`, `registration.mjs`, `shell.mjs`)
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js` (`pnpm build:client`) and sync `checks/test/suite-census.json` (`pnpm test:census`)

## 2. Sighting & verification

- [x] 2.1 Verify `node --test tests/contracts/cockpit-intake-concierge.spec.mjs` (11/11 PASS) and `pnpm test:client:whole` (1/1 PASS)
- [x] 2.2 Record `## 红绿证据` and verify `pnpm backlog:prove-red` RED then GREEN for `BUG-425`, `BUG-426`, `BUG-427`, `BUG-428`, and `BUG-429`
- [x] 2.3 Live isolated-GUI screenshot check (1280px dark/light + 390px narrow + native `.xlsx` attachment cue)
- [x] 2.4 Independent read-only review and archive

## Delivery Record

- 外部行为: Executive Concierge blank-session intake now inserts folder references cleanly via DSH `captureInsertion()`/`insertText(text, span)`, warns on native `.xlsx` attachments, preserves folder-import cues after dismiss, shows real `IconFolderOpenOutlineRegular` without 390px wrapping or cue-only double borders, gates `ImportFolderEntry` on non-Lead default profiles, and catches workspace-switch rejections.
- 影响面: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `checks/test/suite-census.json`, `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`
- 验收面: L0, L2
- 失败类: contract mismatch (DSH client slot/input API & UI layout boundary)
- 选层理由: deterministic contract tests on `.spec.mjs` + whole-client vitest + live browser capture cover real DSH client composition without model keys
- 台阶: unit/contract (.spec.mjs) + composed 66-plugin client (vitest) + live isolated DSH GUI
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/contracts/cockpit-intake-concierge.spec.mjs` (11/11 PASS), `pnpm test:client:whole` (1/1 PASS), `pnpm backlog:prove-red` (5/5 RED->GREEN), live isolated-GUI Chrome visual check (1280px dark/light, 390px nowrap, live native `.xlsx` amber cue + 0px outer border), independent read-only review (`subagent:d05d00ea-e056-435d-a926-f950d1160061` APPROVE)
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.mjs#L455-L741`
- 先红检查: All 5 regression tests confirmed RED before code edits and under `prove-red`
- 未执行的检查: none

## Deviation Register

- sibling-wave overlap: `ingest-*.mjs` (`fix-intake-ingest-format-fidelity`) and `case-export.mjs` (`fix-export-preserve-materials-manifest`) landed in the same exploratory bug-fix wave before archive so all 3 changes could be reviewed together; Change 1 only owns the client intake files above.
