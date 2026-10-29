# Proposal: 2026-10-28-six-dimension-improvement

## Why

The six-dimension review found a false-green page replay, probe reports that
overwrote each other, duplicated markdown parsers, and stale status/count claims.
The cleanup landed directly on `master` as `e641bda`, but it has no card or
change record, so the delivery cannot be reviewed through the same gate as the
rest of the repository. This change records the tooling/docs surface honestly;
it does not claim a product behavior change.

## What Changes

- Record the page-replay surface classification (`.bsim-doc` vs terminal
  `.bsim-state`), the dated probe report, and the e2e prerequisite preflight as
  one tooling delivery.
- Record the `brief` facade/core/readiness/render split, markdown-helper
  deduplication, CLI test unification, and the source/tests/lib/run-protocol
  reading maps as one docs/test-structure delivery.
- Record D75: capability boundaries follow behavior and ownership, not file
  size; `run-protocol` stays one capability and T-017 remains a trigger.
- 明确不做：no product behavior change, no spec delta, no `run-protocol` split,
  no jsdom/browser dependency, no L4 clean run, and no rewrite of `e641bda`.

## Capabilities

### New Capabilities

- none: no new behavior owner.

### Modified Capabilities

- none: `skip_specs: true`; no requirement changes.

## Impact

- Owner files: `probes/e2e/`, `packages/bizsim-pack/src/lib/brief*.mjs`,
  `src/lib/md.mjs`, `tests/`, `docs/design/15-run-protocol-map.md`, `docs/decisions.md`.
- Compatibility: none; no public CLI, state, case, or report schema changes.
- Acceptance: `pnpm verify` 13 gates; `pnpm test` 583; coverage 95.35/81.21/95.59;
  v9 page replay returns `surface: document`; legacy returns `surface: state`.

## Decomposition

- source_issue: `2026-10-28-six-dimension-improvement`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one tooling/docs delivery surface; no independent capability,
  contract, or landing boundary.
- not_split_because: every artifact shares the same evidence set and gates; a
  file-level split would create review records without independent acceptance.
- landing_order: 2026-10-28-six-dimension-improvement

## Change Focus

- primary owner: repo tooling and documentation
- seam: config
- bounded question: can the already-landed six-dimension cleanup be recorded as
  one tooling/docs delivery without inventing a behavior contract?
- adjacent contracts: none; `run-protocol` is explicitly unchanged (D75)
- evidence seam: `e641bda`, `pnpm verify`, `pnpm test`, the v9/legacy page replays
- not in scope: product behavior, spec deltas, run-protocol split, DOM dependency,
  fresh-clone Web build, L4 clean run
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/` (feedback) with tests/docs as supporting owners
- discovery entry: `_backlog/issues/2026-10-28-six-dimension-improvement.md`
- earliest capture layer: the probe report and its surface field
