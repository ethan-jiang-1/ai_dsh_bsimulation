## MODIFIED Requirements

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL keep the native composer, workspace, pace, shortcuts, locale sync, intake cards, and folder receipt, declining `conversation.input.placeholder` outside blank Lead runs. `registration.tsx` SHALL register root `SlotFactory` `'bizsim.studio.lab.host'` (`what-if` only), omit root `settings.section`, keep Settings slim, and extend `GuidePage` with a causal SVG diagram, 3 exploratory BP demos, and 3 usage tip cards.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens versus a non-Lead, non-blank, case-bound, or read-only viewer session
- **THEN** the intake dock and `conversation.input.placeholder` slot match only blank Lead sessions without a bound case (declining via `null` otherwise), communicate single-BP formats (`Word/PDF/PPT/MD/TXT`) vs multi-file folder import without engineering jargon, adapt cues to draft/Excel/inbox/default-workspace states without auto-sending, and clicking the idea-only card switches the session's placeholder guidance and active cue without calling `setDraft` or submitting

#### Scenario: Folder import action copies external folder into workspace inbox and inserts relative path

- **WHEN** a user activates the folder-import action on a blank Lead session and picks an external directory
- **THEN** the client invokes DSH `uiWorkspace.pickDirectory()`, posts to `/bizsim/intake/import`, displays the converted/scanned/skipped summary, and inserts only the workspace-relative manifest path into the native composer draft without auto-sending

#### Scenario: UX v7 micro-cards, 1-click demo, Hero options, mutual exclusion, and headless locale sync behave cleanly

- **WHEN** a blank Lead opens in either language at 390×820 or 1280×800 with zero or more cases
- **THEN** folder, idea and example cards remain beside the native intake guidance; workspace, guide link, pace and any existing case count remain reachable without adding a method panel to the desk
- **AND** locale changes still sync to `_run-settings.json` with blank-session settings hidden, redundant folder action hidden during intake and calm default workspace guidance

#### Scenario: Inspect assumptions without starting a run

- **WHEN** the user opens the guide from the footer or text link
- **THEN** a separate page opens with a pure `--dsw-*` SVG causal flow diagram, keyboard access to evidence, calculation, dissent and owner decision, three desktop columns stacking on narrow screens, and three plain-language usage tip cards reusing `.bsim-guide-method-grid`
- **AND** the exploratory BP walkthrough distinguishes missing evidence from assumptions without hardcoded coffee-shop copy, technical jargon, or `#hex` colors

#### Scenario: Read-only result and safe return

- **WHEN** the third card opens the example result directly or the user navigates from the guide across the 3 exploratory BP demos and returns, including with attachments or a blocked composer
- **THEN** the view fetches the selected bundled exploratory BP specimen (`bp-chain-expansion`, `bp-ai-saas-launch`, or `bp-hardtech-mfg`) projection and studio model to mount the native read-only Decision Desk dossier and full-width `WhatIfLab` v2 without writing drafts, invoking a model, creating a session or case, or listing the specimen in `Cases`
- **AND** if the specimen is missing, invalid, or lacks valid drivers, the view falls back honestly to the static worked walkthrough with zero `<input>` sliders, and the original session, draft, and attachments remain intact

#### Scenario: Folder import readability receipt distinguishes clean imports from blind spots without dead raw links

- **WHEN** a folder import completes in `zh` or `en` with a clean summary versus `rawOnly`, `scannedPdf`, `skipped`, `bpTruncated`, or partial file notices
- **THEN** clean imports show `bsim-intake-cue--ready` with the all-clear confirmation and no warning drawer, while imports with gaps show `bsim-intake-cue--warn`, categorized counts, and an expandable `<details>` list naming affected files and localized notices without rendering any `input/materials/raw/` link

#### Scenario: UX v10 Guide showcase, SlotFactory host, and bilingual engine settings stay read-only and root-safe

- **WHEN** the user opens `GuidePage` (without a `SessionProvider`) to switch across the 3 exploratory BP live demos, or opens `SettingsTab` / `SettingsEntry`
- **THEN** `bizsim.studio.lab.host` mounts as one root `SlotFactory` declaring keyed `bizsim.studio.lab` with sole entry `'what-if'` and zero root `settings.section`, `GuidePage` displays the causal SVG flow diagram, 3 dynamic exploratory BP demo tabs (zero coffee-shop copy), and 3 usage tip cards without mutating drafts or `Cases`, and `SettingsTab`/`SettingsEntry` remain slim with `pace`, `evidence`, and `output` only (no 5-engine selector or `formulaCount` badges)
