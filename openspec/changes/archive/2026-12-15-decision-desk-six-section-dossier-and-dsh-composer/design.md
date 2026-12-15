# Design: decision-desk-six-section-dossier-and-dsh-composer

## Context

- Checked rejected: `R-037`, `R-038`, `R-041`, `R-042` (zero client disk writes, sticky DSH `composerSeat` coexistence, lazy optional service lookup, token-only CSS)

Change B1 delivered the v9 read-only `ProjectionData` extensions (`pack_compat`, `blockers`, `candidates`, `research`, `publish`, `lineage`, `decisions`, `feedback_notes`, `breaker`, `studio.sources[].readiness`) and the pure `deriveCaseSituation()` engine alongside `useConnectionConnected()` and `useSessionUserQuestions(sessionId)`. Change B2 consumes those primitives in the main `DecisionView` surface and establishes one reusable six-section dossier skeleton (`dossier-sections.tsx`) that B3 will also reuse in `preview` mode for blank history viewers and `Cases`.

## Goals / Non-Goals

- Goals:
  - One shared component module `packages/bizsim-pack/src/client/decision/dossier-sections.tsx` with `mode: 'desk' | 'preview'`.
  - Unify `not_ready` and `ready` views under six chronological-decision sections (`Now -> Conclusion -> Evidence -> Countercase/Cruxes/Conditions -> Your Decision -> Delivery & Provenance`) without ever dropping `canShowRecommendation`.
  - Restore dropped fields (`ValidationConditions` + `critical open` adopt block alert, `crux.status`, `crux.falsifier`, `gaps.impact`, candidate comparison + PEV-C verdict, 4-tier `userQuestions` receipt + `DECISIONS.md` ledger + `bsim rerun` lineage).
  - Coordinate with sticky bottom `composerSeat` via lazy `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` and honest `setDraft(...)` actions without forcing tab switches away from `DecisionView` (`stayInDesk`).
- Non-Goals:
  - Changing `Brief` behavior for live vs blank sessions (Change B3).
  - Splitting `assessment` vs `FINAL` terminology globally (Change B3).
  - Registering `bizsim_calc` / `bizsim_state` / `bizsim_check` ToolViews (Change B3).

## UI/UX Contract

| Aspect | Contract |
|---|---|
| Layout / Hierarchy | Topbar (question + relative timestamp + `FinalLink`) + 6 ordered sections (`data-dossier-section="now" | "conclusion" | "evidence" | "against" | "decision" | "delivery"`) + collapsible provenance & technical details footer. Zero horizontal overflow at `390x820` and `1280x800`. |
| Middle-state Continuity | When `readiness.state === 'not_ready'`, `DossierConclusionSection` locks recommendation card (`canShowRecommendation === false`), while `STUDIO_LABS`, `DossierEvidenceSection` (Basis, `studio.sources` with `readiness` tags, scenarios, panel spectrum, research plan), `DossierAgainstGapsSection` (`ValidationConditions`, crux, gaps, candidates), and `DossierDecisionSection` (`DECISIONS.md` ledger) remain visible whenever populated. |
| Critical Conditions & Refutations | `DossierAgainstGapsSection` renders `ValidationConditions` (`vm.conditions`), highlights `critical` + `open` conditions as blocking H2 `adopt`, renders `crux.status` and `crux.falsifier` alongside `BasisRefChip`, and renders `gaps.impact`. |
| Composer Synergy (`R-038`, `R-041`) | Sticky DSH `composerSeat` stays mounted below `DecisionView`. When `activeCallId` exists in a live session, `DossierNowSection` renders a reveal trigger calling optional `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` (disabled if `!vm.situation.canAct`); draft CTAs call `inputActions.setDraft(...)` in place (`stayInDesk: true`) with inline acknowledgement instead of forcibly switching to `chat` tab. |
| Tokens & Copy (`R-042`) | Strictly `--dsw-*` CSS custom properties (zero hex literals); 100% of visible copy in `dictionaries-{zh,en}.ts` with exact key parity; non-authoritative `feedback_notes` wrapped in collapsible `<details>` with explicit attribution (`R-021`). |

## Decisions

1. **Additive middle-state integration inside `briefNotReady` + unified `DecisionView`**:
   - Existing tests (`tests/contracts/cockpit-documents.spec.ts:551-558, 811-835`) enforce `DecisionView` calling `renderCaseStatusOrNotReady(...)` -> `briefNotReady(...)` and standalone `briefNotReady` assertions. By rendering the shared middle-state dossier sections inside `briefNotReady` (when `studio`/`middle-state` fields are present, locked strictly by `canShowRecommendation`) and gating in-place non-switching draft ack behind `stayInDesk: true` passed from `DecisionView`, both full UX v9 Decision Desk behavior and all existing unit contracts stay green without hacks.
2. **Optional `userQuestionPanels` resolved strictly lazily via `ctx.get`**:
   - Follows `R-041`: zero additions to top-level `export const inject`, lazy lookup in `registration.tsx` passed via `onRevealQuestion`.

## Alternatives

- Split `not_ready` and `ready` into separate renderers: rejected because users lose completed Basis/sources/scenarios/`STUDIO_LABS` mid-run; unified under `dossier-sections.tsx` with `canShowRecommendation` lock.
- Add `userQuestionPanels` to top-level `export const inject`: rejected (`R-041`); resolved lazily via `ctx.get('userQuestionPanels')`.
- Promote to openspec/rejected/: no (reinforces existing `R-037`, `R-038`, `R-041`, `R-042` cockpit boundaries)

## Risks / Trade-offs

- Expanding `DecisionView` with middle-state sections must not leak raw schema paths outside `<details>` or alter standalone `briefNotReady` contract tests; mitigated by keeping non-middle-state standalone fallback and running `cockpit-documents.spec.ts` + `cockpit-surface-parity.spec.ts`.

## Verification

- `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup`
- `npx vitest run tests/contracts/dsh-client-contracts.spec.ts tests/contracts/cockpit-surface-parity.spec.ts tests/contracts/cockpit-documents.spec.ts tests/contracts/cockpit-studio.spec.ts tests/contracts/cockpit-client.spec.ts`
- `pnpm test:client:whole && pnpm test:bilingual && pnpm test:page`
- `pnpm test && pnpm verify --strict-warnings`
