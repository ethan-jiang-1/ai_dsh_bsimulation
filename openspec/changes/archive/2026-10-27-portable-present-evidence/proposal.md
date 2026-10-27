# Proposal: 2026-10-27-portable-present-evidence

## Why

`publish` requires a `deliverables/presented` event in the DSH session log. The
`present` tool records `ctx.fs.processPath(target)`, so the event stores an
absolute path. A case that is copied to another directory therefore cannot be
published even when the original log is still present, and a new `DSH_HOME`
loses the log entirely. The case is advertised as portable, but its terminal
status is not.

## What Changes

- The host half subscribes to the N0 `session/event` stream and, on
  `deliverables/presented`, appends a best-effort row to the case's
  `logs/present.jsonl` with session id, seq, call id, turn, a case-relative
  path, and a timestamp. It writes no `state.json`, adds no event type, and
  never throws into the session.
- `bsim publish` accepts a matching receipt when the log is absent, unreadable,
  or records a stale absolute path. The log remains the primary evidence; a
  receipt for another session or path does not satisfy the gate.
- The data card names the receipt as a checkpoint, not an authority; deleting
  it falls back to the log.
- 明确不做：no log copying into the case, no new session event type, no
  signature/attestation claim, no change to `present` itself, and no migration
  of historical cases that lack a receipt.

## Capabilities

### New Capabilities

- none: `run-protocol` owns publish evidence and `host-boundary` owns the host
  half.

### Modified Capabilities

- `run-protocol`: publish accepts a portable present receipt with a log
  fallback.
- `host-boundary`: the host half records the receipt without writing state.

## Impact

- Owner files: `packages/bizsim-pack/src/index.js`, a new
  `packages/bizsim-pack/src/host/present-receipt.mjs`,
  `packages/bizsim-pack/src/lib/publish.mjs`,
  `packages/bizsim-pack/src/cockpit/projection.mjs` (run-dir marker reuse),
  the run template `README.md`, `docs/design/80-case-data.md`, and the install
  manual.
- Compatibility: a case without a receipt behaves exactly as today; a case with
  a matching receipt publishes after a move. No event or log format changes.
- Acceptance: a moved case with a receipt publishes; a no-log/no-receipt case
  fails with an actionable message; a mismatched receipt does not publish;
  `pnpm verify` and `pnpm test` are green.

## Decomposition

- source_issue: `2026-10-27-portable-present-evidence`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "closure evidence travels with the case" contract; the
  host writer and the publish reader are two ends of one fact.
- not_split_because: a receipt without a reader changes nothing; a reader
  without a writer has no portable source.
- landing_order: receipt module -> host listener -> publish branch -> card/docs
  and tests.

## Change Focus

- primary owner: `run-protocol` publish evidence, with the host half in
  `host-boundary`
- seam: protocol
- bounded question: can a case prove FINAL was presented after it moves, or
  after the host log is gone?
- adjacent contracts: `decision-brief` (FINAL present), `distribution`
  (pack identity), `deployment` (home-local evidence)
- evidence seam: a temp closed case copied to a new directory with a receipt
- not in scope: signing, log copying, `present` semantics, historical backfill
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/human-decision-boundaries.md

## Approval

- approver: human: bowhead
- date: 2026-10-27
- decision: approved
- conditions: approved with the FAQ 26 plan; receipt is a checkpoint, the log
  remains primary, no new event type, no signature claim
- decision_id: D68

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` + one `host-boundary` delta
- discovery entry: `bsim publish` / `bsim trace`
- earliest capture layer: `session/event` in the host half
