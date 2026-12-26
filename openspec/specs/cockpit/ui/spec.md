# cockpit/ui Specification

## Purpose

Define the BizSim browser Web UI mounted into DSH (`Decision Brief` unified right-sidebar tab with primary Brief / `Process` views and explicit secondary `Run settings`, plus the left-sidebar `Cases` hub, Decision Desk / Sensitivity Sandbox, Live Expert Room, Quickstart dock, ambient conversation perception slots, bilingual copy, responsive accessible layout, and Cordis client lifecycle). Strictly read-only toward case artifacts (no write path to case files); excludes host HTTP projection contracts (`cockpit/projection`).

## Requirements

### Requirement: Unified right-sidebar tab is read-only, discoverable, and session-local

The client SHALL mount one unified, read-only, session-local right-sidebar tab (`Brief | Process` primary tabs without a ghost `decision` branch; `settings` reachable only as an explicit secondary view with a back-to-brief bar), register its additive guide card at `order: 5`, tolerate `null` settings or readiness, integrate commands/shortcuts, hide composer `SettingsEntry` on blank and case-bound sessions, and perform one-shot auto-open only after surface adoption.

#### Scenario: Unified tab stays read-only, tolerates null payloads, and waits for surface adoption

- **WHEN** the right-sidebar tab opens with `null` settings/readiness, receives a pending HITL ask, or auto-opens from Cases
- **THEN** it renders read-only with strictly 2 primary segmented tabs (`brief | process`), maps legacy `decision` navigation back to `brief`, shows a back-to-brief bar when `settings` is explicitly opened, names the next HITL ask, registers the additive guide at `order: 5`, hides `SettingsEntry` when a session is bound to an active case, and consumes its one-shot auto-open token only after surface adoption

### Requirement: Decision view and brief surface present evidence, countercase, and HITL cues

The client SHALL register one session-local Decision view preferring `run.question`
in its topbar, with friendly What-If KPI labels, localized audit counts, executive
brief, countercase, gaps, and next step. Active `not_ready` runs SHALL render live
progress, and their draft CTA SHALL render only while no HITL ask is pending; a
pending HITL ask SHALL take its place with a read-only return-to-chat cue.
`Process` SHALL omit duplicated `gaps` and `trigger` sections while localizing
subagent roles.

#### Scenario: Brief surface preserves currency signs, explains human gaps, and highlights pending H1/H2

- **WHEN** the Decision view or right-sidebar Brief renders a ready brief with currency `$` amounts, an unreadable brief, an active in-progress `not_ready` brief, or a pending H1/H2 ask
- **THEN** currency `$` signs stay intact, unreadable briefs are named explicitly, active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, a draft CTA only while no HITL ask is pending, and folded technical details, and pending H1/H2 asks highlight decision sections

#### Scenario: Commercial Decision Desk, deduplicated Process, and read-only HITL return cue

- **WHEN** Decision Desk, right-sidebar `Brief`, and `Process` render a ready case with pending active HITL, What-If metrics, and subagent chats
- **THEN** Decision Desk headlines `run.question` and shows friendly KPI labels with `metric_id (formula_ref)` tooltips, `Brief` displays a strictly read-only return-to-chat guidance cue, and `Process` omits duplicated `gaps` and `trigger` while localizing subagent role names

#### Scenario: Blocked, legacy, and waiting states are told as they are

- **WHEN** the projection reports `ask.hitl.type = blocked`, `legacy = true`, or a
  `not_ready` run whose only next step is a pending human answer
- **THEN** the Brief names the block reason and drops the decision options, the
  legacy case carries a read-only notice and drops the decision options, and the
  waiting run says it waits for the answer instead of claiming progress

#### Scenario: One next step while a HITL answer is pending

- **WHEN** an active `not_ready` run in the right-sidebar `Brief` has a pending HITL ask and a writable composer
- **THEN** the card renders the HITL answer path (options or the read-only return cue) and does not render the draft CTA, so the case offers exactly one next step

### Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout

The client SHALL brand the sidebar and blank-session hero bilingually without editing `vendor/dsh` or owning `document.title`, delegate controls to DSH primitives with fallback, purify residual developer/telemetry host chrome via token-only semantic CSS, keep 390px overflow-free layout, expose `aria-expanded`, and dismiss popovers on `Escape` or outside click.

#### Scenario: Native primitives, narrow 390px layout, aria-expanded, and popover dismissal

- **WHEN** the cockpit renders in a narrow split pane or 390px viewport, opens a floating popover, or toggles collapsible ask options
- **THEN** controls use DSH primitives with fallback, semantic CSS rules purify developer/telemetry chrome without `:nth-child`/hex/CJK literals or breaking non-BizSim sessions, layout stays overflow-free without overlapping docks, toggles expose `aria-expanded`, and `Escape` or outside clicks close popovers

#### Scenario: Blank-session hero renders BizSim bilingual headline and hides host preview copy

- **WHEN** the client mounts in DSH's blank-session hero state in `zh` or `en` and later disposes
- **THEN** the native hero brand shows the mark, 商业推演工作台 / Business Simulation and BizSim badge without duplicate host copy; disposal restores host content and styles

#### Scenario: Brand and guide remain discoverable

- **WHEN** the sidebar expands, collapses or becomes inaccessible on a narrow startup screen without a session
- **THEN** the expanded brand reads 商业推演 · BizSim in Chinese and BizSim in English on one line, the collapsed brand shows only its mark, and the guide above Settings has an accessible icon when collapsed and a visible text entry when the sidebar is hidden
- **AND** only a first visit with confirmed zero cases gets a quiet dot; viewing the guide or example or having cases removes emphasis, not access

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing string in the cockpit client bundle SHALL come from the
bilingual `bizsim` dictionary in both `zh` and `en` with identical key sets, zero
CJK literals outside `zh`, and zero engineering jargon leaks. A rendered
sentence SHALL be one template with placeholders rather than fragments glued
together in TSX, and a relative timestamp SHALL use the locale its copy is
rendered in (the dictionaries' resolved `zh`/`en`), not a host tag the
dictionaries do not ship.

#### Scenario: Dictionary parity and zero literal CJK outside zh dictionary

- **WHEN** the cockpit client bundle and dictionaries are audited
- **THEN** every static dictionary key resolves in both `zh` and `en` and no CJK literal exists outside the `zh` dictionary

#### Scenario: Commercial vocabulary purification and hover audit tooltips

- **WHEN** the cockpit surfaces render tabs, document links, Decision Desk audit counts, What-If KPIs, expert artifact buttons, settings, and read-only viewer notices in `zh` and `en`
- **THEN** commercial labels replace internal jargon (`tab.guide` as `Decision Brief` / `商业决策简报`, `view.decision` as `Decision Desk` / `决策台`, `brief.final`, evidence docs, `view.instrument`, `studio.criteriaTitle`, `studio.whatIf*`, `D-ID`/`DEC`, `cases.newSession`, `H0`/`PEV-*`, expert artifact buttons, settings/readonly copy) while raw paths or formula IDs stay inspectable via `title` tooltips

#### Scenario: A rendered sentence is one template and the clock matches its language

- **WHEN** a count, a dissent label, a PEV summary, a reliability clause, a
  readiness badge, a document action, or a relative timestamp renders in `zh`,
  `en`, or a host locale the dictionaries do not ship
- **THEN** the sentence keeps its classifier/word order in both languages, and
  the timestamp uses the same locale as the copy around it

### Requirement: Cases hub lists, groups, previews, and opens cases read-only

The `Cases` hub SHALL list and group project cases read-only by manager action,
highlight only the active bound run, attribute an unreadable
`decisions/DECISIONS.md` as well as an unreadable `state.json` (including a closed
case whose ledger no pending ask would otherwise read), preview by run path with
`Escape` dismissal, declutter normal `CaseCard` items to four commercial cues,
and present a zero-jargon empty state.

#### Scenario: Cases hub groups cases, distinguishes unreadable files, and previews by run path

- **WHEN** `Cases` displays active/needs-you/closed cases, an unreadable `DECISIONS.md` vs `state.json`, a missing/stale `sessionId` preview, or keyboard `Escape`
- **THEN** cases group by manager action, unreadable files attribute the exact failing artifact for every run (not only when a pending ask reads it), previews load by run path, and `Escape` dismisses the preview regardless of focus

#### Scenario: Cases empty state centers starting a commercial simulation with folder selection secondary

- **WHEN** `Cases` renders with zero cases across registered workspaces
- **THEN** the empty state speaks in commercial terms, offers the primary action to start the first simulation, and tucks local project-folder picking inside a secondary disclosure while still handling picker cancellation and timeout recovery

#### Scenario: Four-cue CaseCard declutter hides single-workspace and healthy linked noise while preserving stale attribution

- **WHEN** `Cases` renders live linked, stale, and unreadable cases across one versus multiple workspaces
- **THEN** normal cards surface only the commercial question (with slug on `title`), recommendation/attention/current badges (plus `stale`/`unlinked` only when abnormal), phase + relative time, and one `Open` action, hiding the workspace pill on single-workspace setups and hiding `cases.linked` on healthy cards

### Requirement: Case session binding, viewer retirement, and new-case entry stay isolated

The client SHALL offer one unified new-case entry — a new session plus a pasted BP (with no retired `新建推演` / `New simulation` create form) — and bind workspace sessions to new empty runs through `bsim`. Opening a case SHALL reuse a live non-blank linked session or open a transient read-only viewer, retiring prior blank viewers without disturbing owners or reusing run-bound blank viewers on "New session". Case actions SHALL fall back to HTTP status on non-JSON error responses.

#### Scenario: One new-case entry, transient viewer retirement, and non-JSON error fallback

- **WHEN** a user clicks a case in `Cases`, starts a New session after a viewer open, or receives a non-JSON error response
- **THEN** live non-blank linked sessions are reused, prior blank viewers are retired cleanly, no create-form screen exists, and non-JSON errors fall back to the HTTP status

### Requirement: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions

Ambient conversation perception slots (session row marks, 3-item header chip popover, commercial single-line progress/handoff docks, deduplicated deliverable turn cards) SHALL render read-only BizSim status preferring business question summaries, subscribe reactively to the passive projection cache, render turn cards only on the latest turn, show a calm read-only handoff banner (`<= 2` actions) on blank historical case viewers, and return `null` on non-BizSim sessions.

#### Scenario: Ambient slots update reactively, hide earlier turn cards, and stay silent off-BizSim

- **WHEN** passive projection populates after mount, a later turn mounts in a session, `SessionHeaderChip` opens, or a non-BizSim session is open
- **THEN** session row marks re-render reactively, `SessionHeaderChip` popover offers strictly 3 orthogonal items (`brief`, `process`, `settings`), earlier deliverable turn cards hide cleanly (and the active card marks `.bsim-turn-card-final` for native `ui-deliverables` deduplication), and non-BizSim sessions render nothing

#### Scenario: Blank historical case viewer shows read-only handoff banner instead of active progress steps

- **WHEN** a blank session is bound to an existing case (such as opening a case from `Cases` in read-only viewer mode)
- **THEN** the dock renders a calm read-only handoff banner with at most 2 actions (open brief or resume pending HITL, plus start a new Lead simulation) rather than active-run step pills or broken sidebar studio buttons

### Requirement: Client plugin activates safely on strict Cordis contexts and cleans up on dispose

The client plugin bundle SHALL export only `apply` and `inject`, activate cleanly on a strict Cordis `Context` proxy without reading un-injected service properties before they are provided, and reset all module-level projection/settings caches when the plugin fiber disposes.

#### Scenario: Strict Cordis proxy activation and fiber dispose reset

- **WHEN** `apply` runs on a strict Cordis proxy before optional services mount and later the plugin fiber disposes
- **THEN** activation succeeds without throwing, exports contain only `{ apply, inject }`, and dispose clears module caches

### Requirement: Decision Studio renders evidence visuals, provenance hover, and read-only What-If

Decision Studio SHALL render token-native evidence visuals (SVG tornado, panel matrix), inline/grouped provenance hover cards, and an isomorphic draft-only What-If lab (matching the closed registered formula model and optional validated `model.drivers` bounds) that never writes case files, shows localized unachievable payback instead of negative or infinite months, and evaluates target payback against unrounded values.

#### Scenario: Decision Studio renders visuals, provenance hover, and draft-only What-If

- **WHEN** Decision Studio mounts for a case with Studio projection data (including optional declared `model.drivers` and unit-payback formulas)
- **THEN** SVG tornado, panel matrix, provenance hover cards, and draft-only What-If controls render without mutating any case file, respect validated driver bounds, flag unachievable payback in localized copy when net contribution is non-positive, and judge payback target attainment from unrounded values

### Requirement: Live Expert Room renders role-specific subagent tool views

Live Expert Room SHALL render role-specific subagent tool cards safely across `preparing`, `start`, and `result` lifecycle states, handle malformed raw arguments without throwing, provide child session navigation, and display cached panelist verdicts.

#### Scenario: Expert tool cards handle lifecycle states and malformed args safely

- **WHEN** subagent tool events stream through preparing/start/result or carry malformed raw JSON arguments
- **THEN** role-specific views render cleanly with child navigation and cached verdicts without throwing

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL preserve the native composer, workspace, pace, shortcuts, headless locale sync and three responsive intake cards. The guide and example SHALL be read-only and preserve the originating conversation.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens versus a non-Lead, non-blank, or case-bound session
- **THEN** the intake dock renders only on blank Lead sessions without a bound case, communicates single-BP formats (`Word/PDF/PPT/MD/TXT`) vs multi-file folder import without engineering jargon, adapts cues to draft/Excel/inbox/default-workspace states without auto-sending, and the idea-only card only populates the draft without submitting

#### Scenario: Folder import action copies external folder into workspace inbox and inserts relative path

- **WHEN** a user activates the folder-import action on a blank Lead session and picks an external directory
- **THEN** the client invokes DSH `uiWorkspace.pickDirectory()`, posts to `/bizsim/intake/import`, displays the converted/scanned/skipped summary, and inserts only the workspace-relative manifest path into the native composer draft without auto-sending

#### Scenario: UX v7 micro-cards, 1-click demo, Hero options, mutual exclusion, and headless locale sync behave cleanly

- **WHEN** a blank Lead opens in either language at 390×820 or 1280×800 with zero or more cases
- **THEN** folder, idea and example cards remain beside the native intake guidance; workspace, guide link, pace and any existing case count remain reachable without adding a method panel to the desk
- **AND** locale changes still sync to `_run-settings.json` with blank-session settings hidden, redundant folder action hidden during intake and calm default workspace guidance

#### Scenario: Inspect assumptions without starting a run

- **WHEN** the user opens the guide from the footer or text link
- **THEN** a separate page opens on calculation, with keyboard access to evidence, calculation, dissent and owner decision; input, reasoning and output appear in three desktop columns and stack in reading order on narrow screens
- **AND** the illustrative café example distinguishes missing repeat sales and startup reserves from assumptions, showing 240 cups per day at 26 yuan for 30 days at 64% margin less 75,000 yuan yields 44,808 yuan before other costs, not net cash flow; 850,000 yuan takes about 19 months, not 14, which needs at least 272 cups per day

#### Scenario: Read-only result and safe return

- **WHEN** the third card opens the example result directly or the user navigates from the guide and returns, including with attachments or a blocked composer
- **THEN** the view fetches the bundled `cafe-payback` specimen projection and studio model to mount the native read-only Decision Desk dossier (with `bizsim/final?specimen=cafe-payback` link) and three-slider `WhatIfLab` (daily cups, unit price, monthly fixed cost; Reset restores `240` / `26` / `75000`; `150`/`151` and `271`/`272` boundaries accurate) without writing drafts, invoking a model, creating a session or case, or listing the specimen in `Cases`
- **AND** if the specimen is missing, invalid, or lacks valid drivers, the view falls back honestly to the static worked walkthrough with zero `<input>` sliders, and the original session, draft, and attachments remain intact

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

### Requirement: Evidence and deliverable links surface a refusal and the brief names the error class

The Brief and Decision Studio footer SHALL render a visible refusal (`doc.openFailed`)
at the click site when the document viewer returns `false` or throws, SHALL NOT drop
that refusal silently, and SHALL NOT send the reader to the raw `/bizsim/final?...`
route when a viewer handler exists. The degraded banner SHALL say "部分文件读取失败"
only when `readErrors` is non-empty; a gate-only projection SHALL instead name the
offending artifacts in `brief.gateErrors`.

#### Scenario: A refused evidence click stays visible

- **WHEN** a footer document button's viewer returns `false` or throws
- **THEN** the footer shows the localized refusal under the row

#### Scenario: The banner never mislabels a gate error

- **WHEN** the projection carries only content-gate errors
- **THEN** the brief shows the gate line naming the file and does not claim a read failure

#### Scenario: A healthy click is unchanged

- **WHEN** every artifact is readable and the viewer opens
- **THEN** the five entries open their documents in the right sidebar as before

### Requirement: Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS

`STUDIO_LABS` SHALL register `'multi-period-cashflow'` to render `CashflowLab`, displaying read-only multi-strategy cash-balance SVG trajectories, KPI comparison metrics (`min_cash`, trough, funding need, payback, cumulative net cash, TCO), and three sensitivity sliders in both `zh` and `en` using theme tokens without mutating case files.

#### Scenario: Multi-period Studio view renders accessible bilingual cashflow visuals and draft-only controls

- **WHEN** Decision Desk renders a `multi-period-cashflow` studio projection in `zh` or `en` and the user adjusts read-only levers or clicks Reset or Ask
- **THEN** `CashflowLab` renders multi-strategy SVG paths, localized KPI columns, and labelled sliders using `--dsw-*` tokens, recomputes metrics identically to the shared engine without file writes, passes structural accessibility checks, and leaves `what-if` cases rendering `WhatIfLab`

### Requirement: Client tracks sync freshness, watches case state files, and derives uniform three-axis situations

The client store SHALL retain prior projection data with `syncStale: true` and `lastSuccessAt` on transient fetch failures while freezing action eligibility, clear cached projections on explicit `no-run`, expand `projectionFingerprint` and `watchWorkspaceFiles` across case state directories, observe optional `connection` and `userQuestions` via `ctx.get(...)`, and compute `(stage, owner, fault)` uniformly via pure `deriveCaseSituation()`.

#### Scenario: Sync freshness freezes stale actions, clears no-run caches, and synchronizes all slots via deriveCaseSituation

- **WHEN** a projection fetch transiently fails (`syncStale: true`), returns explicit `no-run`, DSH disconnects (`disconnected`), `userQuestions` updates, or middle-state files (`state.json`, `decisions/DECISIONS.md`, `human/FEEDBACK.md`, `research/plan.json`, `candidates/*`) change
- **THEN** `store.ts` preserves prior data under `syncStale` with frozen actions until recovery, evicts cache on `no-run`, refreshes via expanded watches and fingerprints, and `deriveCaseSituation()` drives uniform cues across Header Chip, Input Dock, CaseCard, Brief, and DecisionView

### Requirement: Decision Desk renders full-lifecycle six-section dossier and coordinates with DSH composerSeat

`DecisionView` SHALL render one unified six-section dossier (`now`, `conclusion`, `evidence`, `against`, `decision`, `delivery`) across `not_ready` and `ready` states with `canShowRecommendation` lock, restored conditions/crux/gaps/candidates/ledger, and lazy `userQuestionPanels.reveal()` plus in-place `composerSeat` actions frozen under faults.

#### Scenario: Middle-state continuity keeps existing evidence and interactive labs visible under recommendation lock

- **WHEN** `DecisionView` renders an active `not_ready` case carrying completed Basis counts, `studio.sources` with `readiness`, scenarios, panel verdicts, `research/plan.json`, `ValidationConditions`, or `STUDIO_LABS` data
- **THEN** the recommendation headline remains locked behind `canShowRecommendation`, deterministic `blockers`/`pack_compat` appear honestly in the `now` band, and already-completed evidence, interactive calculator labs, conditions, and ledger rows remain inspectable

#### Scenario: Ready Decision Desk restores critical conditions, crux falsifiers, gap impacts, candidates, and 4-tier intent receipts

- **WHEN** `DecisionView` renders a case with `ValidationConditions` (`critical` + `open`), `crux.status`/`crux.falsifier`, `gaps.impact`, `candidates` + PEV-C verdicts, settled `decisions`, `lineage.rerunCount`, and `feedback_notes`
- **THEN** the `against` section flags `critical` + `open` conditions blocking `adopt`, shows `crux.status`, `crux.falsifier`, `gaps.impact`, and candidate PEV-C summaries, and the `decision` section displays the 4-tier `userQuestions` + `DECISIONS.md` ledger receipt, `rerun` lineage hint, and collapsible non-authoritative feedback notes

#### Scenario: In-place composerSeat coordination reveals pending question panels and respects action freezes

- **WHEN** a live session has an active `userQuestions` `callId` or a writable draft fix action under healthy vs `sync_stale`/`disconnected` state
- **THEN** clicking the reveal trigger invokes optional `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` without switching away from `DecisionView`, draft CTAs fill `inputActions.setDraft(...)` with inline confirmation, and action controls disable when `!situation.canAct`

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
