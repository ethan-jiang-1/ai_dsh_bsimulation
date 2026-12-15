# Proposal: decision-desk-six-section-dossier-and-dsh-composer

## Why

Current `DecisionView` splits into two disconnected experiences: when `readiness.state === 'not_ready'`, `briefNotReady()` hides already-completed Basis evidence, sources, scenarios, expert panel verdicts, research plans, and `STUDIO_LABS` calculators (`CashflowLab`/`WhatIfLab`), while when `ready`, `decisionDocument()` drops `ValidationConditions` (including `critical + open` conditions that block `adopt`), `crux.status`, `crux.falsifier`, `gaps.impact`, candidate comparison/PEV-C status, and H0/Basis/H1/H2 `DECISIONS.md` records. Meanwhile, DSH renders the interactive `composerSeat` (`QuestionComposer` + `InputBar`) directly below `DecisionView`, so kicking users back to the `chat` tab or duplicating static `AskOptions` instructions ignores native coexistence.

## 可观察断言

- 入口: Conversation `Decision Desk` (`DecisionView`) on live and readonly sessions (`not_ready`, `ready`, blocked, pack-drift, candidate comparison, and closed cases).
- 看到: A unified six-section full-lifecycle dossier (`Now -> Conclusion -> Evidence -> Against/Gaps -> Your Decision -> Delivery`) that preserves middle-state evidence and calculators under `canShowRecommendation` lock when `not_ready`, surfaces `ValidationConditions`, `crux.status`, `crux.falsifier`, `gaps.impact`, candidate/PEV-C status, 4-tier `userQuestions ⋈ DECISIONS.md ⋈ state.json` receipts, and `reveal()` / `setDraft()` coordination with `composerSeat`.
- 反例: Omit `ValidationConditions` or hide `STUDIO_LABS`/`studio.sources` under `not_ready` -> new `cockpit-surface-parity.spec.ts` and `dsh-whole-client-decision.vitest.ts` assertions fail red.

## What Changes

- Extract `packages/bizsim-pack/src/client/decision/dossier-sections.tsx` (`mode: 'desk' | 'preview'`) rendering all six lifecycle sections and collapsible provenance footer.
- Unify `decision-studio.tsx` and `brief-not-ready.tsx` so middle-state evidence, `studio.sources` (`readiness`), `scenarios`, `panel`, `research`, and `STUDIO_LABS` render safely when `not_ready` while strictly locking recommendation calls behind `canShowRecommendation`.
- Restore `ValidationConditions` (flagging `critical + open` conditions blocking `adopt`), `crux.status`, `crux.falsifier`, `gaps.impact`, `candidates` + PEV-C summary, 4-tier `userQuestions` + `DECISIONS.md` ledger + `bsim rerun` lineage hint, and collapsible non-authoritative `FEEDBACK.md` notes.
- Wire lazy optional `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` in `registration.tsx` (without adding optional services to `export const inject`) and keep `composerSeat` draft/reveal actions in place on `DecisionView` (frozen when `!vm.situation.canAct`).
- Add symmetrical bilingual keys (`dictionaries-zh.ts`, `dictionaries-en.ts`) and token-only responsive CSS (`surface.css`, `decision-studio.module.css`).
- 明确不做：Does not write case files from the client (`R-037`), override `conversation.composer` (`R-038`), change `Brief` adaptive behavior or split commercial terms across `Brief`/`Cases` (deferred to Change B3), or register `bizsim_*` ToolViews (Change B3).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: render a full-lifecycle six-section dossier across ready and middle states and coordinate in-place with native `composerSeat` and lazy `userQuestionPanels.reveal()`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/{dossier-sections.tsx,decision-studio.tsx,brief-not-ready.tsx}`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/{dictionaries-zh.ts,dictionaries-en.ts,surface.css,types.ts}`
- Compatibility: backward-compatible exports for `briefNotReady`, `decisionDocument`, `DecisionView`, and standalone `not_ready` renderers.
- Acceptance: L0 specs + whole-client runtime tests + headless DOM/visual replay (`pnpm test:page`) + `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-15-ux-v9-decision-desk-and-resilient-cockpit`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Change 1 built the read-only v9 projection and 3-axis situation engine (`cockpit/projection` + `cockpit/ui`); Change 2 unifies the main canvas `DecisionView` into the six-section dossier with `composerSeat` synergy (`cockpit/ui`); Change 3 delivers adaptive right-sidebar `Brief`, `Cases` 6-section preview, slot deduplication, commercial terminology split, and `bizsim_*` ToolViews.
- not_split_because: The shared `dossier-sections.tsx` skeleton and the unified `DecisionView` sections + composer reveal/draft hooks must land together to eliminate the ready/`not_ready` split cleanly.
- landing_order: 1. cockpit-resilient-projection-and-situation-engine -> 2. decision-desk-six-section-dossier-and-dsh-composer -> 3. adaptive-brief-commercial-terms-and-typed-toolviews

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`
- seam: ui
- bounded question: How does `DecisionView` present continuous middle-state and ready evidence/judgments/conditions while coordinating natively with DSH `composerSeat`?
- adjacent contracts: `cockpit/projection`, `vendor/dsh` `ui-user-questions` (`userQuestionPanels`)
- evidence seam: `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/cockpit-client.spec.ts`
- not in scope: `Brief` companion slimming, `Cases` preview replacement, `GoalBar`/`DeliverableTurnCard` suppression, `bizsim_*` ToolViews (Change B3)
- triggered policies: openspec/policies/simple-reliable-control.md, openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: packages/bizsim-pack/src/client/decision/
- discovery entry: packages/bizsim-pack/src/client/decision/decision-studio.tsx
- earliest capture layer: in-process vitest (`tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`)
