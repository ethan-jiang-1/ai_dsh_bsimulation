# Tasks

## 1. Red tests first (contract + whole-client assembly)

- [x] 1.1 Update `tests/contracts/cockpit-client.spec.ts` and `tests/contracts/dsh-whole-client-assembly.vitest.ts` to assert the 5-gate pipeline anatomy (`data-guide-pipeline="true"`, `data-guide-gate="1..5"`, 1-click `data-guide-specimen`, Gate 1 basis/freeze, Gate 2 root-safe `WhatIfCausalLab`, Gate 3 in-memory red-team stress recomputation, Gate 4 split verdicts/gaps, Gate 5 clickable provenance chain, direct Gate 2 landing on `guide.preview()`, and zero-`<input>` static fallback on 404/error); confirmed RED (`AssertionError: 5-gate pipeline rail must render`) before editing implementation.

## 2. Data-driven 5-gate `GuidePage` implementation

- [x] 2.1 Add bilingual copy keys in `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts` and `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts` (retiring obsolete static-diagram / 4-step / 3-tip / 4-method keys cleanly, preserving 100% `zh`/`en` parity and zero jargon).
- [x] 2.2 Implement `packages/bizsim-pack/src/client/intake/guide-gates.tsx` (pure data-driven Gate 1–5 panels + static fallback consuming `ProjectionData`, `StudioData`, `renderFactorySlot`, `renderSpecimenDossier`, and isomorphic `compileCausalModel`/`evaluateCausalCompiled` without crossing client domain boundaries).
- [x] 2.3 Refactor `packages/bizsim-pack/src/client/intake/guide.tsx` and `packages/bizsim-pack/src/client/contract/specimen-store.ts` (`DEFAULT_SPECIMEN_ID = 'bp-hardtech-mfg'`) to mount the 3-specimen case ribbon, 5-gate rail (`ArrowLeft`/`ArrowRight`/`Escape`), stage dispatch, and honest boundary footer.
- [x] 2.4 Update `packages/bizsim-pack/src/client/contract/surface.css` with pure `--dsw-*` + `color-mix()` styles (zero `#hex`) for the 5-gate rail, left iron-rule column, right live artifact panels, and 390px/1280px responsive stacking, deleting dead styles from the retired static SVG / 4-method wall.
- [x] 2.5 Update `probes/e2e/ui-sweep.ts` to match bilingual guide triggers and Gate 2 interactive `WhatIfCausalLab`, rebuild pack (`pnpm build:pack`), and verify all tests and `pnpm verify:closeout` pass.

## 3. Sighting & Falsifier

- [x] 3.1 Real entry: ran isolated dev GUI (`tools/dev/gui.sh --json --no-reuse`) + `pnpm probe:ui-sweep -- --live --out runtime/tmp/ui-sweep-5gate` (12/12 shots, 0 overflow, 0 contrast failures, 0 console/HTTP/host errors) and visually inspected light/dark + 1280x800/390x844 screenshots of Gate 1 & Gate 2 (`WhatIfCausalLab` mounted cleanly via root `SlotFactory`).
- [x] 3.2 Falsifier: verified pre-implementation RED on `[data-guide-pipeline="true"]` (`cockpit-client.spec.ts:1693`) and verified offline 500 fallback renders zero `<input>` sliders (`dsh-whole-client-assembly.vitest.ts`).

## Delivery Record

- 外部行为: `GuidePage` replaced its static SVG + multi-card stack with a data-driven 5-gate hardcore simulation pipeline anatomy (`data-guide-pipeline="true"`, Gates 1–5) consuming `/bizsim/projection?specimen=<id>` and `detail=studio`, mounting real root-safe `WhatIfCausalLab` on Gate 2, live in-memory red-team stress attack on Gate 3, unaveraged split panel verdicts on Gate 4, clickable provenance chains + read-only call on Gate 5, direct Gate 2 landing from Quickstart Card 3 (`guide.preview()`), and zero-`<input>` static fallback on error/offline.
- 影响面: `packages/bizsim-pack/src/client/intake/guide.tsx`, `packages/bizsim-pack/src/client/intake/guide-gates.tsx`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/specimen-store.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `probes/e2e/ui-sweep.ts`.
- 验收面: L1
- 证据等级: deterministic test + live browser visual sighting
- 失败类: browser UI regression / bilingual key drift / client domain layering / CSS token violation / offline fallback regression
- 选层理由: `cockpit-client.spec.ts` + `dsh-whole-client-assembly.vitest.ts` exercise real Cordis `SlotRegistry` and root `SlotFactory` deterministically in milliseconds; `probe:ui-sweep -- --live` verifies actual Chrome rendering in light/dark themes and narrow 390px viewports.
- 台阶: 3
- 实际跑了什么: `pnpm build:pack`, `npx vitest run tests/contracts/cockpit-client.spec.ts` (43/43 PASS), `pnpm test:client:whole` (7 files / 59/59 PASS), `pnpm typecheck` (PASS), `pnpm lint` (PASS), `pnpm dup` (0 clones), `pnpm verify:fast` (30/30 PASS), `pnpm probe:ui-sweep -- --live --out runtime/tmp/ui-sweep-5gate-final` (12/12 shots, 0 overflow/contrast/console/HTTP/host errors), `pnpm verify:closeout`
- 证据坐标: `tests/contracts/cockpit-client.spec.ts` (`GuidePage renders 5-gate hardcore pipeline rail...` + `GuidePage renders missing basis sentinel as em-dash...`), `tests/contracts/dsh-whole-client-assembly.vitest.ts` (`IA-1` cold-start & Card 3 tests), `runtime/tmp/ui-sweep-5gate-final/report.json`
- 先红检查: `npx vitest run tests/contracts/cockpit-client.spec.ts -t "GuidePage"` failed RED (`AssertionError: 5-gate pipeline rail must render`) before editing implementation, then turned GREEN (43/43).
- 未执行的检查: none (all required build, contract, whole-client, closeout verify, and live UI sweep suites ran)
- 删除项: Deleted retired `CausalFlowDiagram` static SVG, 4-step `staticWalkthrough` tabs, `tipIds` (3 tips), `methodIds` (4 constraints), `boundaryIds` (3 boundary cards), dead `.bsim-guide-anatomy`/`.bsim-guide-diagram`/`.bsim-guide-methods`/`.bsim-guide-tips`/`.bsim-guide-engine-spotlight` CSS rules, duplicate `@media` container-query rules, and 73 obsolete `guide.*` dictionary keys per language.

## Deviation Register

- none: implementation follows single-change OpenSpec plan cleanly
