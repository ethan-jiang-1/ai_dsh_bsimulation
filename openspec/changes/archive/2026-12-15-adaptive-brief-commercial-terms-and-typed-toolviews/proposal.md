# Proposal: adaptive-brief-commercial-terms-and-typed-toolviews

## Why

After Change B2 unified the main `DecisionView` into a full-lifecycle six-section dossier, four remaining UX v9 cockpit gaps stay open: (1) right-sidebar `Brief` repeats full dossier blocks on live sessions (with a dead `onOpenDecision` prop that `CockpitHub` never passes), while blank historical viewers (`session.blank === true`, where DSH hides the `DecisionView` tab and returns `null` from `<Views />`) and `Cases` detail previews lack the full read-only six-section dossier; (2) DSH `GoalBar` (`[data-goal-bar]`) stays visible inside `DecisionView` and `DeliverableTurnCard` overlaps `[data-presented-files-row]`; (3) cockpit copy conflates pre-close `评估结论` (`assessment/DECISION.json`) with the terminal deliverable `决策简报` (`deliverables/FINAL.md`); and (4) `bizsim_calc`, `bizsim_state`, and `bizsim_check` lack native `tool.call.toolview` cards.

## 可观察断言

- 入口: Right-sidebar `Brief` tab (`!session.blank` vs `session.blank === true`), `Cases` `CaseDetailPane`, `DecisionView` dock/slot, chat turn tail, and `tool.call.toolview` slots for `bizsim_calc` / `bizsim_state` / `bizsim_check`.
- 看到: Live right-sidebar `Brief` renders a zero-scroll companion pulse without `onOpenDecision`; blank viewers and `Cases` previews render the full read-only six-section dossier; `SURFACE_CSS` hides `[data-goal-bar]` under `.bsim-view` and suppresses redundant `.bsim-turn-card` beside `[data-presented-files-row]`; dictionaries and docs separate `评估结论` (`DECISION.json`) from `决策简报` (`FINAL.md`); `bizsim_calc`, `bizsim_state`, and `bizsim_check` render dedicated typed ToolViews.
- 反例: Pass `session.blank === false` vs `true` to `Brief` or omit `registerTypedToolViews` -> parity, client surface, onboarding, and whole-client specs fail RED.

## What Changes

- Remove dead `onOpenDecision` from `packages/bizsim-pack/src/client/decision/brief.tsx`, and make `Brief` adaptive: compact pulse (`data-brief-mode="pulse"`) when mounted in live non-blank sessions (`!sessionBlank && !isBlankViewer`), versus full read-only six-section dossier (`renderFullDossier(..., mode: 'preview', readonly: true)`) on `session.blank === true` / readonly viewers and in `Cases` `CaseDetailPane` (`cases.tsx`, `registration.tsx`).
- Add `[data-goal-bar]` suppression under `.bsim-view` and `[data-slot="conversation.chat.turnTail"]:has([data-presented-files-row]) .bsim-turn-card` suppression in `surface.css` while preserving `.bsim-turn-card-final` selector and standalone `DeliverableTurnCard` contracts (`ambient.tsx`).
- Split `评估结论` (`assessment/DECISION.json`) from `决策简报` (`deliverables/FINAL.md`) across `dictionaries-zh.ts`, `dictionaries-en.ts`, `docs/glossary.md`, and `docs/architecture/cockpit-copy.md`.
- Add `BIZSIM_TYPED_TOOL_NAMES` (`bizsim_calc`, `bizsim_state`, `bizsim_check`), `BizSimToolCard`, and `registerTypedToolViews` in `packages/bizsim-pack/src/client/expert/tool-views.tsx`, wired in `registration.tsx`.
- 明确不做：Does not alter host `vendor/dsh`, add client file writes (`R-037`), override `conversation.composer` (`R-038`), or break `registerExpertToolViews`'s 4-slot expert contract.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: adaptive `Brief` pulse vs blank/Cases full read-only dossier, `GoalBar`/turnTail slot deduplication, commercial `评估结论` vs `决策简报` terminology split, and `bizsim_calc`/`bizsim_state`/`bizsim_check` native ToolViews.

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/cases/cases.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/{surface.css,dictionaries-zh.ts,dictionaries-en.ts}`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `docs/{glossary.md,architecture/cockpit-copy.md}`
- Compatibility: `briefDocument` and `registerExpertToolViews` preserve existing public signatures and unit-test contracts.
- Acceptance: L0 specs + whole-client suites + DOM page replay + independent Track B subagent audit + `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-15-ux-v9-decision-desk-and-resilient-cockpit`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Change 1 delivered the v9 read-only projection & 3-axis situation engine; Change 2 delivered the full-lifecycle six-section `DecisionView` and DSH `composerSeat` synergy; Change 3 completes the UX v9 issue with adaptive sidebar `Brief` / `Cases` preview, slot deduplication, commercial term split, and `bizsim_*` typed ToolViews.
- not_split_because: Adaptive `Brief` slimming requires blank-viewer / `Cases` full-dossier fallback in the same commit so historical viewers never lose visibility, and slot dedup + commercial vocabulary + typed ToolViews complete the remaining cockpit polish items cleanly.
- landing_order: 1. cockpit-resilient-projection-and-situation-engine -> 2. decision-desk-six-section-dossier-and-dsh-composer -> 3. adaptive-brief-commercial-terms-and-typed-toolviews

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/decision/brief.tsx`
- seam: ui
- bounded question: How does right-sidebar `Brief` adapt cleanly across live vs blank historical sessions while removing duplicate slot chrome and separating assessment vs final brief terminology?
- adjacent contracts: `cockpit/projection`, `vendor/dsh` `ui-goal` / `ui-deliverables` / `tool.call.toolview`
- evidence seam: `tests/contracts/{cockpit-surface-parity,cockpit-surface,cockpit-expert-onboarding}.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`
- not in scope: Modifying `vendor/dsh/`, changing host CLI gates, or altering `runs/` layout
- triggered policies: openspec/policies/simple-reliable-control.md, openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: packages/bizsim-pack/src/client/
- discovery entry: packages/bizsim-pack/src/client/registration.tsx
- earliest capture layer: in-process vitest (`tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/cockpit-surface.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`)
