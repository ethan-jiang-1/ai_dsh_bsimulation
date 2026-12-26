# Tasks

## 1. Shared Readability Projection & Quickstart Receipt

- [x] 1.1 Write RED tests first in `tests/lib/cockpit/projection-v9.spec.ts` and `tests/contracts/dsh-whole-client-intake-expert.vitest.ts` covering: valid `manifest.json` (`raw_only`, `pdf_image_pages`, `bpTruncated: true`) → `projection.materials` + `StudioSourceItem.readability`/`notices`, absent `manifest.json` → `null`, malformed JSON/subfields/internal & external symlinks fail-closed (`readErrors` vs `errors`), and Quickstart warn+`<details>` (zero `raw/` links, `zh`+`en`) vs clean ready+`allClear`.
- [x] 1.2 Extend `packages/bizsim-pack/src/shared/ingest-contract.ts` (`MaterialReadabilityLevel`, `ProjectionMaterialFileReceipt`, `ProjectionMaterialsReadability`, `classifyIngestFileReadability`, `buildMaterialsReadability`, shared `toIngestFileRecord`), `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (shared `readMaterialsManifest`), `packages/bizsim-pack/src/cockpit/projection.ts` (also redacting `is a symlink -> <target>; refusing to write through it` in `portableProjectionText`), and `packages/bizsim-pack/src/cockpit/studio.ts`.
- [x] 1.3 Upgrade `packages/bizsim-pack/src/client/contract/types.ts`, `intake-actions.tsx`, `dictionaries-zh-intake.ts`, `dictionaries-en-intake.ts`, `surface.css`, and `packages/bizsim-pack/src/client/intake/quickstart.tsx` with the 14 bilingual keys and token-only expandable receipt drawer.
- [x] 1.4 Run `pnpm build:pack`, `pnpm verify --strict-warnings`, `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:e2e`, and `pnpm test:checks`.

## 2. Sighting

- [x] 2.1 Real entry: `buildProjection`/`buildStudioDetail` read a case with `input/materials/manifest.json` and `QuickstartDock` renders both clean and blind-spot folder-import responses in `zh` and `en`.
- [x] 2.2 Falsifier: skipping `rejectSymlinks: true`, dropping `bp_assembled_truncated` from `buildMaterialsReadability`, leaking external symlink targets in `portableProjectionText`, or keeping `bsim-intake-cue--ready` on partial imports turns the targeted tests red.

## Delivery Record

- 外部行为: Exposed bounded read-only `RunProjection.materials` (omitting `rawRel`) and `StudioSourceItem.readability`/`notices` from `input/materials/manifest.json` (fail-closed on malformed JSON, invalid subfields, and symlinks, with external symlink target redaction fixed in `portableProjectionText`), and upgraded `QuickstartDock` folder-import cues with 14 bilingual keys to separate calm all-clear ready receipts from warning receipts with expandable file/notice `<details>` and zero `input/materials/raw/` links.
- 影响面: `_backlog/issues/2026-12-26-01-ingest-coverage-and-readability-receipt.md`, `packages/bizsim-pack/src/shared/ingest-contract.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: schema / projection / ui-state / symlink-escape
- 选层理由: `projection-v9.spec.ts` exercises real `buildProjection`/`buildStudioDetail` disk reads and `dsh-whole-client-intake-expert.vitest.ts` mounts real `QuickstartDock` DOM without browser startup overhead.
- 台阶: 2
- 实际跑了什么: `npx vitest run tests/lib/cockpit/projection-v9.spec.ts tests/contracts/dsh-whole-client-intake-expert.vitest.ts` (10/10 PASS); `pnpm build:pack` (PASS); `pnpm test:spec` (187/187 files, 1891 cases PASS); `pnpm test:client:whole` (6/6 files, 50/50 tests PASS); `pnpm test:e2e` (69/69 files, 664 cases PASS); `pnpm test:checks` (119/119 files, 1021 cases PASS); `pnpm verify --strict-warnings` (PASS — see 证据坐标).
- 证据坐标: `runtime/reports/verify/2026-12-26T07-57-56-713Z.json` (31/32 prior to filling Delivery Record), `runtime/logs/test-spec-u2.log`, `runtime/logs/test-client-u2.log`, `runtime/logs/test-e2e-u2.log`, `runtime/logs/test-checks-u2.log`.
- 先红检查: `npx vitest run tests/lib/cockpit/projection-v9.spec.ts tests/contracts/dsh-whole-client-intake-expert.vitest.ts` failed `2 failed | 8 passed` (`cleanProj.materials` was `undefined` instead of `null`; `QuickstartDock` lacked `intake.importAllClear`), and post-implementation run caught `extTarget` leak in `portableProjectionText` before fixing `projection.ts`.
- 未执行的检查: `pnpm test:page:dsh` (live Chrome sighting deferred to Issue `06` / Checkpoint 3 GUI pass); no live model trajectory needed (deterministic software plane only).
- 删除项: eliminated duplicated local `summary` shape in `intake-actions.tsx` by reusing `IngestSummary` / `IngestFileRecord` from `shared/ingest-contract.ts`; extracted shared `toIngestFileRecord` and `readMaterialsManifest` to remove two `jscpd` clones.

## Deviation Register

- fix: widened `portableProjectionText` symlink redaction in `packages/bizsim-pack/src/cockpit/projection.ts` to cover `is a symlink -> <target>; refusing to write through it` (emitted by `rejectSymlinks: true`) after the new external-symlink test exposed the leak.
