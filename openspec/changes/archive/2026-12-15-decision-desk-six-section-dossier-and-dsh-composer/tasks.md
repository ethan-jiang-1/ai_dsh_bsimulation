# Tasks

## 1. Red tests first (TDD)

- [x] 1.1 Add six-section dossier, `not_ready` middle-state continuity, restored `ValidationConditions`/`crux.status`/`crux.falsifier`/`gaps.impact`/candidates/`decisions`/`feedback_notes` assertions to `tests/contracts/cockpit-surface-parity.spec.ts`
- [x] 1.2 Add whole-client `DecisionView` DOM tests in `tests/contracts/dsh-whole-client-decision.vitest.ts` for lazy `userQuestionPanels.reveal(sessionId, callId)`, in-place `stayInDesk` draft ack, and `sync_stale`/disconnected action freeze

## 2. Implementation & Docs

- [x] 2.1 Add bilingual UI keys in `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts` and `dictionaries-en.ts`, and token-only styles in `packages/bizsim-pack/src/client/contract/surface.css` / `decision-studio.module.css`
- [x] 2.2 Implement shared `packages/bizsim-pack/src/client/decision/dossier-sections.tsx` (`mode: 'desk' | 'preview'`) and register it in `packages/bizsim-pack/src/client/README.md`
- [x] 2.3 Unify `packages/bizsim-pack/src/client/decision/decision-studio.tsx` and `brief-not-ready.tsx` onto `dossier-sections.tsx` while preserving `canShowRecommendation` lock and existing compatibility invariants
- [x] 2.4 Wire optional lazy `ctx.get('userQuestionPanels')?.reveal(...)` via `packages/bizsim-pack/src/client/registration.tsx` and consume `useConnectionConnected` / `useSessionUserQuestions` in `DecisionView`

## 3. Sighting

- [x] 3.1 Real entry: mounted `DecisionView` inside whole-client harness (`dsh-whole-client-decision.vitest.ts`) + headless DOM replay (`pnpm test:page`)
- [x] 3.2 Falsifier: omit `ValidationConditions` or break `userQuestionPanels.reveal()` wiring -> new parity and whole-client tests go red

## Delivery Record

- 外部行为: Unified `DecisionView` into one full-lifecycle six-section dossier (`now`, `conclusion`, `evidence`, `against`, `decision`, `delivery` + collapsible provenance/technical footer), preserving middle-state evidence/sources/scenarios/panel/research/`STUDIO_LABS` under `canShowRecommendation` lock on `not_ready`, restoring `ValidationConditions` (with `critical + open` adopt-block alert), `crux.status`, `crux.falsifier`, `gaps.impact`, candidates/PEV-C, and 4-tier `userQuestions ⋈ DECISIONS.md ⋈ state.json` receipts + `bsim rerun` lineage + collapsible non-authoritative `FEEDBACK.md` notes, and coordinating with bottom DSH `composerSeat` via lazy `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` and action-frozen controls
- 影响面: `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.module.css`, `packages/bizsim-pack/src/client/contract/dsh-primitives.tsx`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/README.md`, `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser, integration
- 选层理由: `cockpit-surface-parity.spec.ts` verifies deterministic markup & restored fields across ready and `not_ready` fixtures while `dsh-whole-client-decision.vitest.ts` proves real Cordis/DSH slot & `userQuestionPanels.reveal` integration and `pnpm test:page` checks responsive `390x820`/`1280x900` layout
- 台阶: 2 (行为 spec)
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, targeted client specs (7/7), `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test`, `pnpm verify --strict-warnings`
- 证据坐标: `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `runtime/e2e/dom/report.json`
- 先红检查: confirmed `cockpit-surface-parity.spec.ts` (missing `data-dossier-section="now"`) and `dsh-whole-client-decision.vitest.ts` (missing `data-reveal-question`) failed RED before implementing `dossier-sections.tsx`
- 未执行的检查: full live-model real-server browser click-through (covered by headless Chromium DOM replay `pnpm test:page` + real whole-client Cordis testkit)

## Deviation Register

- none: forwarded `data-reveal-question` through `DshButton` in `dsh-primitives.tsx` and kept styling in `decision-studio.module.css` rather than expanding global `surface.css`
