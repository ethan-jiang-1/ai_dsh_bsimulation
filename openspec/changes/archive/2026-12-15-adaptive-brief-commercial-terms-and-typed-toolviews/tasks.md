# Tasks

## 1. Red tests first (TDD)

- [x] 1.1 Extend `tests/contracts/cockpit-surface-parity.spec.ts` with adaptive `Brief` (`session.blank` vs `!session.blank`), `Cases` full read-only six-section preview, and `评估结论` vs `决策简报` term split assertions
- [x] 1.2 Extend `tests/contracts/cockpit-surface.spec.ts` with `[data-goal-bar]` suppression under `.bsim-view` and `.bsim-turn-card` dedup beside `[data-presented-files-row]` assertions
- [x] 1.3 Extend `tests/contracts/cockpit-expert-onboarding.spec.ts` and `tests/contracts/dsh-whole-client-intake-expert.vitest.ts` for `registerTypedToolViews` / `BizSimToolCard` (`bizsim_calc`, `bizsim_state`, `bizsim_check`) across params, outputs, and fault-injected error/malformed payloads

## 2. Implementation & Docs

- [x] 2.1 Remove dead `onOpenDecision` and implement adaptive `Brief` pulse vs blank/Cases full read-only six-section dossier in `packages/bizsim-pack/src/client/decision/brief.tsx`, `cases/cases.tsx`, and `registration.tsx`
- [x] 2.2 Add `[data-goal-bar]` suppression and `.bsim-turn-card` dedup in `packages/bizsim-pack/src/client/contract/surface.css`
- [x] 2.3 Split `评估结论` (`DECISION.json`) vs `决策简报` (`FINAL.md`) across `dictionaries-zh.ts`, `dictionaries-en.ts`, `docs/glossary.md`, and `docs/architecture/cockpit-copy.md`
- [x] 2.4 Add `BIZSIM_TYPED_TOOL_NAMES`, `BizSimToolCard`, and `registerTypedToolViews` in `packages/bizsim-pack/src/client/expert/tool-views.tsx` and register in `registration.tsx`

## 3. Sighting

- [x] 3.1 Real entry: mounted right-sidebar `Brief`, `Cases` preview, `tool.call.toolview` slots in whole-client runtime + `SURFACE_CSS` headless DOM replay (`pnpm test:page`)
- [x] 3.2 Falsifier: remove `[data-goal-bar]` rule, pass `session.blank === false` with full dossier in `Brief`, or drop `bizsim_calc` card registration -> new specs fail RED

## Delivery Record

- 外部行为: Right-sidebar `Brief` renders a compact zero-scroll pulse (`data-brief-mode="pulse"`) without dead `onOpenDecision` on live sessions (`!session.blank`) and the full read-only six-section dossier (`data-brief-mode="dossier"`) on blank historical viewers (`session.blank === true`) and `Cases` detail previews; `SURFACE_CSS` suppresses `[data-goal-bar]` under `.bsim-view` and `.bsim-turn-card` alongside `[data-presented-files-row]`; bilingual dictionaries, `docs/glossary.md`, and `docs/architecture/cockpit-copy.md` separate `评估结论` (`assessment/DECISION.json`) from `决策简报` (`deliverables/FINAL.md`); `tool.call.toolview` mounts typed `BizSimToolCard` renderers for `bizsim_calc`, `bizsim_state`, and `bizsim_check` with fault-safe JSON parsing and explicit error states; Track B audit also tightened `readRetryBreakerSnapshot` to require matching `stateRunDir` when queried by run so cross-run previews cannot bleed breaker state
- 影响面: `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`, `packages/bizsim-pack/src/client/cases/cases.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `docs/glossary.md`, `docs/architecture/cockpit-copy.md`, `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/cockpit-surface.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser, integration, schema
- 选层理由: `cockpit-surface-parity.spec.ts`, `cockpit-surface.spec.ts`, `cockpit-expert-onboarding.spec.ts`, `situation-engine.spec.ts`, `projection-v9.spec.ts`, and `dsh-whole-client-intake-expert.vitest.ts` test adaptive `Brief` DOM, `SURFACE_CSS` selectors, dictionary term boundaries, breaker isolation, and real `tool.call.toolview` mounting cleanly in-process, supplemented by headless Chromium DOM replay (`pnpm test:page`)
- 台阶: 2 (行为 spec)
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, targeted contract specs (`cockpit-surface-parity`, `cockpit-surface`, `cockpit-expert-onboarding`, `cockpit-client`, `cockpit-cases-client`, `cockpit-documents`, `dsh-client-contracts`, `situation-engine`, `projection-v9`), `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm test:page`, `pnpm test`, `pnpm test:coverage` (host 122 files + client 48 files PASS), `baseline-guard --base b62aa454` (PASS), `pnpm verify --strict-warnings`, independent Track B reviewer subagent (`reviewer-track-b`: PASS)
- 证据坐标: `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/cockpit-surface.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `runtime/e2e/dom/report.json`
- 先红检查: confirmed `cockpit-surface-parity.spec.ts` (missing `data-brief-mode="pulse"`/`"dossier"`, `term.assessmentVerdict`, and updated `[data-goal-bar]`/`.bsim-turn-card` CSS assertions), `cockpit-surface.spec.ts`, `cockpit-expert-onboarding.spec.ts` (missing `BIZSIM_TYPED_TOOL_NAMES`/`BizSimToolCard`/`registerTypedToolViews`), and `dsh-whole-client-intake-expert.vitest.ts` (missing `tool.call.toolview` slots) failed RED before implementation
- 未执行的检查: full live-model real-server browser click-through (covered by headless Chromium DOM replay `pnpm test:page` + real whole-client Cordis testkit)

## Deviation Register

- none: removed dead `onOpenDecision`, routed blank/Cases previews through `renderFullDossier`, kept `.bsim-turn-card-final` dedup selector intact alongside `.bsim-turn-card`, and tightened `readRetryBreakerSnapshot` run-scope matching after independent Track B review; coverage hardening tests added in `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/situation-engine.spec.ts`, and `tests/contracts/cockpit-surface-parity.spec.ts` without raising any coverage baseline
