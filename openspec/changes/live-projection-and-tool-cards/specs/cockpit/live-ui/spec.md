## MODIFIED Requirements

### Requirement: Live Expert Room renders role-specific subagent tool views

Live Expert Room SHALL render role-specific subagent tool cards safely across `preparing`, `start`, and `result` states, handle malformed raw arguments without throwing, provide child session navigation, surface cached `panelist`/`validator`/`critic` summaries passively (zero extra fetch), and render a fixed-height streaming skeleton without flicker.

#### Scenario: Expert tool cards handle lifecycle states and malformed args safely

- **WHEN** subagent tool events stream through preparing/start/result or carry malformed raw JSON arguments
- **THEN** role-specific views render cleanly with child navigation and cached verdicts without throwing

#### Scenario: Validator and critic cards show passive summaries with stable streaming skeleton

- **WHEN** `ExpertToolCard` renders `validator` or `critic` while streaming versus after passive projection populates
- **THEN** streaming renders a fixed-height skeleton without layout jump, and populated cards show checks and findings or red-team/dissent summaries with zero extra HTTP requests

### Requirement: Typed tool.call.toolview cards mount cleanly and fail closed

The client plugin SHALL register keyed `tool.call.toolview` cards for `bizsim_calc`, `bizsim_state`, and `bizsim_check` displaying localized inputs, top recalculated values, humanized `hints[]` issue categories on failure, and honest error/parse-failure notices without throwing or mislabeling plain-text tool errors.

#### Scenario: Typed ToolViews render bizsim_calc, bizsim_state, and bizsim_check with fault-safe JSON parsing

- **WHEN** `registerTypedToolViews` mounts `bizsim_calc`, `bizsim_state`, and `bizsim_check` across preparing, structured JSON results, malformed non-error JSON, plain-text `isError` messages, and `isError` failures
- **THEN** each card renders localized labels and structured outputs safely, surfaces `tool.typed.parseError` on malformed JSON, and shows plain-text error messages verbatim without crashing

#### Scenario: Calc shows top two values and check humanizes failure hint categories

- **WHEN** `bizsim_calc` returns computed rows or `bizsim_check` returns failed `hints[]`
- **THEN** `BizSimToolCard` shows the top 2 recalculated values and humanized issue categories (keeping file paths on hover tooltips and excluding raw CLI commands from the summary)

### Requirement: Adaptive Brief pulse, host chrome deduplication, and commercial term separation

Right-sidebar `Brief` SHALL render a 3-stage fault-aware pulse (`facts`, `check`, `next`) on live sessions and a read-only six-section dossier on blank viewers/`Cases`; `process.tsx` SHALL show one self-heal/breaker line above `<details className="bsim-tech">` (`R-042`); `SURFACE_CSS` SHALL suppress `[data-goal-bar]` and deduplicate `.bsim-turn-card`; and copy SHALL separate `评估结论` from `决策简报`.

#### Scenario: Live Brief renders compact pulse while blank viewer and Cases render full read-only six-section dossier

- **WHEN** `Brief` renders a live non-blank session (`session.blank === false`) versus a blank historical viewer (`session.blank === true`), or `Cases` previews a run with `studio` details
- **THEN** the live sidebar emits a compact pulse (`data-brief-mode="pulse"`) free of `onOpenDecision`, preserves fault/degraded cues, avoids `brief.inProgress` when paused/blocked, and keeps blank viewers and `Cases` on fail-closed read-only six-section dossiers or `brief.unreadable`

#### Scenario: Host GoalBar and duplicate deliverable turn cards are suppressed while commercial terms stay distinct

- **WHEN** `SURFACE_CSS`, bilingual dictionaries, `docs/glossary.md`, and `docs/architecture/cockpit-copy.md` are evaluated
- **THEN** `[data-goal-bar]` hides under `[data-conversation-content]:has(.bsim-view)`, `.bsim-turn-card` hides alongside `[data-presented-files-row]`, and `评估结论` (`DECISION.json`) stays distinct from `决策简报` (`FINAL.md`)

#### Scenario: Process renders plain-language self-heal line above folded technical details

- **WHEN** `process.tsx` renders a run with resolved gate interceptions or an active/warning top-level `breaker`
- **THEN** a single plain-language line summarizes auto-fixed counts and humanized breaker `kind`/`gate` above `<details className="bsim-tech">`, keeping raw signatures and gate codes strictly inside the disclosure
