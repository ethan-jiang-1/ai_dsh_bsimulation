# Design: adaptive-brief-commercial-terms-and-typed-toolviews

## Context

- Checked rejected: `R-037`, `R-038`, `R-041`, `R-042`, `R-045` (zero client disk writes, sticky DSH `composerSeat` intact, lazy optional service lookup, token-only CSS, registered-workspace scoped `Cases`).

Change B1 added v9 projection metadata and `deriveCaseSituation()`, and Change B2 extracted the reusable six-section `FullLifecycleDossier` / `renderFullDossier` in `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`. Change B3 completes UX v9 by making right-sidebar `Brief` session-mode adaptive (`pulse` vs `dossier`), wiring full read-only six-section previews into `Cases` and blank viewers, removing distracting `GoalBar` / double deliverable cards, separating `评估结论` from `决策简报`, and surfacing native `tool.call.toolview` cards for `bizsim_calc`, `bizsim_state`, and `bizsim_check`.

## Goals / Non-Goals

- Goals:
  - Right-sidebar `Brief` renders a zero-scroll companion pulse (`BriefPulse`, `data-brief-mode="pulse"`) in live non-blank sessions (`!isBlankViewer && !session.blank`), removing dead `onOpenDecision`, while blank historical viewers (`session.blank === true` / readonly) and `Cases` `CaseDetailPane` render the full read-only six-section dossier (`renderFullDossier(..., mode: 'preview', readonly: true)`).
  - Hide `[data-goal-bar]` when `DecisionView` (`.bsim-view`) is active via token-only CSS without affecting `chat` views.
  - Deduplicate `DeliverableTurnCard` alongside `[data-presented-files-row]` in turnTail via CSS while preserving `DeliverableTurnCard` standalone tests.
  - Split `评估结论` (`assessment/DECISION.json`) from `决策简报` (`deliverables/FINAL.md`) across bilingual dictionaries and `docs/glossary.md` + `docs/architecture/cockpit-copy.md` while keeping `tab.guide` (`商业决策简报`) and `brief.title` (`决策简报`) pinned contracts green.
  - Register dedicated native `tool.call.toolview` cards (`BizSimToolCard`) for `bizsim_calc`, `bizsim_state`, and `bizsim_check` via `registerTypedToolViews` without changing `registerExpertToolViews`'s 4-slot export.
- Non-Goals:
  - Editing `vendor/dsh/` (`R-001`) or writing run artifacts from browser components (`R-037`).

## UI/UX Contract

| Aspect | Contract |
|---|---|
| Adaptive `Brief` | Live non-blank session renders compact pulse (`data-brief-mode="pulse"`): 3-axis situation tags, headline conclusion/missing lead (respecting `canShowRecommendation` lock), critical-open count / pending ask cue, and compact `EvidenceFooter`. Blank history viewer (`session.blank === true` / readonly) renders full read-only six-section `FullLifecycleDossier` (`data-brief-mode="dossier"`). Dead `onOpenDecision` callback removed. |
| `Cases` Preview | `registration.tsx` passes six-section `renderFullDossier` (`mode: 'preview'`, `readonly: true`) to `Cases`; `CaseDetailPane` loads `useStudio(key)` alongside `useProjection(key)` so historical previews display Basis/sources/scenarios/panel/WhatIf + conditions/decisions. |
| Host Chrome Dedup | `SURFACE_CSS` adds `:where(:has(> .bsim-view), main:has(.bsim-view)) [data-goal-bar] { display: none; }` and `[data-slot="conversation.chat.turnTail"]:has([data-presented-files-row]) .bsim-turn-card { display: none; }` (retaining `.bsim-turn-card-final` selector). |
| Commercial Terms | `assessment/DECISION.json` failures/drafting refer to `评估结论` / `Assessment verdict` (`term.assessmentVerdict`), separated cleanly from `deliverables/FINAL.md` `决策简报` / `Decision Brief` (`term.decisionBrief`), documented in `docs/glossary.md` and `docs/architecture/cockpit-copy.md`. |
| Typed ToolViews | `BIZSIM_TYPED_TOOL_NAMES` (`bizsim_calc`, `bizsim_state`, `bizsim_check`) render `BizSimToolCard` with running/done/error dot, localized title, concise parameter tags, structured output summary (formula/outputs, phase/status, gate pass/errors), and safe fallback on malformed JSON or tool errors. |

## Decisions

1. **Preserve `briefDocument` & `registerExpertToolViews` signatures alongside B3 enhancements**:
   - Existing unit contracts directly import `briefDocument(...)` and assert `registerExpertToolViews(...)` registers exactly 4 slots. Making `Brief` component adaptive (`BriefPulse` vs `renderFullDossier`) and exporting `registerTypedToolViews` alongside `registerExpertToolViews` satisfies both all legacy unit contracts and 100% of runtime UX v9 behavior.

## Alternatives

- Globally replace `briefDocument` with a tiny card everywhere: rejected because blank history viewers (`session.blank === true` where DSH hides `DecisionView`) would lose full dossier readability (`Brief` adaptive split is superior).
- Mutate `registerExpertToolViews` to return 7 slots: rejected because `cockpit-expert-onboarding.spec.ts` asserts `slotsReg.length === EXPERT_TOOL_NAMES.length`; separate `registerTypedToolViews` keeps both contracts clean.
- Promote to openspec/rejected/: no (reuses existing `R-037`, `R-038`, `R-041`, `R-042`, `R-045` cockpit boundaries)

## Risks / Trade-offs

- Editing `docs/glossary.md` must pass the `terms` verification gate and preserve trailing `## See also` links; verify with `pnpm verify --strict-warnings` immediately.

## Verification

- `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup`
- `npx vitest run tests/contracts/dsh-client-contracts.spec.ts tests/contracts/cockpit-surface-parity.spec.ts tests/contracts/cockpit-surface.spec.ts tests/contracts/cockpit-expert-onboarding.spec.ts tests/contracts/cockpit-client.spec.ts tests/contracts/cockpit-cases-client.spec.ts`
- `pnpm test:client:whole && pnpm test:bilingual && pnpm test:page`
- `pnpm test && pnpm verify --strict-warnings`
