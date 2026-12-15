# Delta Specification: cockpit/ui

## ADDED Requirements

### Requirement: Adaptive Brief pulse, host chrome deduplication, and commercial term separation

Right-sidebar `Brief` SHALL render a zero-scroll fault-aware pulse on live sessions and a fail-closed read-only six-section dossier on blank history viewers and `Cases` previews; `SURFACE_CSS` SHALL suppress `[data-goal-bar]` under `[data-conversation-content]:has(.bsim-view)` and deduplicate `.bsim-turn-card`; and copy SHALL separate `评估结论` (`DECISION.json`) from `决策简报` (`FINAL.md`).

#### Scenario: Live Brief renders compact pulse while blank viewer and Cases render full read-only six-section dossier

- **WHEN** `Brief` renders a live non-blank session (`session.blank === false`) versus a blank historical viewer (`session.blank === true`), or `Cases` previews a run with `studio` details
- **THEN** the live sidebar emits a compact pulse (`data-brief-mode="pulse"`) free of `onOpenDecision`, preserves fault/degraded cues, avoids `brief.inProgress` when paused/blocked, and keeps blank viewers and `Cases` on fail-closed read-only six-section dossiers or `brief.unreadable`

#### Scenario: Host GoalBar and duplicate deliverable turn cards are suppressed while commercial terms stay distinct

- **WHEN** `SURFACE_CSS`, bilingual dictionaries, `docs/glossary.md`, and `docs/architecture/cockpit-copy.md` are evaluated
- **THEN** `[data-goal-bar]` hides under `[data-conversation-content]:has(.bsim-view)`, `.bsim-turn-card` hides alongside `[data-presented-files-row]`, and `评估结论` (`DECISION.json`) stays distinct from `决策简报` (`FINAL.md`)

### Requirement: Typed tool.call.toolview cards mount cleanly and fail closed

The client plugin SHALL register keyed `tool.call.toolview` cards for `bizsim_calc`, `bizsim_state`, and `bizsim_check` that display localized inputs, structured phase/metric/gate results, and honest error or parse-failure notices without throwing or mislabeling plain-text tool errors.

#### Scenario: Typed ToolViews render bizsim_calc, bizsim_state, and bizsim_check with fault-safe JSON parsing

- **WHEN** `registerTypedToolViews` mounts `bizsim_calc`, `bizsim_state`, and `bizsim_check` across preparing, structured JSON results, malformed non-error JSON, plain-text `isError` messages, and `isError` failures
- **THEN** each card renders localized labels and structured outputs safely, surfaces `tool.typed.parseError` on malformed JSON, and shows plain-text error messages verbatim without crashing
