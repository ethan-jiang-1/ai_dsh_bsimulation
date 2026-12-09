# Proposal: session-trace-binding-and-publication

## Why

The session-to-run link was decided from the opening frames of a log, the viewer
mark lived on one Cordis context, `TRACE.md` described a foreign session as this
case, an unclosed final turn inherited the previous turn's `end`, a torn zstd
tail made the whole log unreadable (and publish then accepted a stale receipt),
an unverifiable owner wedged every relink path, and the orphan listing dropped
the session that is working in the run. One family: **the trace is evidence, and
evidence is only the last committed binding.**

## 可观察断言

- 入口: `bsim session <run> --id <session>`, `bsim check --gate trace`,
  `bsim trace <run> --orphans`, `bsim publish`, and `TRACE.md`.
- 看到: a moved session refuses the old run and binds the new one; TRACE.md warns
  that a foreign session is not this run; an unclosed turn fails trace; a torn
  tail keeps the committed frames readable while a stale receipt is still
  refused; a verified session relinks a stale owner; the orphan listing names
  the session working in the run.
- 反例: revert the whole-log read and the moved-session test goes red; revert the
  turn/start reset and the open-turn test goes red; revert the tail decision and
  the orphan test goes red.

## What Changes

- `attachSession` verifies the session's last committed working directory (whole
  log, tail-tolerant) and may replace an unverifiable owner only for a verified
  requester.
- The host bind refuses a verifiable foreign owner and allows the stale-owner
  relink; the viewer mark is process-wide.
- `traceRun` treats a session working in another run as foreign; the summary
  resets `turnEnded`/`lastTurnOutcome` on `turn/start`; whole-file zstd reads keep
  the complete frames before a torn tail.
- `findWorkspaceSessions` decides candidacy from the last committed working
  directory via a bounded tail read (head fallback when the tail is unreadable).
- 明确不做：不改变 DSH 的 session 格式，不改 `vendor/dsh/`，不改 bind/view/reset 的
  其它守卫。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: the trace requirement reads the last committed binding and the
  publish requirement keeps refusing a stale receipt over a torn tail.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/trace.ts`,
  `packages/bizsim-pack/src/lib/session-log.ts`,
  `packages/bizsim-pack/src/host/workspace.ts`,
  `tests/lib/host/session-trace-contract.spec.ts`,
  `tests/lib/host/host-session-link.spec.ts`,
  `tests/lib/host/host-workspace.spec.ts`,
  `tests/lib/evidence/session-log-cost.spec.ts`,
  `checks/test/suite-census.json`, `tests/lib/README.md`.
- Compatibility: a session that never moved keeps its binding; the bounded tail
  read preserves the slow-home budget for the listing; the trace gate keeps every
  existing refusal.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm test:spec`, `pnpm verify:fast`,
  `pnpm backlog:prove-red` per card.

## Decomposition

- source_issue: `BUG-669-attach-session-head-only-binding`
- change_count: 1
- this_change: none
- carried_issues: `BUG-668-view-mode-link-uses-parent-context`,
  `BUG-670-trace-labels-foreign-session-as-this-case`,
  `BUG-671-trace-passes-open-final-turn`,
  `BUG-672-torn-zstd-tail-breaks-publish-reconcile`,
  `BUG-673-unverifiable-session-owner-wedges-relink`,
  `BUG-674-orphan-listing-omits-current-session`
- why_this_many: one contract family — the trace is only the last committed
  binding — in two owner files plus the host bind guard.
- not_split_because: the binding, the label, the orphan listing and the receipt
  check all read the same log and must agree; splitting would leave half the
  paths trusting the head.
- landing_order: `session-trace-binding-and-publication`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/trace.ts`
- seam: protocol
- bounded question: How can every trace consumer agree on the session's last
  committed binding without reading every candidate log in full?
- adjacent contracts: `openspec/specs/run/gates/spec.md`,
  `openspec/specs/run/evidence/spec.md`.
- evidence seam: `tests/lib/host/session-trace-contract.spec.ts` (7 tests).
- not in scope: the DSH session format, the publish state machine.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: `protocol` seam; closeout review is recorded with an independent reviewer.

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/trace.ts`
- discovery entry: `bsim check --gate trace` / `bsim trace --orphans` / `TRACE.md`
- earliest capture layer: the in-process trace/session-log suites over real logs
