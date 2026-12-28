# Tasks

## 1. Cockpit read-only projection, terminal de-noising, studio fixes, and zh localization

- [x] 1.1 Add RED tests across `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, and `tests/contracts/cockpit-client-surfaces.spec.ts`
- [x] 1.2 Implement backend/client fixes in `process.ts`, `projection-enrichment.ts`, `studio.ts`, `multi-period-cashflow.ts`, `clean-export.ts`, `surface.css`, `primitives.tsx`, `cases.ts`, `trust-proof.ts`, `dictionaries-{zh,en}.ts`, `dictionaries-{zh,en}-intake.ts`, `iteration-diff-card.tsx`, `charts.tsx`, `dossier-sections.tsx`, `brief.tsx`, and `cashflow-lab.tsx`
- [x] 1.3 Run read-only audit on all 6 `v11` cases, falsifier, `pnpm build:pack`, `pnpm lint`, `pnpm typecheck`, `pnpm openspec:check`, and `pnpm verify:closeout`

## 2. Sighting

- [x] 2.1 Real entry: read-only `buildProjection` + `buildProcessDetail` + `buildStudioDetail` across all 6 `runtime/default-bsim-workspace/runs/` `v11` cases
- [x] 2.2 Falsifier: revert `check:trace` clearing in `process.ts`; `cockpit-process.spec.ts` must exit non-zero; restore it

## Delivery Record

- 外部行为: Historical closed `v11` cases report `closed.stage === 'done'` with `exception === null` and `reviewed.exception === null`; terminal (`closed`/`superseded`) cases report `pack_compat.recoverable: false` with zero `compatible_drift` blockers and distinct `superseded` status/CSS dot/step state; `matchSubagentForLens` filters unavailable subagents; `IterationDiffCard` shows `iteration >= 1` with localized fallback; `CashflowLab` scopes `arDaysDelta` to the active strategy; `unreadableRowHint` attributes artifact errors honestly; `gateFileNames`/`gateArtifactList` omit English prose; `canonicalSeatLabel` + bilingual `seat.*` and `other` bucket parity; `clean-export.ts` drops orphaned bullets.
- 影响面: `_backlog/issues/2026-12-28-cockpit-readonly-ux-and-process-polish.md`, `_backlog/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md`, `packages/bizsim-pack/src/client/contract/cases.ts`, `packages/bizsim-pack/src/client/contract/clean-export.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/primitives.tsx`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/trust-proof.ts`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/iteration-diff-card.tsx`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: projection / UI state / localization / draft simulation scoping
- 选层理由: cockpit projection and client contract suites directly test terminal stage, drift blockers, subagent filtering, diff rendering, AR slider scoping, error attribution, and clean export
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm dup` (0 clones), `pnpm lint`, `pnpm typecheck`, `pnpm verify --strict-warnings` (32/32 PASS, `runtime/reports/verify/2026-12-28T05-07-10-138Z.json`), `test:spec` (199/199, 2003 cases), `test:e2e` (76/77 + `snapshot-scenarios.e2e.ts` rerun 4/4 in 11.15s), `test:evidence` (8/8, 25 cases), `test:checks` (126/126, 1087 cases), `test:client:whole` (7/7), `test:page` PASS (`runtime/e2e/dom/report.json`), read-only audit of all 6 `v11` cases (`closedStage=done`, `driftBlockers=0`, `studioErrors=0`)
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`
- 先红检查: removing `unresolved.delete('check:trace')` in `packages/bizsim-pack/src/cockpit/process.ts` failed `tests/lib/cockpit/cockpit-process.spec.ts:1110` (`'blocked' !== 'done'`, `FALSIFIER_EXIT=1`) and was restored.
- 未执行的检查: none
- 删除项: removed terminal `compatible_drift` blocker noise, raw English `diff.basis.note` override, cross-strategy `arDaysDelta` coupling, and dead subagent links

## Deviation Register

- none: all edits follow the Wave 4 plan (`process.tsx` required no change; `dictionaries-{zh,en}-intake.ts` carried intake seat/error parity keys).
