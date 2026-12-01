# Proposal: bounded-child-discovery

## Why

A child-session projection paid for the machine's session history, not for the case.
BUG-335 fixed the per-candidate *read* (a log is read at its head, 256 KiB–1 MiB, instead
of whole-file), taking `bsim trace --json` on one small closed case from 1m58s to 3.1s on
a developer's daily home — but the remaining cost is the **candidate count**: every
candidate under `$DSH_HOME/sessions` was still enumerated and head-read.

On 2026-12-01, `~/.dsh` held 4.3 GB across 6,156 session directories. A census of every
bare-UUID child log found 3,828 children with a resolvable parent in the same bucket,
**zero** children whose parent was missing from the home, and **zero** children in a
different bucket. The dominant trigger is a `state.session_id` from *another* home (a dev
home vs the daily home): there the whole-home fallback cannot match anything by
construction, so the cost is certain and the yield is zero.

There is a cheaper authority the adapter was not using: DSH appends one
`subagent/catalog` event to the **parent's own log** for every local child it creates
(`@deepseek-ai/dsh-subagent`'s `establishCatalogChild`). The parent log is exactly "this
case", so the candidate set can be the parent's record instead of the home.

## 可观察断言

- 入口: `bsim trace <case> --json` on a real case, and the same run's process projection,
  with `DSH_HOME` pointing at a 4.3 GB home and at a home holding only that case.
- 看到: where the parent lives in the home, the same 9 child sessions are listed from
  its catalog and the run's cost is the parent log plus those children rather than the
  home (0.25s case-only, 0.27s with 5,000 decoy sessions; 2.19–2.83s before). Where
  the parent is absent from the home, discovery lists none and returns at once
  (0.07–0.10s on the 4.3 GB daily home; 2.69–3.80s before).
- 反例: restore the home-wide enumeration in `childSessionCandidates`; the named
  regression `tests/lib/evidence/session-log-cost.spec.mjs :: a child outside the parent
  catalogue is not discovered` goes red because the uncatalogued sibling and the decoy in
  another bucket appear in the listing.

## What Changes

- `childSessionCandidates(parentSessionId)` is the single candidate rule: the parent's
  `subagent/catalog` ids when its log names any, the parent's bucket siblings only when
  the log has no catalog (legacy logs), and nothing when the parent session is absent
  from the home — the home-wide fallback is gone. `listChildSubagents` and
  `childSessionsForRun` both consume it.
- `childSessionsForRun` reads the named children directly (verify header, then summarize
  for preset/depth/label), keeping the old scope: the child's cwd must be this run or its
  workspace, and a workspace child whose `working-directory` change names another run is
  not counted. A readable header with an unreadable body still yields `unavailable`.
  `findWorkspaceSessions` stays for `bsim trace --orphans` and is no longer on the
  child-discovery path.
- 明确不做: no mtime window, no candidate-count cap (both silently drop legitimate
  children), no new authority (`state.subagents` is still a display fallback), no change
  to supported session-log generations.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/evidence`: add "Child-session discovery is bounded by the parent session" — the
  candidate set is the parent's own record, not the sessions home; an absent parent has no
  discovered children.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `packages/bizsim-pack/src/lib/trace.mjs`,
  `tests/lib/evidence/session-log-cost.spec.mjs`,
  `tests/lib/evidence/session-log.spec.mjs`,
  `tests/contracts/module-surface.spec.mjs`,
  `tests/contracts/defensive-coverage.spec.mjs`
- Compatibility: one recorded behavior change — a parent session absent from this home no
  longer discovers children (that path scanned unrelated history and could not succeed for
  the foreign-id trigger). A legacy parent log without a catalog keeps the bucket rule; an
  all-external catalog still counts as a catalog (no local child, no bucket fallback).
  Gate scope is unchanged: a child that ran in another run of the same workspace is not
  counted, as before. The projection output shape is unchanged.
- Acceptance: the three bounded-discovery regressions, the existing session-log/trace
  suites green, and the real-entry measurement above.

## Decomposition

- source_issue: `2026-12-01-session-child-discovery-contract`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — the candidate set of a child discovery is the parent session, not the home
- not_split_because: both read paths (`listChildSubagents`, `childSessionsForRun`) must
  apply the same bound; landing one without the other leaves the measured cost and a
  second rule
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`
- seam: gate
- bounded question: what is the candidate set of a child-session discovery?
- adjacent contracts: the session-log generation adapter; the process projection's
  `subagents`; the frozen trace summary; `state.subagents` as a display fallback
- evidence seam: `bsim trace --json` on the real case (`case-overseas-expansion`) plus the
  bounded-discovery regressions
- not in scope: DSH's session-store layout, `bsim trace --orphans` (it is an explicit
  whole-workspace diagnostic), and gate pass/fail rules
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `bsim trace <case> --json` and the cockpit process projection
- earliest capture layer: `childSessionCandidates` (shared by both read paths)
