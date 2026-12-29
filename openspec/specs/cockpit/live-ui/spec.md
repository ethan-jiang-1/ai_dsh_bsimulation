# cockpit/live-ui Specification

## Purpose

Define BizSim live in-conversation execution observation surfaces: ambient conversation slots, five-stage commercial progress strip and waiting-for-human tag, Live Expert Room subagent tool cards, typed `tool.call.toolview` cards, and adaptive live Brief pulse with host chrome deduplication. Strictly read-only toward case artifacts; excludes workspace shell/Cases (`cockpit/workspace-ui`), Decision Desk/sandboxes (`cockpit/decision-ui`), and HTTP projections (`cockpit/projection`).

## Requirements

### Requirement: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions

Ambient conversation perception slots (session row marks, 3-item header chip popover, commercial single-line progress/handoff docks, deduplicated deliverable turn cards) SHALL render read-only BizSim status preferring business question summaries, subscribe reactively to the passive projection cache, render turn cards only on the latest turn, show a calm read-only handoff banner (`<= 2` actions) on blank historical case viewers, and return `null` on non-BizSim sessions.

#### Scenario: Ambient slots update reactively, hide earlier turn cards, and stay silent off-BizSim

- **WHEN** passive projection populates after mount, a later turn mounts in a session, `SessionHeaderChip` opens, or a non-BizSim session is open
- **THEN** session row marks re-render reactively, `SessionHeaderChip` popover offers strictly 3 orthogonal items (`brief`, `process`, `settings`), earlier deliverable turn cards hide cleanly (and the active card marks `.bsim-turn-card-final` for native `ui-deliverables` deduplication), and non-BizSim sessions render nothing

#### Scenario: Blank historical case viewer shows read-only handoff banner instead of active progress steps

- **WHEN** a blank session is bound to an existing case (such as opening a case from `Cases` in read-only viewer mode)
- **THEN** the dock renders a calm read-only handoff banner with at most 2 actions (open brief or resume pending HITL, plus start a new Lead simulation) rather than active-run step pills or broken sidebar studio buttons

### Requirement: The progress strip speaks one five-stage vocabulary and always says whether the human is needed

The conversation progress strip and the not-ready brief SHALL show the five stages the Lead speaks (确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 / Frame · Basis · Simulate · Review · Decide), derived purely from fields the projection already carries. The dock SHALL show a waiting tag naming the pending decision, or a tag saying nothing is needed from the human. The Basis SHALL be called 推演依据 in the Chinese copy, and the first screen SHALL carry one subtitle previewing the route.

#### Scenario: Phase, run type, and review progress map onto the five stages

- **WHEN** a projection's phase, run type, and panel/PEV step states are derived
- **THEN** each of the eight phases lands on exactly one active stage (review is not applicable for a quick review), a pending decision of type `blocked` marks the active stage blocked, and an unknown phase falls back to the raw evidence steps instead of throwing

#### Scenario: Finalize, adoption, and a stopped route land on the right stage

- **WHEN** a full run is at `reviewed` with the route choice pending, with the route answered (finalize or candidate selection, adoption pending), and with the route answered `stop`
- **THEN** Review is active only while the route choice is open or the run stopped there, Decide is active once the route is answered, and the stopped run reports a stopped need instead of claiming to be working

#### Scenario: The dock answers whether the human is needed

- **WHEN** the dock renders a live case with a pending decision, with no pending decision, and with a closed case
- **THEN** it shows a waiting tag with the decision's plain name, an "in progress, nothing needed from you" tag, and no tag respectively

#### Scenario: One word for the Basis and a route preview on the first screen

- **WHEN** the Chinese dictionary entries for the Basis phase, step, and authorization are read, and the first-screen mark renders
- **THEN** they say 推演依据 / 依据授权, never 基准 or 基座, both languages carry the five stage names, and the first screen shows the route preview in the subtitle itself, without a second roadmap row

### Requirement: Live Expert Room renders role-specific subagent tool views

Live Expert Room SHALL render role-specific subagent tool cards safely across `preparing`, `start`, and `result` states, handle malformed raw arguments without throwing, provide child session navigation, surface cached `panelist`/`validator`/`critic` summaries passively (zero extra fetch), and render a fixed-height streaming skeleton without flicker.

#### Scenario: Expert tool cards handle lifecycle states and malformed args safely

- **WHEN** subagent tool events stream through preparing/start/result or carry malformed raw JSON arguments
- **THEN** role-specific views render cleanly with child navigation and cached verdicts without throwing

#### Scenario: Validator and critic cards show passive summaries with stable streaming skeleton

- **WHEN** `ExpertToolCard` renders `validator` or `critic` while streaming versus after passive projection populates
- **THEN** streaming renders a fixed-height skeleton without layout jump, and populated cards show checks and findings or red-team/dissent summaries with zero extra HTTP requests

### Requirement: Typed tool.call.toolview cards mount cleanly and fail closed

The client plugin SHALL register keyed `tool.call.toolview` cards for all 7 typed tools (`bizsim_calc`, `bizsim_methods`, `bizsim_state`, `bizsim_check`, `bizsim_case`, `bizsim_project`, `bizsim_transition`; 11 total toolview entries), rendering `bizsim_calc` and `bizsim_methods` as bilingual program-verified KPI receipt cards with `openCockpitTab` and `openDocument` CTAs, humanized `hints[]`, fault-safe JSON parsing, uncrushed `<BizSimMark>`, and <=3 `BriefPulse` tags.

#### Scenario: Typed ToolViews render bizsim_calc, bizsim_state, and bizsim_check with fault-safe JSON parsing

- **WHEN** `registerTypedToolViews` mounts `bizsim_calc`, `bizsim_methods`, `bizsim_state`, and `bizsim_check` across preparing, structured JSON results, malformed non-error JSON, plain-text `isError` messages, and `isError` failures
- **THEN** each card renders localized labels and structured outputs safely, surfaces `tool.typed.parseError` on malformed JSON, and shows plain-text error messages verbatim without crashing

#### Scenario: Deep host tools render localized cards and live chrome stays uncrushed

- **WHEN** `registerTypedToolViews` mounts `bizsim_case`, `bizsim_project`, and `bizsim_transition`, or live `CaseProgressDock`, `DeliverableTurnCard`, and `BriefPulse` render in narrow split panes
- **THEN** all seven typed host tools render localized labels and humanized actions safely, dock tags wrap without clipping, `<BizSimMark>` stays uncrushed, and live `BriefPulse` emits at most three status tags

#### Scenario: Calc shows top two values and check humanizes failure hint categories

- **WHEN** `bizsim_calc` returns computed rows or strategy summaries, `bizsim_methods` returns method manifests/guides, or `bizsim_check` returns failed `hints[]`
- **THEN** `BizSimToolCard` renders a program-verified receipt badge with top KPI values (red/green tone cues) and real Brief/Scenarios CTAs (`openCockpitTab` / `openDocument`) for `bizsim_calc`/`bizsim_methods`, and humanized issue categories for `bizsim_check`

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
