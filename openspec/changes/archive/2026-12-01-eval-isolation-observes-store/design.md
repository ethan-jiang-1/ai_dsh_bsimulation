# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-336 | the self-check runs with a populated ambient `DSH_HOME` | the regression observes an announcement, not the isolation; its poison is not a zstd frame so no cost occurs | `tests/checks/eval/eval-self-check.test.mjs :: an unreadable ambient DSH_HOME does not change the verdict` |

## Context

BUG-334 landed the isolation (`process.env.DSH_HOME = <temp dir>` for the slice loop)
and a regression beside it. The regression's poison was an 8 MB buffer of `0x28`,
described as "zstd-framed-ish noise". zstd's magic is `28 B5 2F FD`; eight megabytes of
`0x28` starts `28 28 28 28`, so `scanFrames` rejects it immediately and
`readSubagentMeta` catches and skips — the test measures nothing and its 120 s bound
cannot go red. The properties that could still fail were the announcement string and a
status code.

Cost as a discriminator died with BUG-335's head read: measured on 2026-12-01, a
missing-parent lookup over 300 sessions x 1 MB of valid zstd costs 163 ms
(`describeSessionLookup` 0.9 ms), while the whole self-check takes ~8 s. A bound that
separates 8 s from 8.2 s is a flake, not a test.

Touched plane: deterministic software plane (a Node test and the probe it spawns).

## Goals / Non-Goals

- Goal: the regression fails when the isolation is removed and passes when it is
  present, without timing.
- Goal: the poison stays small and plausible.
- Non-goal: re-specifying the isolation, changing the probe, or adding a flag.
- Non-goal: making the test run on Windows (its canary runs a different lane).

## Decisions

- **Seal the store instead of inflating it.** `chmod 000` on the ambient
  `sessions` root makes every read throw `EACCES`. The isolated run never opens the
  root, so it passes; an unisolated run dies in `describeSessionLookup` (observed:
  2.0 s, `EACCES` from `publishRun` -> `applyGoldSimulation`). The discriminator is
  now "can this run read the store at all", which is the contract itself.
- **One plausible log inside the sealed root.** The tree must look like a session
  store so the test reads as a store, not as a permissions stunt.
- **Delete the announcement assertion.** It observes the implementation's wording; the
  sealed store observes the behavior. The line stays in the probe as operator output.
- **Keep a budget cap.** The `elapsed < 90000` check remains as a hang guard, not as
  the contract.

## Alternatives

- **Valid zstd logs plus a tightened bound** (the card's first proposal) — measured
  useless: 163 ms of cost against a run that already takes seconds.
- **A FIFO with no writer** — a non-isolated run would hang until the budget expires;
  turns a red into a 90 s wait and a timeout message.
- **strace/dtruss-style read observation** — not portable, and forbidden in a lane
  that must run on the developer's machine and both CI images.

## Risks / Trade-offs

- `chmod 000` blocks reads for the test's user but not for root; CI does not run tests
  as root, and a root run would make the assertion vacuous rather than wrong.
- The sealed root also blocks the test's own cleanup; the `finally` restores `0o700`
  before `rmSync`, and swallows the restore error when the tree is already gone.
- If the probe ever stops isolating, this test fails loudly at 2 s — the intended
  signal, not a regression.

## Migration Plan

none: one test file.

## Open Questions

none
