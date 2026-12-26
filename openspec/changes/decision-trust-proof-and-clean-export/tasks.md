# Tasks

## 1. Trust Proof, Visual Honesty, Plain-Language Ledger & Shared Clean One-Pager Export

- [x] 1.1 Add RED tests in `tests/lib/delivery/executive-brief-export.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/cockpit/cockpit.e2e.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, and `tests/contracts/cockpit-documents.spec.ts` (confirmed RED in `wt-06-export` & `wt-06-decision`).
- [x] 1.2 Implement `src/shared/executive-brief-export.ts`, refactor `src/lib/pack.ts` (deduplicated `detectDeterministicCalc` + shared ready-brief render helper), extend `GET /bizsim/final?format=clean&mode=...`, add `src/client/contract/{trust-proof,clean-export}.ts` (registered in `src/client/README.md`), upgrade `charts.tsx`, `dossier-sections.tsx`, and `doc-actions.tsx`; cherry-picked `f6cd0712` + `6198648a`.
- [x] 1.3 Verify `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:page:dsh`, `pnpm verify --strict-warnings`, and independent `research` subagent audit covering Changes 1–2 of Issue `06`.

## 2. Sighting

- [x] 2.1 Real entry: Decision Desk dossier, `GET /bizsim/final?format=clean`, "复制一页纸" button, and `bsim pack`.
- [x] 2.2 Falsifier: `cafe-payback` shows calm `'neutral'` for proofs 3 & 4; cross-unit/single-row sensitivity renders threshold cards (zero fake 100% green bar); clean export strips HTML comments, 64-hex digests, and raw English enums while preserving the 4-item footer.

## Delivery Record

- 外部行为: Decision Desk adds a real gate-backed 4-proof strip + expandable drawer (`neutral` on offline `cafe-payback`), expandable `EvidenceCoverageBar`, numeric provenance badges, bilingual plain-language human decision timeline (`DEC-*`/`call_id` muted), `not_done`/`criticalOpenBlocksAdopt` beside `adopt`, honest `SensitivityTornado` across all 5 `EFFECT_KINDS`, upgraded `PanelSpectrumMatrix` (live session link hidden on specimen), and clean one-pager copy backed by shared `src/shared/executive-brief-export.ts` + `GET /bizsim/final?format=clean` (secondary raw audit draft kept; cold cache/legacy/not_ready degrade gracefully).
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/shared/executive-brief-export.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/client/contract/trust-proof.ts`, `packages/bizsim-pack/src/client/contract/clean-export.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/README.md`, `tests/lib/README.md`, `tests/lib/delivery/executive-brief-export.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/cockpit/cockpit.e2e.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `probes/e2e/dom-replay.ts`
- 验收面: L0, L1, L3
- 证据等级: deterministic test
- 失败类: false specimen warning / misleading 100% green bar / raw machine syntax leak in one-pager copy / duplicate export renderer / cold-cache blank copy
- 选层理由: pure export unit spec + pack/route e2e + client contract suites + `test:client:whole` + `test:page` + live `test:page:dsh` exercise both rendering parity and live DSH browser behavior
- 台阶: 2
- 实际跑了什么: `BSIM_TEST_WORKERS=5 pnpm test:spec` (187/190 PASS, 1931/1934; fixed `strong_oppose`/`strong_support`/`ceo` + `cockpit-client-surfaces.spec.ts` + `cockpit-studio.spec.ts` -> 5/5, 80/80 PASS); `BSIM_TEST_WORKERS=5 pnpm test:e2e` (73/74 PASS, 690/691; rebuilt `lib/client.js` -> `shipped-surface.e2e.ts` PASS inside 5/5 80/80); `pnpm test:client:whole` (PASS, 32s); `pnpm test:page` (PASS, 4s after `dom-replay.ts` honest single-scalar assertion update); `pnpm test:page:dsh` (PASS, 13s); `pnpm verify --strict-warnings` (32/32 PASS); independent `research` audit `subagent:0cf5971f-c383-4bdb-aa67-aa095910ccdb` (`VERDICT: APPROVED`)
- 证据坐标: `runtime/logs/i06c2-spec.log`, `runtime/logs/i06c2-e2e.log`, `runtime/logs/i06c2-whole.log`, `runtime/logs/i06c2-page.log`, `runtime/logs/i06c2-page-dsh.log`, `runtime/logs/i06c2-verify.log`
- 先红检查: confirmed RED in `wt-06-export` (4 files failing: missing `executive-brief-export.ts`, `pack.e2e.ts`, `specimen.spec.ts`, `cockpit.e2e.ts`) and `wt-06-decision` (missing `trust-proof.ts`, `clean-export.ts`)
- 未执行的检查: `pnpm test:checks`, `pnpm test:mutants` (`test:checks` runs in Issue `07` closeout; CI owns mutants), live LLM turns
- 删除项: 移除 `DossierAgainstGapsSection` 中重复放置的 `criticalOpenBlocksAdopt` 提示（收归拍板区贴身展示）并消除 `cockpit/projection.ts` 与 `lib/pack.ts` 之间重复的 `detectDeterministicCalc` 逻辑。

## Deviation Register

- none: scoped directly to Change 2/2 of Issue `06`.
