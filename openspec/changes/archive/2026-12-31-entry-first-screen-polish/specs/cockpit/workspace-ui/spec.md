## MODIFIED Requirements

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing string in the cockpit client bundle SHALL come from the bilingual `bizsim` dictionary in both `zh` and `en` with identical key sets, zero CJK literals outside `zh`, and zero engineering jargon or patronizing labels. Each rendered sentence SHALL be a single template with placeholders, and relative timestamps SHALL match the resolved copy locale (`zh`/`en`).

#### Scenario: Dictionary parity and zero literal CJK outside zh dictionary

- **WHEN** the cockpit client bundle and dictionaries are audited
- **THEN** every static dictionary key resolves in both `zh` and `en`, no CJK literal exists outside the `zh` dictionary, and user-facing intake/guide copy avoids patronizing labels or internal design jargon

#### Scenario: Commercial vocabulary purification and hover audit tooltips

- **WHEN** the cockpit surfaces render tabs, document links, Decision Desk audit counts, What-If KPIs, expert artifact buttons, settings, and read-only viewer notices in `zh` and `en`
- **THEN** commercial labels replace internal jargon (`tab.guide` as `Decision Brief` / `商业决策简报`, `view.decision` as `Decision Desk` / `决策台`, `brief.final`, evidence docs, `view.instrument`, `studio.criteriaTitle`, `studio.whatIf*`, `D-ID`/`DEC`, `cases.newSession`, `H0`/`PEV-*`, expert artifact buttons, settings/readonly copy) while raw paths or formula IDs stay inspectable via `title` tooltips

#### Scenario: A rendered sentence is one template and the clock matches its language

- **WHEN** a count, a dissent label, a PEV summary, a reliability clause, a
  readiness badge, a document action, or a relative timestamp renders in `zh`,
  `en`, or a host locale the dictionaries do not ship
- **THEN** the sentence keeps its classifier/word order in both languages, and
  the timestamp uses the same locale as the copy around it

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL keep the native composer, workspace, pace, shortcuts, locale sync, slim intake cards, draft-recovery cue, and folder receipt, declining `conversation.input.placeholder` outside blank Lead runs. `registration.tsx` SHALL register root `SlotFactory` `'bizsim.studio.lab.host'` (`what-if` only), omit root `settings.section`, keep Settings slim, and render `GuidePage` as a data-driven five-gate simulation pipeline anatomy over bundled exploratory BP specimens.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens in empty state, activates the idea card, or holds a non-resume text draft without attachments, versus a non-Lead, non-blank, case-bound, or read-only viewer session
- **THEN** the intake dock and `conversation.input.placeholder` slot match only blank Lead sessions without a bound case (declining via `null` otherwise); empty state renders three slim mutually exclusive cards without a redundant heading row, second roadmap row, or duplicate single-file footer row; clicking the idea card switches placeholder guidance and focuses the composer without calling `setDraft` or submitting; and a non-resume text draft without attachments displays a neutral expectation cue with a single explicit Clear-draft action (`setDraft('')` and `persistDraft?.()`) while leaving folder import to `conversation.input.left` and guide access to `HeroOptionsEntry`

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
