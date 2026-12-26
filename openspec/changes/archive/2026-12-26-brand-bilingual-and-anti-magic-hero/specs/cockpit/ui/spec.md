## MODIFIED Requirements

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

- **WHEN** the third card opens the result directly or the user navigates from the guide and returns, including with attachments or a blocked composer
- **THEN** a labelled worked result remains readable without a sample case or simulated controls, and preview never fills or submits input, invokes a model, creates a session or case, writes workspace data or adds history
- **AND** the original session, draft and attachments remain intact; unavailable navigation gives a localized notice without changing the conversation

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
