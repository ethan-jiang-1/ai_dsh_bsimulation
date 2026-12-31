# cockpit/workspace-ui Specification

## Purpose

Define BizSim browser client lifecycle (`{ apply, inject }`), DSH primitives/brand/responsive shell, key-complete bilingual dictionary, left-sidebar `Cases` hub, session binding/viewer retirement/unified new-case entry, sync freshness and uniform three-axis situation engine, and blank Lead Quickstart/guide/specimen entry. Strictly read-only toward case artifacts; excludes live execution views (`cockpit/live-ui`), Decision Desk/sandboxes (`cockpit/decision-ui`), and HTTP projections (`cockpit/projection`).

## Requirements

### Requirement: Client plugin activates safely on strict Cordis contexts and cleans up on dispose

The client plugin bundle SHALL export only `apply` and `inject`, activate cleanly on a strict Cordis `Context` proxy without reading un-injected service properties before they are provided, and reset all module-level projection/settings caches when the plugin fiber disposes.

#### Scenario: Strict Cordis proxy activation and fiber dispose reset

- **WHEN** `apply` runs on a strict Cordis proxy before optional services mount and later the plugin fiber disposes
- **THEN** activation succeeds without throwing, exports contain only `{ apply, inject }`, and dispose clears module caches

### Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout

The client SHALL brand sidebar and hero bilingually without editing `vendor/dsh` or `document.title`, use DSH primitives with fallback, purify host chrome via token-only CSS (`--dsw-*` + `color-mix()`, zero hex), keep 390px overflow-free layout with uncrushed `SurfaceHeader` `.bsim-tag` and readable subtitle wraps, expose `aria-expanded` and `data-bsim-*` locators, and dismiss popovers on `Escape` or outside click.

#### Scenario: Native primitives, narrow 390px layout, aria-expanded, and popover dismissal

- **WHEN** the cockpit renders in a narrow split pane or 390px viewport, opens a floating popover, or toggles collapsible ask options
- **THEN** controls use DSH primitives with fallback, semantic CSS rules purify developer/telemetry chrome without `:nth-child`/hex/CJK literals or breaking non-BizSim sessions, `SurfaceHeader` `.bsim-tag` keeps `flex-shrink: 0` without crushing, mobile `Cases` detail headers keep breathing padding, hero subtitles avoid mid-word splits, readable copy maintains WCAG AA contrast via `--dsw-*` + `color-mix()` tokens, layout stays overflow-free without overlapping docks, toggles expose `aria-expanded`, and `Escape` or outside clicks close popovers

#### Scenario: Blank-session hero renders BizSim bilingual headline and hides host preview copy

- **WHEN** the client mounts in DSH's blank-session hero state in `zh` or `en` and later disposes
- **THEN** the native hero brand shows the mark, 商业计划推演 / Business Plan Simulation and BizSim badge with a single BP-anchored route subtitle without duplicate host copy; disposal restores host content and styles

#### Scenario: Brand and guide remain discoverable

- **WHEN** the sidebar expands, collapses or becomes inaccessible on a narrow startup screen without a session
- **THEN** the expanded brand reads 商业推演 · BizSim in Chinese and BizSim in English on one line, the collapsed brand shows only its mark, and the guide above Settings has an accessible icon when collapsed and a visible text entry when the sidebar is hidden
- **AND** only a first visit with confirmed zero cases gets a quiet dot; viewing the guide or example or having cases removes emphasis, not access

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing string in the cockpit client bundle SHALL come from the bilingual `bizsim` dictionary in both `zh` and `en` with identical key sets, zero CJK literals outside `zh`, and zero engineering jargon, patronizing labels, commercial taboos, or flippant colloquialisms. Each rendered sentence SHALL be a single template with placeholders, and relative timestamps SHALL match the resolved copy locale (`zh`/`en`).

#### Scenario: Dictionary parity and zero literal CJK outside zh dictionary

- **WHEN** the cockpit client bundle and dictionaries are audited
- **THEN** every static dictionary key resolves in both `zh` and `en`, no CJK literal exists outside the `zh` dictionary, and the full `zh` dictionary avoids patronizing labels, commercial taboos (such as death/autopsy metaphors), flippant colloquialisms, and internal design jargon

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

The `Cases` hub SHALL group cases read-only by manager action, highlight only the active bound run, attribute unreadable `DECISIONS.md` and `state.json` on every run, preview by run path with `Escape` dismissal, declutter normal `CaseCard` items to four cues while giving `superseded` rows a neutral badge (no pending tags) and disambiguating duplicate titles with a slug, and present a zero-jargon empty state.

#### Scenario: Cases hub groups cases, distinguishes unreadable files, and previews by run path

- **WHEN** `Cases` displays active/needs-you/closed cases, an unreadable `DECISIONS.md` vs `state.json`, a missing/stale `sessionId` preview, or keyboard `Escape`
- **THEN** cases group by manager action, unreadable files attribute the exact failing artifact for every run (not only when a pending ask reads it), previews load by run path, and `Escape` dismisses the preview regardless of focus

#### Scenario: Cases empty state centers starting a commercial simulation with folder selection secondary

- **WHEN** `Cases` renders with zero cases across registered workspaces
- **THEN** the empty state speaks in commercial terms, offers the primary action to start the first simulation, and tucks local project-folder picking inside a secondary disclosure while still handling picker cancellation and timeout recovery

#### Scenario: Four-cue CaseCard declutter hides single-workspace and healthy linked noise while preserving stale attribution

- **WHEN** `Cases` renders live linked, stale, superseded, duplicate-titled, and unreadable cases across one versus multiple workspaces
- **THEN** normal cards surface only the commercial question (with slug on `title`, plus a quiet visible slug only when another visible row shares the same question), recommendation/attention/current/superseded badges (suppressing pending tags on superseded rows, and showing `stale`/`unlinked` only when abnormal), phase + relative time, and one `Open` action, hiding the workspace pill on single-workspace setups and hiding `cases.linked` on healthy cards

#### Scenario: Unreadable artifact hint matches the disabled action

- **WHEN** a case has an artifact-level read error and the Cases card disables Open
- **THEN** the visible hint says the case cannot be opened until repaired and does not promise remaining read-only content

### Requirement: Case session binding, viewer retirement, and new-case entry stay isolated

The client SHALL offer one unified new-case entry — a new session plus a pasted BP (with no retired `新建推演` / `New simulation` create form) — and bind workspace sessions to new empty runs through `bsim`. Opening a case SHALL reuse a live non-blank linked session or open a transient read-only viewer, retiring prior blank viewers without disturbing owners or reusing run-bound blank viewers on "New session". Case actions SHALL fall back to HTTP status on non-JSON error responses.

#### Scenario: One new-case entry, transient viewer retirement, and non-JSON error fallback

- **WHEN** a user clicks a case in `Cases`, starts a New session after a viewer open, or receives a non-JSON error response
- **THEN** live non-blank linked sessions are reused, prior blank viewers are retired cleanly, no create-form screen exists, and non-JSON errors fall back to the HTTP status

### Requirement: Client tracks sync freshness, watches case state files, and derives uniform three-axis situations

The store SHALL keep prior projections under `syncStale: true` (freezing actions), evict on `no-run`, observe `connection`/`userQuestions` via `ctx.get(...)`, and derive `(stage, owner, fault)` via `deriveCaseSituation()`. Terminal runs SHALL suppress `compatible_drift`, and `blocked` SHALL outrank `compatible_drift` (`incompatible` stays flagged). Auto-binding SHALL track `idle | binding | bound | failed` and recover on reconnect.

#### Scenario: Sync freshness freezes stale actions, clears no-run caches, and synchronizes all slots via deriveCaseSituation

- **WHEN** a projection fetch transiently fails (`syncStale: true`), returns explicit `no-run`, DSH disconnects (`disconnected`), `userQuestions` updates, a terminal run or live `blocked` run carries `compatible_drift`, or middle-state files (`state.json`, `decisions/DECISIONS.md`, `human/FEEDBACK.md`, `research/plan.json`, `candidates/*`) change
- **THEN** `store.ts` preserves prior data under `syncStale` with frozen actions until recovery, evicts cache on `no-run`, refreshes via expanded watches and fingerprints, terminal runs suppress `compatible_drift` (fault `none`), live `blocked` runs report `blocked` with `owner: 'human'` ahead of `compatible_drift`, `incompatible` runs still report `pack_drift`, and `deriveCaseSituation()` drives uniform cues across Header Chip, Input Dock, CaseCard, Brief, and DecisionView

#### Scenario: Auto-binding distinguishes blank intake from failed reconnect and recovers on reconnect

- **WHEN** a blank session has no matched case versus a matched session hitting 3 consecutive bind failures followed by `connection` flipping `false -> true`, or rendering a `blocked` / `legacy` projection
- **THEN** blank intake remains `idle` with zero error banner, repeated failures enter `failed` with bilingual re-link and `Cases` controls, reconnect automatically resets retries and rebinds, and `blocked` or `legacy` projections hide `<AskOptions>`

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL keep the native composer, workspace, pace, shortcuts, locale sync, slim intake cards, draft-recovery cue, and folder receipt, declining `conversation.input.placeholder` outside blank Lead runs. `registration.tsx` SHALL register root `SlotFactory` `'bizsim.studio.lab.host'` (`what-if` only), omit root `settings.section`, keep Settings slim, and render `GuidePage` as a data-driven five-gate simulation pipeline anatomy over bundled exploratory BP specimens.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens in empty state, activates the idea card, or holds a non-resume text draft without attachments, versus a non-Lead, non-blank, case-bound, or read-only viewer session
- **THEN** the intake dock and `conversation.input.placeholder` slot match only blank Lead sessions without a bound case (declining via `null` otherwise); empty state renders three slim mutually exclusive BP-anchored cards without a redundant heading row, second roadmap row, or duplicate single-file footer row; clicking the idea card switches placeholder guidance and focuses the composer without calling `setDraft` or submitting; and a non-resume text draft without attachments explicitly clarifies that an unsent draft is hiding the start cards alongside a single explicit Clear-draft action (`setDraft('')` and `persistDraft?.()`) while leaving folder import to `conversation.input.left` and guide access to `HeroOptionsEntry`

#### Scenario: Folder import action copies external folder into workspace inbox and inserts relative path

- **WHEN** a user activates the folder-import action on a blank Lead session and picks an external directory
- **THEN** the client invokes DSH `uiWorkspace.pickDirectory()`, posts to `/bizsim/intake/import`, displays the converted/scanned/skipped summary, and inserts only the workspace-relative manifest path into the native composer draft without auto-sending

#### Scenario: UX v7 micro-cards, 1-click demo, Hero options, mutual exclusion, and headless locale sync behave cleanly

- **WHEN** a blank Lead opens in either language at 390×820 or 1280×800 with zero or more cases (including cases needing human action)
- **THEN** folder, idea and example cards remain beside the native composer without overflowing 390×820 or 1280×800; workspace, guide link, pace and existing case count (including pending-human count when `needsYouCount > 0`) remain reachable in `HeroOptionsEntry` without adding an extra banner row
- **AND** locale changes still sync to `_run-settings.json` with blank-session settings hidden, redundant folder action hidden during empty intake and calm default workspace guidance

#### Scenario: Inspect assumptions without starting a run

- **WHEN** the user opens the guide from the footer or hero link
- **THEN** `GuidePage` renders a single five-gate pipeline rail (`data-guide-pipeline="true"`, `data-guide-gate="1..5"`) covering Basis freeze, What-If causal engine, isolated red-team pre-mortem, unaveraged multi-seat panel, and traceable human decision brief, plus one-click exploratory BP specimen pills (`data-guide-specimen`) with keyboard `ArrowLeft`/`ArrowRight` navigation and an explicit return-to-chat CTA
- **AND** each gate contrasts plain-language guardrails against real read-only specimen artifacts projected from `/bizsim/projection?specimen=<id>` and `detail=studio` (zero hardcoded coffee-shop copy, zero static fake-slider SVG diagrams, zero technical jargon, and pure `--dsw-*` + `color-mix()` tokens with zero `#hex`)

#### Scenario: Read-only result and safe return

- **WHEN** the third Quickstart card opens `guide.preview(id)` directly, or the user switches across the bundled exploratory BP specimens (`bp-hardtech-mfg`, `bp-ai-saas-launch`, `bp-chain-expansion`, or any additional catalog specimen) and walks Gates 1–5 before returning via CTA or `Escape` (including with attachments or a blocked composer)
- **THEN** `guide.preview(id)` lands directly on Gate 2 mounting the real interactive `WhatIfCausalLab` through root `SlotFactory` `'bizsim.studio.lab.host'` without a `SessionProvider`; Gate 1 displays real 3-color basis items and freeze digest; Gate 3 displays real red-team failure modes, kill criteria, sensitivity ranking, and in-memory stress recomputation; Gate 4 displays real unaveraged panel verdicts and missing gaps; and Gate 5 displays clickable provenance chains, read-only human decision options, and an optional expandable full read-only dossier — all without writing drafts, invoking a model, creating a session or case, or listing the specimen in `Cases`
- **AND** if a specimen is missing, invalid, or offline, the view shows an honest fallback notice with the static five-gate walkthrough and zero `<input>` sliders, and returning leaves the original session, draft, and attachments intact

#### Scenario: Folder import readability receipt distinguishes clean imports from blind spots without dead raw links

- **WHEN** a folder import completes in `zh` or `en` with a clean summary versus `rawOnly`, `scannedPdf`, `skipped`, `bpTruncated`, or partial file notices
- **THEN** clean imports show `bsim-intake-cue--ready` with the all-clear confirmation and no warning drawer, while imports with gaps show `bsim-intake-cue--warn`, categorized counts, and an expandable `<details>` list naming affected files and localized notices without rendering any `input/materials/raw/` link

#### Scenario: UX v10 Guide showcase, SlotFactory host, and bilingual engine settings stay read-only and root-safe

- **WHEN** the user opens `GuidePage` (without a `SessionProvider`) or opens `SettingsTab` / `SettingsEntry`
- **THEN** `bizsim.studio.lab.host` mounts as one root `SlotFactory` declaring keyed `bizsim.studio.lab` with sole entry `'what-if'` and zero root `settings.section`, `GuidePage` renders the five-gate pipeline without mutating drafts or `Cases`, and `SettingsTab`/`SettingsEntry` remain slim with `pace`, `evidence`, and `output` only (no 5-engine selector or `formulaCount` badges)

#### Scenario: Guide quantity and clean-link display stays truthful

- **WHEN** GuidePage Gate 1 or Gate 2 renders specimen basis values or causal sensitivity swings, or Gate 5 renders the clean one-pager link
- **THEN** Gate 2 formats each sensitivity swing with the summary KPI unit, ratio levers do not produce an unscaled percentage, compound units keep their qualifiers, Gate 1 uses the same readable formatting, and the clean link includes `format=clean`
