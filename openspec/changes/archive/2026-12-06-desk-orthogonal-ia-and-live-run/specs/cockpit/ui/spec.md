## MODIFIED Requirements

### Requirement: Unified right-sidebar tab is read-only, discoverable, and session-local

The client SHALL mount one unified, read-only, session-local right-sidebar tab (`Brief | Process` primary tabs without a ghost `decision` branch; `settings` reachable only as an explicit secondary view with a back-to-brief bar), register its additive guide card at `order: 5`, tolerate `null` settings or readiness, integrate commands/shortcuts, hide composer `SettingsEntry` on blank and case-bound sessions, and perform one-shot auto-open only after surface adoption.

#### Scenario: Unified tab stays read-only, tolerates null payloads, and waits for surface adoption

- **WHEN** the right-sidebar tab opens with `null` settings/readiness, receives a pending HITL ask, or auto-opens from Cases
- **THEN** it renders read-only with strictly 2 primary segmented tabs (`brief | process`), maps legacy `decision` navigation back to `brief`, shows a back-to-brief bar when `settings` is explicitly opened, names the next HITL ask, registers the additive guide at `order: 5`, hides `SettingsEntry` when a session is bound to an active case, and consumes its one-shot auto-open token only after surface adoption

### Requirement: Decision view and brief surface present evidence, countercase, and HITL cues

The client SHALL register one session-local Decision view rendering the executive brief, derived reliability line, countercase, open gaps, and next step. Unreadable briefs SHALL be explicitly named; currency `$` signs SHALL stay intact; active in-progress `not_ready` runs SHALL render a live progress card with phase steps, folded technical fields, and a chat CTA; and pending H1/H2 asks SHALL highlight decision sections.

#### Scenario: Brief surface preserves currency signs, explains human gaps, and highlights pending H1/H2

- **WHEN** the Decision view or right-sidebar Brief renders a ready brief with currency `$` amounts, an unreadable brief, an active in-progress `not_ready` brief, or a pending H1/H2 ask
- **THEN** currency `$` signs stay intact, unreadable briefs are named explicitly, active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, draft CTA, and folded technical details, and pending H1/H2 asks highlight decision sections

### Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout

The client SHALL brand the sidebar and blank-session hero bilingually without editing `vendor/dsh` or owning `document.title`, delegate controls to DSH primitives with fallback, purify residual developer/telemetry host chrome via token-only semantic CSS, keep 390px overflow-free layout, expose `aria-expanded`, and dismiss popovers on `Escape` or outside click.

#### Scenario: Native primitives, narrow 390px layout, aria-expanded, and popover dismissal

- **WHEN** the cockpit renders in a narrow split pane or 390px viewport, opens a floating popover, or toggles collapsible ask options
- **THEN** controls use DSH primitives with fallback, semantic CSS rules purify developer/telemetry chrome without `:nth-child`/hex/CJK literals or breaking non-BizSim sessions, layout stays overflow-free without overlapping docks, toggles expose `aria-expanded`, and `Escape` or outside clicks close popovers

#### Scenario: Blank-session hero renders BizSim bilingual headline and hides host preview copy

- **WHEN** the client mounts in DSH's blank-session hero state in `zh` or `en` and later disposes
- **THEN** the `conversation.hero.brand.mark` slot renders the BizSim mark and localized `hero.headline` + `hero.badge` copy (`商业推演工作台` / `Business Simulation` and `BizSim`), hides the host's adjacent default `.titleGroup` via `[data-slot="conversation.hero.brand.mark"]` CSS without touching `vendor/dsh`, and cleanly removes its stylesheet and slot entry upon `dispose()`

### Requirement: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions

Ambient conversation perception slots (session row marks, 3-item header chip popover, commercial single-line progress/handoff docks, deduplicated deliverable turn cards) SHALL render read-only BizSim status preferring business question summaries, subscribe reactively to the passive projection cache, render turn cards only on the latest turn, show a calm read-only handoff banner (`<= 2` actions) on blank historical case viewers, and return `null` on non-BizSim sessions.

#### Scenario: Ambient slots update reactively, hide earlier turn cards, and stay silent off-BizSim

- **WHEN** passive projection populates after mount, a later turn mounts in a session, `SessionHeaderChip` opens, or a non-BizSim session is open
- **THEN** session row marks re-render reactively, `SessionHeaderChip` popover offers strictly 3 orthogonal items (`brief`, `process`, `settings`), earlier deliverable turn cards hide cleanly (and the active card marks `.bsim-turn-card-final` for native `ui-deliverables` deduplication), and non-BizSim sessions render nothing

#### Scenario: Blank historical case viewer shows read-only handoff banner instead of active progress steps

- **WHEN** a blank session is bound to an existing case (such as opening a case from `Cases` in read-only viewer mode)
- **THEN** the dock renders a calm read-only handoff banner with at most 2 actions (open brief or resume pending HITL, plus start a new Lead simulation) rather than active-run step pills or broken sidebar studio buttons
