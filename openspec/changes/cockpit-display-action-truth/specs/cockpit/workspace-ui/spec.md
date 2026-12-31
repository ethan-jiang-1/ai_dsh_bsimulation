# Spec Delta

## MODIFIED Requirements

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
