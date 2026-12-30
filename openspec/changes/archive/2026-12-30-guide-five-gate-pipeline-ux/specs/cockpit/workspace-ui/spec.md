## MODIFIED Requirements

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL keep the native composer, workspace, pace, shortcuts, locale sync, intake cards, and folder receipt, declining `conversation.input.placeholder` outside blank Lead runs. `registration.tsx` SHALL register root `SlotFactory` `'bizsim.studio.lab.host'` (`what-if` only), omit root `settings.section`, keep Settings slim, and render `GuidePage` as a data-driven five-gate simulation pipeline anatomy over bundled exploratory BP specimens.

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
