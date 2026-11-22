# Proposal: probe-known-guard

## Why

`probes/e2e/journey.mjs` marks a failing check as `KNOWN <bug>` instead of a
failure. After the round-2 fixes, six KNOWN rows still name **archived** cards
(192/193/194/197) and J17 still names 198 while asserting a 400 the cockpit
contract never promises — the projection answers 200 with `brief: null`,
`errors[]` naming G18, and `completeness: unreadable:brief`
([BUG-205](../../../_backlog/bugs/BUG-205-probe-known-points-at-archived-cards.md)).
The probe therefore reports fixed bugs as "known", would hide a real regression,
and `--strict` fails.

## 可观察断言

- 入口: `node probes/e2e/journey.mjs --strict` and the `docs-links` gate.
- 看到: the probe's fixed checks are real checks (a regression FAILs); J17 asserts
  the 200/`brief:null`/G18 contract; any future `known(..., 'BUG-xxx')` must name
  a live card, and a pointer at an archived card fails `pnpm verify`.
- 反例: add `known(..., 'BUG-192')` to the probe; `docs-links` goes red naming it.

## What Changes

- Every existing `known(...)` row becomes a `check(...)`; J17's condition becomes
  the projection contract (200, `brief:null`, G18, `unreadable:brief`).
- `checks/gates/docs-links.mjs` scans `probes/**/*.mjs` for `known(` bug ids and
  requires a live `_backlog/bugs/<id>-*.md`.
- A `tests/checks/gates/repo-gates.test.mjs` case pins the archived pointer.
- `skip_specs: true`: this is the evidence system, not product behavior.
- 明确不做：no product code, no journey change, no route/contract change, no
  card-state move.

## Capabilities

### New Capabilities

- none: no runtime capability changes.

### Modified Capabilities

- none: the product contract is unchanged; this is the evidence system.

## Impact

- Owner files: `probes/e2e/journey.mjs`, `checks/gates/docs-links.mjs`,
  `tests/checks/gates/repo-gates.test.mjs`, `checks/test/suite-census.json`.
- Compatibility: a probe run on the fixed tree passes the converted checks; a
  genuinely filed bug can still use `known()` with a live card.
- Acceptance: the new gate case red then green; the probe's fixed checks pass;
  the real repo has no archived KNOWN pointer.

## Decomposition

- source_issue: `BUG-205-probe-known-points-at-archived-cards`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one evidence rule (a KNOWN pointer names a live bug; fixed
  checks are checks).
- not_split_because: the probe and the gate are the two ends of the same pointer.
- landing_order: 1/1.

## Change Focus

- primary owner: `probes/e2e/journey.mjs` and the `docs-links` gate
- seam: gate
- bounded question: may a probe report a fixed bug as known, and may a KNOWN row
  point at an archived card?
- adjacent contracts: the projection's unreadable-brief answer; the docs-links
  pointer rules for cards.
- evidence seam: the real probe and `pnpm verify`.
- not in scope: the product gate (BUG-206, archived), the readers, or the probe's
  journey set.
- triggered policies: `CHARTER.md` (one pointer per fact)

## Approval

- none: tooling/evidence change (`skip_specs`), no protected surface

## Routing

- level: L2
- class: contract
- owner files: `probes/e2e/journey.mjs`, `checks/gates/docs-links.mjs`,
  `tests/checks/gates/repo-gates.test.mjs`, `checks/test/suite-census.json`
- single home: the probe's check list and the `docs-links` pointer rule
- discovery entry: `node probes/e2e/journey.mjs --strict` and `pnpm verify`
- earliest capture layer: the gate
