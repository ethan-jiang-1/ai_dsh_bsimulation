# Proposal: run-settings-surface

## Why

The card [2026-11-12-run-settings](../../../../_backlog/issues/2026-11-12-run-settings.md)
asks for a setting the human can see and change: pace (auto / fast / medium /
slow / custom), evidence and delivery, in the right sidebar, opened from the
composer, with no language selector and zh + en copy. `run-start-at-h0` made the
Lead create the case at H0; this change gives that H0 a visible setting surface
and a persisted value the Lead reads.

## What Changes

- A new right-sidebar page `推演设置` / `Run settings` with three groups: pace
  (`自动 / 快 / 中速 / 慢 / 自定义`), evidence, delivery. Each is a smart default
  plus options plus a free-text path; no language control.
- A composer button `设置` opens that page (`sidebarRight.openTab`), not a popup.
- The page reads/writes `<workspace>/runs/_run-settings.json` through a bounded
  host route; no run file is written, no state field is added.
- All copy is in the typed zh + en dictionaries; the page has no hard-coded CJK.
- The `start` skill reads the file: explicit pace → that `run_type`; `auto` →
  derived; custom → mapped and echoed at H0.
- The old `新建推演` form tab stays as a legacy path; retiring it is a follow-up
  card. The new session + pasted BP path is the `start` skill.
- 明确不做：removing the legacy `新建推演` form tab (follow-up card); a per-case
  settings override; a cross-case profile; changing settings after H0; a method
  family catalog.

## Capabilities

### New Capabilities

- none: `cockpit` owns the page, the button, the route and the copy.

### Modified Capabilities

- `cockpit`: add the run-settings page and the composer entry.

## Impact

- Owner files: `src/cockpit/routes.mjs`, `src/lib/run-settings.mjs` (new),
  `src/client/parts/10-dictionaries-zh.js`, `11-dictionaries-en.js`,
  `54-surfaces-settings.js` (new), `60-registration.js`,
  `presets/lead/skills/start/SKILL.md`, `docs/design/40-cockpit.md`.
- Compatibility: the route is additive; the old form route stays for CLI/tests.
- Acceptance: `pnpm test`, `pnpm verify:fast`; a host route test; the client
  contract test for zh/en key parity and no CJK outside zh.

## Decomposition

- source_issue: `2026-11-12-run-settings`
- change_count: N
- this_change: 3/3
- carried_issues: none
- why_this_many: The card has three boundaries: the posture contract (archived),
  the creation order (archived), and this surface.
- not_split_because: Not by file. Page, route, copy and the skill read are one
  behavior: a persisted setting the human can see and the Lead can consume.
- landing_order: `run-posture-contract` (archived) → `run-start-at-h0` (archived)
  → `run-settings-surface`

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: Where does the human set the pace/evidence/delivery, and how
  does the Lead read it without a popup or a second store?
- adjacent contracts: `run-protocol` H0 creation (archived); the start skill.
- evidence seam: a host route test + the client key-parity contract.
- not in scope: per-case override, cross-case profile, method catalog.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `<workspace>/runs/_run-settings.json` (run-set meta)
- discovery entry: `docs/design/40-cockpit.md`
- earliest capture layer: the right-sidebar page, before H0
