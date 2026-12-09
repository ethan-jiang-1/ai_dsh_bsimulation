# Design

## Context

Deterministic client plane only (browser cockpit, read-only). Touches the conversation progress dock (`CaseProgressDock`), the not-ready brief rail, the first-screen mark, and the zh/en dictionaries. No host route, projection field, slot, or component file is added; the new module is a pure function.

- Checked rejected: R-037 (no case writes from the UI), R-038 (the composer is not taken over), R-039 (one entry; the roadmap line is copy under the existing subtitle, not a second route), R-042 (no hard-coded copy; everything goes through the zh/en dictionaries) — `pnpm openspec:rejected --domain cockpit`. None is reopened. Active triggers T-013 (workspace home) and T-029 (composer bound to ask) do not fire.

## Goals / Non-Goals

Goals: the strip shows the same five stages the Lead speaks; it always answers "do you need me now?"; the Basis has one Chinese word; the first screen previews the route in one line.

Non-goals: changing the eight-phase Process tab (an audit view), the decision studio, Cases, gates, the state machine, or the number of human decisions; touching `checks/gates/` or the `terms` gate; observing it in a real browser (not collected here).

## Decisions

- **Pure derivation, no new read.** `deriveStageSpine(projection)` in `client/contract/stage-spine.ts` maps `run.phase` × `run.type` × `process.steps` (panel / pev-a started) × `ask.hitl` to five strip steps and a need (`you` / `running` / `done`). Mapping: intake → Frame; framed, basis → Basis; simulated → Simulate, or Review once the panel or PEV-A has started; reviewed → Review (Decide for a quick review); candidates, validated → Decide; closed → all done. A quick review marks Review not applicable. A pending `blocked` decision marks the active stage blocked.
- **Step ids `stage.<id>`** so the existing `LiveStepStrip` label lookup (`step.<id>`) resolves to new keys `step.stage.*` without colliding with the audit view's `step.basis`. `LiveStepStrip` itself is unchanged.
- **Unknown phase degrades, never throws.** A projection whose phase is not one of the eight (legacy or malformed) keeps the previous behaviour: the raw evidence steps. An absent run yields no steps.
- **Need tag.** Pending decision → `等你：<existing hitl label>` (`ambient.needYou` with `{label}`); none and not closed → `ambient.needNone`; closed → no tag (the dock already shows the deliverable state). The existing `hitl.*` labels are already plain; only the Basis authorization word changes.
- **One word for the Basis.** Chinese `phase.basis`, `step.basis`, `hitl.basis_authorize` say 推演依据 / 依据授权. 「基准情景」「较基准」 in the decision studio mean a baseline scenario and stay. The `terms` gate only scans Markdown and cannot tell the two meanings apart, so the guarantee is a dictionary contract test, not a gate change (`checks/gates/` is a review-guarded seam this change does not need to touch).
- **Roadmap line.** `hero.roadmap` renders as a second subtitle span beside `hero.subtitle` under the same guard (`showSubtitle`), so it appears exactly where the subtitle does and is hidden by the same CSS rule when a read-only case is open. It promises no count of decisions: the real number varies with research and route.

## Alternatives

- Feed five synthesized steps through the projection on the host: adds a field to a read-only contract two consumers share; the derivation is five lines on the client.
- Rewrite the Process tab to the five stages: it is the audit view of the eight-phase machine; collapsing it loses information the audit needs.
- Extend the `terms` gate to scan dictionaries: gate change on a guarded seam, and a literal ban on 基准 would misfire on the baseline scenario.
- Promote to openspec/rejected/: no (local to this change, the guardrails above already cover the traps)

## Risks / Trade-offs

- The strip no longer shows per-artifact progress (scenario / assessment / panel dots); that detail remains in the Process tab. Accepted: one vocabulary beats three.
- Stage boundaries are a judgment (e.g. `reviewed` is Review because the route choice is still pending); the full table is pinned by `stage-spine.spec.ts`.
- Not observed in a real browser here; component-level render tests only.

## Migration Plan

none: the client bundle is rebuilt (`client.js` freshness is asserted); no persisted state or projection shape changes.
