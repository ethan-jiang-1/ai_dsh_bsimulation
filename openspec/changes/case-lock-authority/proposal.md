# Proposal: case-lock-authority

## Why

`bsim archive` samples `.bsim.lock` and then renames the bundle. The writer it is racing
(`appendDecision` → `withLock`) commits the `DECISIONS.md` row and the `state.json` revision under
that same lock, so a rename inside the window splits one commit in half: the writer either fails on
a missing `state.json` or recreates a ghost bundle with only `state.json`/`CURRENT.md`.

`withLock` already exists, is exported, and is simply not called. A second mechanism makes the naive
fix wrong: the lock file lives *inside* the bundle, so the rename carries it into `.archive/`, and the
owner's cleanup path (`<source>/.bsim.lock`) no longer exists. A moved case therefore stays locked
forever unless the mover removes the carried lock.

## 可观察断言

- 入口: `bsim archive <case> --yes` while another `bsim` process holds the case's writer lock.
- 看到: the archive waits for the writer to finish, then moves the case; the archived bundle contains
  no `.bsim.lock`, and the case never appears in two halves.
- 反例: restore the lock sampling in `caseArchive`; `tests/cli/concurrency.e2e.mjs :: archive waits
  for a live writer lock and never moves a bundle under it` goes red (the command refuses instantly).

## What Changes

- `case-archive.mjs::archiveCase` runs its check-and-rename inside `withLock(source, …)`; the sampling
  pre-check is deleted.
- The carried `.bsim.lock` is removed from the archived copy after the rename, inside the same hold.
- 明确不做: `restoreCase`/`purgeCase` do not sample or take the lock today and are not touched here
  (BUG-358 carries that half); the failure *text* for a writer that loses its bundle is a separate
  readability defect, carded separately.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/protocol`: a case move joins the writer lock; a moved bundle never carries the writer lock.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-archive.mjs`.
- Compatibility: a *stale* lock (no live pid) is still reclaimed and the archive proceeds; only a live
  holder makes the archive wait. `--to`, symlinked sources and non-empty targets are unchanged.
- Acceptance: the new e2e case, the archive spec (lock semantics), and the existing concurrency cases.

## Decomposition

- source_issue: `BUG-344-archive-moves-bundle-without-holding-lock`
- change_count: 1
- this_change: case-lock-authority
- carried_issues: none
- why_this_many: one contract — a case move takes part in the writer lock; one card, one landing.
- not_split_because: the lock hold and the carried-lock cleanup are one transaction; either alone leaves the class open.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-archive.mjs`
- seam: state
- bounded question: does every operation that moves a bundle hold the lock its writers use?
- adjacent contracts: `/bizsim/*` authorization (BUG-339), projection degradation (BUG-351)
- evidence seam: `tests/cli/concurrency.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`
- not in scope: restore/purge locking, failure-text readability
- triggered policies: none

## Approval

- none: not a protected surface — a contract-class fix that restores the documented writer lock

## Routing

- class: contract
- single home: `case-archive.mjs::archiveCase` under `state.mjs::withLock`
- discovery entry: `run/protocol` requirement "state.json has one atomic writer with bounded lock wait"
- earliest capture layer: `tests/cli/concurrency.e2e.mjs` (cross-process; the lock has no in-process seam)
