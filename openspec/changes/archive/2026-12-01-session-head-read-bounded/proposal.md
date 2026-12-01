# Proposal: session-head-read-bounded

## Why

The subagent listing promised a head read but still paid for the whole file:
`forEachSessionHeadEvent` called `fs.readFileSync(log)` and then capped only the
*decompression* at 256 KiB, and `findWorkspaceSessions` summarized every session log
in the whole home before checking whether it belonged to the workspace at all. On a
developer's daily home (4.3 GB of sessions, 1,497 candidates) `bsim trace --json`
took **1m58s** on a small, already-closed case, and the same cost showed up in
`check --gate pev` (BUG-335).

Measured on 2026-12-01, same case, same shell, only `DSH_HOME` changed:

| `DSH_HOME` | `bsim trace --json` |
|---|---|
| `~/.dsh` (1,497 candidates) | 1m58s |
| empty temp home | 0.074s |

## 可观察断言

- 入口: `bsim trace --json` on a case whose `state.session_id` is not in `$DSH_HOME`,
  with that home pointing at a populated session store
- 看到: the same JSON in ~3 s; a candidate log is opened, its head read, and its tail
  never touched to decide whether it belongs here
- 反例: revert the head read (`fs.readFileSync` + strict frame scan); the named
  regression's candidate has a valid first frame and a junk tail, so the candidate
  disappears from the listing

## What Changes

- `forEachSessionHeadEvent` and `readSessionHeader` read at most a prefix of the file
  (`open`/`read`, not `readFileSync`), and `scanFrames` may keep the complete frames of
  a truncated prefix (`allowTruncated`). The listing starts at 256 KiB and the header
  reader at 1 MiB; when the *first* frame does not fit, the read grows up to an 8 MiB
  ceiling instead of discarding the candidate.
- `findWorkspaceSessions` reads each candidate's header first and only summarizes the
  logs whose `cwd` matches this run or workspace; everything else is skipped before a
  full parse.
- 明确不做: no bound on the number of candidates and no change to the returned fields
  for readable logs. One boundary moves on purpose: a log with a readable header and an
  unreadable body surfaces as `unavailable` instead of disappearing, matching the
  `childSessionsForRun` contract. The candidate-count contract stays
  [_backlog/issues/2026-12-01-session-child-discovery-contract.md](../../../_backlog/issues/2026-12-01-session-child-discovery-contract.md).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: conforms to
  `run/evidence::Trace projection identifies Lead preset and child sessions with portable paths`
  (`skip_specs: true`, `x-conforms-to` recorded); the projection's output is unchanged,
  only what it pays to produce it.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `packages/bizsim-pack/src/lib/trace.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`
- Compatibility: none — the session-log adapter keeps its strict whole-file behaviour
  for every other caller (`allowTruncated` defaults off); no state, schema, or output
  change
- Acceptance: the named regression; `trace` and `session-log` suites green; the
  real-entry timing above reproduced

## Decomposition

- source_issue: `BUG-335-session-lookup-scans-whole-home`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — a lookup reads what it needs and stops
- not_split_because: the head reader and the header prefilter are the same claim at two
  call sites; fixing one without the other leaves the measured symptom
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`
- seam: state
- bounded question: does a candidate log's tail ever get read to answer a listing?
- adjacent contracts: `readSessionHeader` (same whole-file read, fixed by the same
  reader), `summarizeSessionLog` (unchanged, still whole-file by contract)
- evidence seam: a candidate with a valid first frame and a junk tail
- not in scope: the candidate-count bound (issue), `summarizeSessionLog`'s own contract
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `bsim trace --json` against a populated home
- earliest capture layer: the session-log module over a fixture store
