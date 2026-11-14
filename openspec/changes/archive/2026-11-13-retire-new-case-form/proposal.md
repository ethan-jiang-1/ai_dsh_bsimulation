# Proposal: retire-new-case-form

## Why

The card [2026-11-12-retire-new-case-form](../../../../_backlog/issues/2026-11-12-retire-new-case-form.md)
records the duplicate entry left after `run-start-at-h0`: the old `新建推演` form tab
(and the Cases inline form) still creates a case before H0 via
`/bizsim/cases/new`, while the new path is a new session + pasted BP + `start`
skill. Two entries mean two rule sets and a second way to violate "no case before
H0".

## What Changes

- Remove the `bizsim-new` right-sidebar page and the Cases inline form/CTA from
  the client; the entry is a new session plus a pasted BP.
- Cases empty state carries one sentence: start a new session and paste the BP.
- The `POST /bizsim/cases/new` route remains for CLI/tests and emergency use; the
  product UI no longer exposes it.
- Remove the two obsolete cockpit requirements that described the form (task
  statement, blocked submission) and modify the one-entry requirement.
- 明确不做：delete the route; change the `start` skill or the H0 flow; remove the
  `new.*` dictionary keys (kept for old sessions/docs).

## Capabilities

### New Capabilities

- none: `cockpit` owns the entry.

### Modified Capabilities

- `cockpit`: one entry (session + BP), no form page; two form requirements
  removed.

## Impact

- Owner files: `src/client/parts/60-registration.js`,
  `src/client/parts/51-surfaces-cases.js`, `10/11-dictionaries`,
  `tests/contracts/cockpit-client.test.mjs`, `cockpit-surface.test.mjs`,
  `docs/spec-trace.md`.
- Compatibility: the route stays; old sessions keep working; no state change.
- Acceptance: `pnpm test`, `pnpm verify:fast`; a live Cases empty state zh/en.

## Decomposition

- source_issue: `2026-11-12-retire-new-case-form`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: One cockpit surface behavior: remove the second entry and point
  the empty state at the new one.
- not_split_because: Not by file; tab, CTA, inline form and empty-state copy are
  one entry question. The route is retained, not a second behavior.
- landing_order: `retire-new-case-form`

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: How does a user start a run when the only entry is a session
  plus a BP?
- adjacent contracts: `run-start-at-h0` (archived; H0 creation), the route kept
  for CLI/tests.
- evidence seam: client contract tests + a live Cases empty state.
- not in scope: the route, the `start` skill, `new.*` key removal.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the client entry (Cases empty state + right-sidebar pages)
- discovery entry: `docs/design/40-cockpit.md`
- earliest capture layer: the Cases surface
