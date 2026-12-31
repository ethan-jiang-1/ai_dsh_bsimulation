## MODIFIED Requirements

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
