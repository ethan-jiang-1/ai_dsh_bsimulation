# Proposal: per-item-completeness

## Why

Two per-item loops silently lose an item:

- `recordPresentEvent` appends one receipt per presented file; the first failing
  append (a read-only case) throws out of the function, so every later case in the
  same present event gets **no** receipt
  ([BUG-211](../../../_backlog/bugs/BUG-211-receipt-batch-aborts-on-one.md));
- `manualDrift` compares a hand-written `REFERENCE_FILES` list; the list was
  missing `reference/COMMUNICATION.md`, which every new run copies, so a stale
  copy read as current
  ([BUG-213](../../../_backlog/bugs/BUG-213-manual-drift-skips-communication.md)).

Both are the same shape: a consumer iterates a set, and one miss is invisible.

## 可观察断言

- 入口: a present event naming two cases (one read-only); a run whose
  `reference/COMMUNICATION.md` was edited.
- 看到: the writable case still gets its receipt and the listener logs the skip;
  the drift check reports `reference/COMMUNICATION.md` stale.
- 反例: restore the bare append / the hand list; each named regression goes red.

## What Changes

- `recordPresentEvent` isolates each append, reports skips through an optional
  `onSkip`, and the session listener logs them (still never throwing).
- `manualDrift` derives its reference-file list from
  `scaffold/templates/run/reference` (`referenceFiles()`), so the list cannot lag
  the pack.
- 明确不做：no new route, no change to the receipt schema, no change to the
  publish gate, no change to how a legacy run without `reference/PHASES.md` is
  skipped.

## Capabilities

### New Capabilities

- none: the host-boundary receipt rule and the run manual rule already exist.

### Modified Capabilities

- `run-gates`: adds the drift-coverage rule.
- `host-boundary`: adds the per-case receipt isolation rule.

## Impact

- Owner files: `packages/bizsim-pack/src/host/receipts.mjs`,
  `packages/bizsim-pack/src/lib/manual.mjs`,
  `tests/lib/host/host-receipt.spec.mjs`, `tests/lib/run/run.spec.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md`.
- Compatibility: one receipt per readable case as before; the drift warning gains
  the file it always shipped; a legacy run's skip rule is unchanged.
- Acceptance: both regressions red then green; a legal present event still writes
  one row per case; the drift warning still names stale and missing files.

## Decomposition

- source_issue: `BUG-211-receipt-batch-aborts-on-one`
- change_count: 1
- this_change: none
- carried_issues: `BUG-213-manual-drift-skips-communication`
- why_this_many: one rule: a per-item consumer must isolate one item's failure and
  must derive its item set from the source.
- not_split_because: both are silent-miss loops; splitting would leave one shape
  unguarded.
- landing_order: 1/1.

## Change Focus

- primary owner: `host/receipts.mjs` and `lib/manual.mjs`
- seam: state
- bounded question: what happens to the other items when one item cannot be
  handled?
- adjacent contracts: the host-boundary receipt rule; the run manual drift rule;
  the publish receipt fallback.
- evidence seam: the real listener and the real drift warning.
- not in scope: the archive audit write (BUG-214).
- triggered policies: `CHARTER.md` (one fact, one owner; no silent skip)

## Approval

- none: not a protected surface

## Routing

- level: L2
- class: contract
- owner files: `packages/bizsim-pack/src/host/receipts.mjs`,
  `packages/bizsim-pack/src/lib/manual.mjs`, `tests/lib/host/host-receipt.spec.mjs`,
  `tests/lib/run/run.spec.mjs`
- single home: the per-item loops in the two modules
- discovery entry: a present event and `bsim status`'s drift warning
- earliest capture layer: the loop
