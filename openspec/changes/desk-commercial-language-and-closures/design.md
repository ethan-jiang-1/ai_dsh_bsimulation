# Design

## Context

- Plane: deterministic software plane (`packages/bizsim-pack/src/cockpit/` host projections + `packages/bizsim-pack/src/client/` browser plugin).
- Checked rejected: R-001, R-037, R-038, R-039, R-040, R-041, R-042, R-043, R-044, R-045, R-046, R-049, R-059.
- Prerequisite slices already archived: `desk-native-purification` (`1/3`, `098369da`) and `desk-orthogonal-ia-and-live-run` (`2/3`, `3658358a`).

## Goals / Non-Goals

- Goals:
  - Expose read-only `run.question` (via shared `readQuestionSafe`) and `run.phase` on `/bizsim/projection` so every client surface can headline the commercial question and live phase without reading files directly.
  - Expose human-readable `label` on `detail=studio` `model.derived[]` (explicit authored label preferred, clean default fallback otherwise) while localizing default closed-formula metrics in `WhatIfLab` and moving raw `metric_id (formula_ref)` into hover `title`.
  - Purify all 14 remaining commercial vocabulary leaks across `dictionaries-zh*.mjs` and `dictionaries-en*.mjs` with 100% key parity, zero literal CJK outside `zh`, and zero retired `新建推演` / `New simulation` entry carriers (`R-039`).
  - Converge `CaseCard` to 4 core commercial cues (hiding workspace pill when only one workspace is registered, hiding raw slug/readiness/healthy `linked` tag while retaining abnormal `stale`/`unlinked` badges and hover slug tooltip).
  - Deduplicate `Process` by removing `gaps` and `trigger` (owned by `Brief` and `DecisionView`) and localizing subagent role names.
  - Close the active HITL guidance gap in `Brief` with a strictly read-only return-to-chat cue (`brief.answerInChat`, `R-037`) and fix the misdirected read-only viewer composer-blocked copy.
- Non-Goals:
  - No modifications to `vendor/dsh/` (`R-001`).
  - No case file mutations or in-cockpit HITL write buttons (`R-037`).
  - No re-introduction of standalone create-case forms or retired entry terms (`R-039`).

## Decisions

1. **Reuse single-owner `readQuestionSafe` in `projection.mjs`**: `buildProjection(runDir)` imports `readQuestionSafe` from `../lib/navigation.mjs` (already used by `cockpit/cases.mjs` and `CURRENT.md`) and populates `run.question` alongside `run.phase: state.phase`. No second `RUN.md` parser is introduced.
2. **Bilingual What-If KPI labels with audit tooltips**: `studio.mjs::readModel` reads optional `entry.label` / `entry.name` or a label column (`label`/`name`/`title`/`description`/`指标`/`指标名称`/`名称`) from `SCENARIOS.md` `Derived Metrics`, falling back to a readable default label per closed formula (`Cash runway`, `Revenue`, `Customer acquisition cost`, `Customer lifetime value`, `Revenue per employee`). `what-if-calc.mjs` forwards `label`, and `WhatIfLab` localizes standard formula labels in `zh`/`en` via `studio.metric.<formula_ref>` when no custom authored label overrides them, placing `metric_id (formula_ref)` on the `title` attribute.
3. **14-item commercial vocabulary with hover audit preservation**: Every evidence file button (`EvidenceFooter`, `ScenariosCard`, `FinalLink`) and `ExpertToolCard` artifact action renders concise localized executive copy while preserving the exact case-relative path on `title`. `DecisionView` replaces hardcoded `D-ID:` / `DEC:` with localized `view.settledJudgments` / `view.recordedDecisions` plus `title="D-ID"` / `title="DEC"`, and prefers `p.run.question` over `p.run.id` in the topbar. `cases.newSession` uses `开始新推演` / `Start simulation` (cleanly avoiding the retired `新建推演` / `New simulation` form tokens enforced by `R-039`).
4. **4-cue `CaseCard` declutter without losing degraded-state truth**: `Cases` passes `showWorkspace={loaded.items.length > 1}` to `CaseCard` and `CaseDetailPane`. Healthy live cards omit `bsim-case-slug`, `caseReadiness`, and `cases.linked`, keeping `row.slug` on `title` for audit. Abnormal `stale` (`cases.sessionStale`) and `unlinked` (`cases.unlinked`) states remain explicitly tagged so `BUG-593` and surface parity invariants stay enforced.
5. **Process deduplication & read-only HITL cue**: `processDocument` drops `gaps` and `trigger` sections (leaving `Brief` and `DecisionView` as their homes) and localizes `sub.role` through `tool.role.<role>`. `briefDocument` adds a strictly read-only `.bsim-hitl-return` cue (`brief.answerInChat`, optionally invoking native `props.openView('chat', '')` if supplied) whenever an active non-readonly HITL ask is pending.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake | 4-cue card or zero-jargon empty state; `Start simulation` CTA | `brief.noCase` calm prompt | `brief.noCase` calm prompt | `brief.noCase` calm prompt | Native composer + UX v7 concierge cards |
| active `not_ready` | Question + phase + relative time + `Open` (single-workspace pill hidden) | Live `brief.inProgress` card with `run.question` headline + phase steps | Live `brief.inProgress` card | 8-phase rail, localized subagent roles, no duplicate `gaps`/`trigger` | Native composer + single-line `CaseProgressDock` |
| ready + active HITL | Question + rec/pending badge + phase/time + `Open` (healthy `linked` hidden) | Executive brief + read-only `brief.answerInChat` cue + localized doc buttons with `title` | Question topbar + friendly What-If KPI labels + localized `D-ID`/`DEC` with `title` | Reliability, verdicts, PEV, HITL ledger, localized subagents, evidence buttons with `title` | Native composer unlocked for user reply |
| readonly historical viewer | Abnormal `sessionStale`/`unlinked` badge shown when dead/unlinked | Read-only brief + `viewer.resumePendingInChat` when resumable | Full studio with localized audit labels | Full process ledger without duplicated `gaps`/`trigger` | Locked with corrected `viewer.composerBlocked` pointing to review bar above |
| legacy / error | Unreadable card names failing file (`state.json` vs `DECISIONS.md`) + disabled `Open` | `brief.legacy` executive copy + `Full Decision Brief` link (`title: deliverables/FINAL.md`) | `studio.loadError` / `studio.partialError` degraded banner | `process.degraded` banner | Preserved safely without unhandled rejection |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` | `Button`, `Tag`, `SegmentedTabs`, `HoverCard`, `HoverCardGroup`, `DisclosureRow` | All modified buttons/tags preserve native `title` tooltips and `aria-*` semantics cleanly |
| `conversation.blocks` & `sidebar.right.pane.tab` | `blocks.set(id, { reason })` & `sidebarRightTabs.register({ guide })` | Updated localized `viewer.composerBlocked` and `tab.guide` (`Decision Brief` / `商业决策简报`) flow directly into native DSH slots |
| `tool.call.toolview` & `conversation.view` | Keyed `analyst`/`critic`/`panelist`/`validator` & `bizsim-decision` | Path-mapped commercial artifact labels keep exact relative paths on `title` and click handlers; `view.decision` updates native conversation tab label |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified

## Alternatives

- Alternative 1: Keep raw `FINAL` / `BASIS.md` / `M-RUNWAY (calc.runway.v1)` / `panel/verdicts/cfo.json` visible inline and add a separate "executive mode" toggle — rejected because dual copy modes create a second surface to maintain and still confront first-time decision makers with developer jargon. Hover `title` tooltips keep audit traceability at zero visual cost.
- Alternative 2: Add clickable HITL answer buttons inside the right-sidebar `Brief` — rejected because `R-037` forbids any write path from the cockpit to case files; read-only guidance back to the chat composer preserves the single-writer invariant.
- Promote to openspec/rejected/: no (reuses existing R-001, R-037, R-039, and R-042 guardrails without introducing a new domain-wide prohibition)

## Risks / Trade-offs

- Updating `tab.guide` (`BizSim Cockpit` -> `Decision Brief` / `商业决策简报`), `view.decision` (`Decision` -> `Decision Desk` / `决策台`), `brief.final` (`FINAL` -> `Full Decision Brief` / `完整决策简报`), and hiding `cases.linked` on healthy cards affects existing literal copy assertions in contract tests, E2E replay probes, and client docs (`README.md`, `docs/architecture/cockpit.md`, and `openspec/specs/cockpit/ui/spec.md` `## Purpose` at archive). Mitigation: update all live consumers, probes, and tests in lockstep, and keep `retired-entry-carrier.e2e.mjs` strictly validating `## Purpose` once no active `cockpit/ui` delta remains.
- Removing `gaps`/`trigger` from `Process` shifts those two fields exclusively to `Brief` and `DecisionView`. Mitigation: `Brief` and `DecisionView` already render full `gaps` (impact/owner/due) and `trigger` prominently, and `Process` retains full `ValidationConditions`, verdicts, PEV findings, and HITL ledger.

## Migration Plan

none
