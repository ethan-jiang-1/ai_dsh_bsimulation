## MODIFIED Requirements

### Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout

The client SHALL brand sidebar and hero bilingually without editing `vendor/dsh` or `document.title`, use DSH primitives with fallback, purify host chrome via token-only CSS (`--dsw-*` + `color-mix()`, zero hex), keep 390px overflow-free layout with uncrushed `SurfaceHeader` `.bsim-tag` and readable subtitle wraps, expose `aria-expanded` and `data-bsim-*` locators, and dismiss popovers on `Escape` or outside click.

#### Scenario: Native primitives, narrow 390px layout, aria-expanded, and popover dismissal

- **WHEN** the cockpit renders in a narrow split pane or 390px viewport, opens a floating popover, or toggles collapsible ask options
- **THEN** controls use DSH primitives with fallback, semantic CSS rules purify developer/telemetry chrome without `:nth-child`/hex/CJK literals or breaking non-BizSim sessions, `SurfaceHeader` `.bsim-tag` keeps `flex-shrink: 0` without crushing, mobile `Cases` detail headers keep breathing padding, hero subtitles avoid mid-word splits, readable copy maintains WCAG AA contrast via `--dsw-*` + `color-mix()` tokens, layout stays overflow-free without overlapping docks, toggles expose `aria-expanded`, and `Escape` or outside clicks close popovers

#### Scenario: Blank-session hero renders BizSim bilingual headline and hides host preview copy

- **WHEN** the client mounts in DSH's blank-session hero state in `zh` or `en` and later disposes
- **THEN** the native hero brand shows the mark, 商业推演工作台 / Business Simulation and BizSim badge without duplicate host copy; disposal restores host content and styles

#### Scenario: Brand and guide remain discoverable

- **WHEN** the sidebar expands, collapses or becomes inaccessible on a narrow startup screen without a session
- **THEN** the expanded brand reads 商业推演 · BizSim in Chinese and BizSim in English on one line, the collapsed brand shows only its mark, and the guide above Settings has an accessible icon when collapsed and a visible text entry when the sidebar is hidden
- **AND** only a first visit with confirmed zero cases gets a quiet dot; viewing the guide or example or having cases removes emphasis, not access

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

### Requirement: Client tracks sync freshness, watches case state files, and derives uniform three-axis situations

The store SHALL keep prior projections under `syncStale: true` (freezing actions), evict on `no-run`, observe `connection`/`userQuestions` via `ctx.get(...)`, and derive `(stage, owner, fault)` via `deriveCaseSituation()`. Terminal runs SHALL suppress `compatible_drift`, and `blocked` SHALL outrank `compatible_drift` (`incompatible` stays flagged). Auto-binding SHALL track `idle | binding | bound | failed` and recover on reconnect.

#### Scenario: Sync freshness freezes stale actions, clears no-run caches, and synchronizes all slots via deriveCaseSituation

- **WHEN** a projection fetch transiently fails (`syncStale: true`), returns explicit `no-run`, DSH disconnects (`disconnected`), `userQuestions` updates, a terminal run or live `blocked` run carries `compatible_drift`, or middle-state files (`state.json`, `decisions/DECISIONS.md`, `human/FEEDBACK.md`, `research/plan.json`, `candidates/*`) change
- **THEN** `store.ts` preserves prior data under `syncStale` with frozen actions until recovery, evicts cache on `no-run`, refreshes via expanded watches and fingerprints, terminal runs suppress `compatible_drift` (fault `none`), live `blocked` runs report `blocked` with `owner: 'human'` ahead of `compatible_drift`, `incompatible` runs still report `pack_drift`, and `deriveCaseSituation()` drives uniform cues across Header Chip, Input Dock, CaseCard, Brief, and DecisionView

#### Scenario: Auto-binding distinguishes blank intake from failed reconnect and recovers on reconnect

- **WHEN** a blank session has no matched case versus a matched session hitting 3 consecutive bind failures followed by `connection` flipping `false -> true`, or rendering a `blocked` / `legacy` projection
- **THEN** blank intake remains `idle` with zero error banner, repeated failures enter `failed` with bilingual re-link and `Cases` controls, reconnect automatically resets retries and rebinds, and `blocked` or `legacy` projections hide `<AskOptions>`
