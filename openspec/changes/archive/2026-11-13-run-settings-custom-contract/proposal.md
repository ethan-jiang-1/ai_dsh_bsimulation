# Proposal: run-settings-custom-contract

## Why

The settings page offers `custom` for pace, evidence, and delivery, but the
branch has no consumer contract. An empty custom is persisted as
`pace: custom, pace_text: ""`, which H0 cannot echo; `named_human` is a valid
posture value the page cannot select; and there is no stated rule for turning
`custom` text or `auto` into the closed posture enums. A model that copies the
settings token writes an invalid `## Run posture` and only learns at
`bsim advance`, after the case exists. The observed defect is
[`BUG-020-run-settings-custom-not-consumed`](../../../../_backlog/_archive/bugs/BUG-020-run-settings-custom-not-consumed.md)
(P2).

## What Changes

- An empty `custom` SHALL be invalid instead of persisted: the route refuses it
  with a readable error, and the page shows an inline error and does not save
  the empty selection.
- Evidence gains a first-class `named_human` option, so every posture value is
  reachable from the page.
- One settings→posture mapping table lands in `lib/run-settings.mjs`: `fast` →
  `quick_review`, `medium` → `stress_test`, `slow` → `decision_review`; the
  evidence and delivery enums copy through; `auto` is derived by H0; `custom`
  resolves to the closest legal enum with its text copied into that row's
  `note`. The `start` skill states the same rule and puts the resolved posture
  in the H0 card.
- 明确不做：a new settings page or popup; a per-case override; removing the
  legacy route; a machine-readable CLI settings command; changing the posture
  enums or the `frame` gate.

## Capabilities

### New Capabilities

- none: `cockpit` owns the settings surface and the mapping contract.

### Modified Capabilities

- `cockpit`: the run-settings page requires text for `custom`, offers
  `named_human`, and refuses an empty custom; a new requirement fixes the one
  settings→posture mapping and the H0 error surface.

## Impact

- Owner files: `src/lib/run-settings.mjs` (validation, mapping, read
  normalization), `src/cockpit/routes.mjs` (400 with `code`/`field`),
  `src/client/parts/31-settings-store.js` and `54-surfaces-settings.js`
  (inline error, `named_human`, save sanitization), `10-dictionaries-zh.js` and
  `11-dictionaries-en.js`, `presets/lead/skills/start/SKILL.md`,
  `docs/design/40-cockpit.md`, `docs/decisions.md`, `docs/spec-trace.md`.
- Compatibility: an existing file with an empty custom reads as `auto` (the
  value was never a requirement); a normal save keeps working because an omitted
  locale is preserved and other fields are unchanged; no route or state field is
  added; the `frame` gate keeps its negative case.
- Acceptance: keyless tests for the empty-custom refusal (route + component),
  full mapping coverage, `named_human` reachability, and the `start` skill rule;
  `pnpm test`, `pnpm verify:fast`, `pnpm openspec:check`.

## Decomposition

- source_issue: `BUG-020-run-settings-custom-not-consumed`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one defect: the settings branch has no validation or mapping.
- not_split_because: the inline error, the route refusal, the enum table, and the
  H0 prose are one behavior; a validation without the mapping still leaves the
  frame gate as the first error surface, and a mapping without validation still
  persists an empty custom.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: How does every settings option become a legal posture
  value, and where is an unresolvable value reported before `bsim advance`?
- adjacent contracts: the `frame` gate's closed enums; the `start` skill's H0
  card; D118's run-type mapping.
- evidence seam: a pure mapping test, a route test, a component mount that
  selects custom and observes the inline error/no write, and the skill text.
- not in scope: new posture values; a settings CLI command; a language control;
  a second settings file.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/run-settings.mjs` (mapping + validation) and the `start`
  skill (H0 echo)
- discovery entry: the composer settings entry and the H0 card
- earliest capture layer: the settings page (inline error) and the route (400)
