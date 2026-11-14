# Proposal: run-start-at-h0

## Why

The card [2026-11-12-run-settings](../../../../_backlog/issues/2026-11-12-run-settings.md)
requires BP to enter through the conversation and the case to be created only
after H0 confirms the question and the resolved pace. Today the client creates
the case from a form before H0 (and before the BP is read), so "auto" cannot be
resolved and a stop at H0 leaves a case behind.

`run-posture-contract` (archived 2026-11-12) gave the frame a machine-readable
posture. This change gives it a creation order: the Lead creates the case at H0
from the BP it just read, and the client binds the run by the session id it
recorded. D119 approves the structured binding.

## What Changes

- At H0 confirm, the Lead creates the case with `bsim init` using the BP it read,
  the confirmed decision question, and the resolved `run_type` (auto → the
  family/pace it proposed), then records the creating session with
  `bsim session --id "$DSH_SESSION_ID"`.
- No case directory exists before the H0 confirm; a stop leaves nothing.
- The client binds a run created by its own session: it reads the bounded
  `/bizsim/cases` response for a run whose `state.session_id` equals the current
  session and that is not yet bound, then calls `/bizsim/session/enter`. It never
  scans a runs root and never parses option labels.
- The client "new simulation" form is retired from the entry by the next change
  (`run-settings-surface`); this change only stops the client from creating at
  H0. The old form path remains for CLI/tests until then.
- 明确不做：the right-sidebar settings page and its zh/en copy
  (`run-settings-surface`); a method-family content catalog; a cross-case
  profile; `bsim init` accepting raw BP text without a file.

## Capabilities

### New Capabilities

- none: `run-protocol` owns H0 and `cockpit` owns the client surface.

### Modified Capabilities

- `run-protocol`: add the H0-creation requirement and the creating-session
  binding record.
- `cockpit`: add the bind-by-session requirement and retire the form creation
  path from the entry.

## Impact

- Owner files: `presets/lead/skills/intake/SKILL.md`,
  `src/cockpit/routes.mjs`, `src/cockpit/new-case.mjs` (entry),
  `src/client/parts/60-registration.js`, `src/client/parts/52-surfaces-actions.js`,
  `src/client/parts/50-surfaces-brief.js`, tests.
- Compatibility: a v11 case may be created by the CLI; the client bind is
  additive. Old cases with a `session_id` bind as before.
- Acceptance: `pnpm test`, `pnpm verify:fast`; a keyless test for the
  bind-by-session predicate; a live page check for the entry.

## Decomposition

- source_issue: `2026-11-12-run-settings`
- change_count: N
- this_change: 2/3
- carried_issues: none
- why_this_many: The card has three independent boundaries: the posture contract
  (done), this creation/binding order (protected), and the settings surface.
- not_split_because: Not by file. Creation order and session binding are one
  behavior: who creates the run and how the live session becomes its driver.
- landing_order: `run-posture-contract` (archived) → `run-start-at-h0` →
  `run-settings-surface`

## Change Focus

- primary owner: `run-protocol` + `cockpit`
- seam: protocol
- bounded question: Who creates the run at H0, and how does the live session
  become its driver without parsing UI copy?
- adjacent contracts: `run-protocol`'s H0 frame confirm; the client bind route.
- evidence seam: a keyless bind predicate test + a live entry check.
- not in scope: the settings page, zh/en copy for it, method catalog.
- triggered policies: none: the protected approval is D119, not a policy file.

## Approval

- approver: human: bowhead
- date: 2026-11-12
- decision: approved
- conditions: mechanism D119 (structured `session_id` binding); no new state
  field; no option-label parsing; a stop at H0 leaves no case.
- decision_id: D119

## Routing

- class: protected
- single home: the H0 confirm (who creates) + `state.session_id` (who drives)
- discovery entry: `docs/design/50-run-state.md`
- earliest capture layer: H0, before the frame is frozen
