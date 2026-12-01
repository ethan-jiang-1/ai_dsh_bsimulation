# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-334 | `DSH_HOME` is a populated daily home | keyless self-check ran 5 min with no verdict; read every session log there | `tests/checks/probes/eval-self-check.test.mjs :: a populated ambient DSH_HOME does not slow the self-check down` |

## Context

`probes/eval/run.mjs` grades 19 throwaway slices (Gold/No-op calibration) and then runs
a DSH replay smoke. Each slice is materialized into a temp project, but the process
environment is the caller's: `DSH_HOME`, and therefore the session store every gate can
walk, belongs to whoever ran the command.

The gold path calls `bsim check`, and a PEV gate resolves `state.session_id` through
`describeSessionLookup`. When the id is not in the current home, the lookup falls back
to enumerating the home's sessions and reads each log (`readSubagentMeta` →
`forEachSessionEvent`, whole-file read plus per-frame zstd decompression). On a daily
home with a few hundred MB of history that is minutes of CPU for a slice whose session
never existed there. Touched plane: deterministic software plane only.

## Goals / Non-Goals

- Goal: a keyless eval run reaches a verdict in seconds and never reads the caller's
  session store.
- Goal: a stuck keyless run names the step it reached and fails loudly.
- Non-goal: bounding the product's session lookup (BUG-335); a probe must not change the
  product's cost contract.
- Non-goal: touching `vendor/dsh`.

## Decisions

- **Isolate the data plane, not the code plane.** `runSelfCheck` creates
  `mkdtemp('bizsim-eval-home-')`, sets `process.env.DSH_HOME` for the slice loop, and
  restores it in a `finally`. The caller's value is preserved because the replay smoke
  and later callers still need it.
- **Announce the isolation** (`[self-check] isolated DSH_HOME <path>`) so the contract
  is observable on the entry, not only inferable from timing.
- **Progress on stderr**, one line per step and per slice: stdout stays reserved for the
  PASS line and the `--json` payload, so `--json` consumers keep one clean document.
- **A budget with a loud exit.** `--self-check-timeout` (default 240 s) prints
  `no verdict` and exits 1. The earlier failure mode was silence; silence is worse than
  a failure.
- **Bound the shell too.** `tools/dev/run-silent.sh --timeout` stops a hung child and
  exits 124; macOS has no `timeout(1)`), and a wrapper that cannot bound a run cannot
  report on it.

## Alternatives

- **Set `DSH_HOME` only in the child processes the slice spawns** — loses the isolation
  for the in-process gold path, which is where the scan happens.
- **Point `BSIM_HOME` instead** — `configuredSessionsRoot()` falls back to `DSH_HOME`,
  and the gate reads `DSH_HOME` directly; both must move, so there is no reason to split.
- **Detect "big home" and skip** — a heuristic that hides the leak instead of removing it.

## Risks / Trade-offs

- A slice that legitimately wants the caller's sessions would now see an empty home;
  no slice does, because slices are throwaway and their session ids are synthetic.
- The watchdog exits the process, so a partially written report is possible; the CLI
  writes reports only after `runSelfCheck` returns, so nothing is truncated.

## Migration Plan

none: dev probes only; no runs, profiles, or spec identities move.

## Open Questions

none
