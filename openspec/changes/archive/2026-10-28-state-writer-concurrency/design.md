# Design

## Context

`withLock` writes `.bsim.lock` with `wx`, polls up to 2 s, and treats a lock
whose pid is gone as stale. It is re-entrant inside one process, so an
in-process interleaving test cannot exercise the cross-process path. `bsim
setup` writes `$DSH_HOME/bizsim/setup.json`, appends profile-patch rows, and
creates `workspace-documents/`; the fake DSH creates `profiles/<p>/`.

## Goals / Non-Goals

- Goal: a deterministic proof of fail-closed serialization and exactly-once
  revision.
- Goal: a whitelist proof that setup only writes its declared home roots.
- Non-goal: new locking, a home inventory command, or a speed benchmark.

## Decisions

- **Hold past the deadline rather than race.** A holder fixture keeps the lock
  for longer than the 2 s wait, so the second process deterministically hits the
  timeout. Racing N advances would be scheduler-dependent and flaky.
- **Prove both halves.** The fail-closed run leaves `state.json` unchanged; after
  release the same command succeeds and `revision` is +1. A test that only shows
  a failure could pass on a broken lock that never releases.
- **Whitelist the home diff.** A full inventory is noise (pnpm store, caches);
  the contract is "only the declared roots". Any path outside them fails with its
  name.
- **The fixture is a test artifact.** `tests/fixtures/lock-holder.mjs` imports
  `withLock` and busy-waits; it is never shipped in the pack.

## Alternatives

- **Two `bsim advance` processes in parallel.** Rejected: the lock window is
  milliseconds and the outcome depends on scheduling.
- **In-process interleaving.** Rejected: `withLock` is re-entrant per process, so
  it proves nothing about the cross-process file lock.
- **Snapshot the whole home and diff every entry.** Rejected: it would flag
  unrelated DSH state and make the test brittle across machines.

## Risks / Trade-offs

- [The holder outlives the test and leaves a lock] → The fixture exits after its
  hold; the test awaits it and the next advance reclaims a dead-pid lock anyway.
- [A slow CI machine extends the 2 s wait] → The holder waits 3.2 s, leaving
  margin; the success half reuses the same case after release.
- [The fake DSH hides a real setup path] → The whitelist test targets `bsim`'s own
  writes; the real `dsh` profile tree is still covered by `profile-smoke`.

## Migration Plan

None; test-only plus a contract clarification. No state or case format changes.
