# Proposal: publish-evidence-authority

## Why

`bsim publish` returns on a receipt before it reads the session log
(`src/lib/publish.mjs`: `if (receipt) return accept(runDir, 'receipt')` is above
`describeSessionLookup`), while the live `run-protocol` requirement already says
the session log stays the primary evidence. The code therefore violates its own
contract, and a stale or hand-written receipt can publish a case whose log does
not corroborate it.

The receipt change (`2026-10-27-portable-present-evidence`) updated
`run-protocol` and `host-boundary` but not `run-gates`, so the live `run-gates`
requirement still says log-only and that an unset `DSH_HOME` must fail. Two
capabilities now give opposite rules for one command.

## What Changes

- When a readable session log exists it is the evidence: a matching receipt must
  reconcile to it by `seq` (and `call_id` when both carry one) or publish fails
  closed and names both locations.
- The receipt is accepted only when the log is absent, unreadable, or an
  unsupported generation; that acceptance is recorded as `receipt-only` in the
  check log instead of the ambiguous `receipt`.
- `run-gates` loses its log-only wording and its "unset DSH_HOME fails" clause;
  it states the same evidence rule as `run-protocol` at the behavior level.
- 明确不做：no receipt signing, no log copy into the case, no new session event
  type, no `run_schema_version` bump, no backfill for historical cases, and no
  change to `present`.

## Capabilities

### New Capabilities

- none: `run-protocol` owns publish evidence and `run-gates` owns the gate's
  observable pass/fail.

### Modified Capabilities

- `run-protocol`: a receipt reconciles against a readable log and only an
  unreachable log makes it the evidence.
- `run-gates`: publishing accepts a receipt as present evidence instead of
  requiring the log.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/publish.mjs`,
  `tests/lib/gates/publish.test.mjs`, `docs/design/80-case-data.md`,
  `packages/bizsim-pack/README.md`, `docs/guides/67-dsh-pack-conformance.md`,
  and `docs/spec-trace.md`.
- Compatibility: a case with a receipt and no readable log behaves as today; a
  case whose receipt disagrees with a readable log now fails instead of
  publishing. No case format changes.
- Acceptance: agree/mismatch/receipt-only/moved-case/neither tests pass;
  `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-28-publish-evidence-authority`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one present-evidence contract; precedence, reconciliation, and
  the evidence label are one observable behavior.
- not_split_because: a spec-only fix leaves the code violating it; a code-only
  fix leaves `run-gates` and `run-protocol` contradicting each other.
- landing_order: `run-gates` delta -> `run-protocol` delta -> red tests ->
  `publish.mjs` -> data card/README/trace.

## Change Focus

- primary owner: `run-protocol` publish evidence, with the gate outcome in
  `run-gates`
- seam: protocol
- bounded question: when a case has both a log record and a receipt, which one
  is evidence, and what happens when they disagree?
- adjacent contracts: `decision-brief` (FINAL is the terminal deliverable),
  `host-boundary` (who writes the receipt)
- evidence seam: a temp closed case with a session log and a receipt, in every
  combination of agree, disagree, and absent
- not in scope: signing, log copying, `present` semantics, historical backfill
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/human-decision-boundaries.md

## Approval

- approver: human: bowhead
- date: 2026-10-28
- decision: approved
- conditions: log-first as decided in D76; a receipt that cannot reconcile fails
  closed; no new event type and no signature claim
- decision_id: D76

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` + one `run-gates` delta
- discovery entry: `bsim publish` / `bsim trace`
- earliest capture layer: the host-written `logs/present.jsonl` row and the
  existing `deliverables/presented` session event
