# Design

## Context

`pnpm test` runs 151 test files. Node executes each file in its own child process
and propagates `--import` preloads to those children. The suite has no suite-level
home pin: `withHome(undefined, fn)` only scopes a callback, while `writeTrace` and
`bsim trace` run outside it. With a real `DSH_HOME`, `findWorkspaceSessions`
summarizes every session log; on the reported machine that is 3.6 GB and two tests
take 105–142s each. `freezeTraceSummary` shares the same scan, but that is product
behavior and is explicitly out of scope (a separate card).

## Goals / Non-Goals

**Goals.** Every test file gets an empty temp `DSH_HOME` before it runs; a guard
fails when a test process sees the developer's global home; the official commands
keep their reporters, coverage scope, and exit codes; direct `node --test` with an
unset or isolated home still works.

**Non-Goals.** No product optimization, no CLI down-shift, no timer refactor, no
change to the test file set or coverage floor, no attempt to hide the product-side
scan.

## Decisions

**D1. A preload, not a suite-level shared home.** `--import ./checks/test/preload.mjs`
runs in each test child (Node propagates it), so each file creates its own temp home
and cleans it up on exit. That is stronger than one shared home: a file cannot leak
state into another file, and a single-file run is hermetic too. The cost is one
`mkdtemp` per file, negligible next to a process spawn.

**D2. The marker is `BSIM_TEST_HOME`, and it must match `DSH_HOME`.** The preload
sets both to the same path. The guard checks the match when the marker is present;
it never requires the marker, so a direct `node --test` run with an unset or
explicitly isolated home is still legal.

**D3. The guard is a pure function plus a live assertion.** `isAmbientHome(home,
homedir)` returns true only for `<homedir>/.dsh` (the global default), not for
`runtime/harness-home` or another isolated home. The pure cases are the negative
fixture; the live assertion fails with the offending path and the fix command. This
lets the rule be proved red without mutating the developer's environment.

**D4. Do not edit the two slow tests to hide the problem.** The preload fixes them
for free; adding `withHome` calls only to those two files would leave the next test
vulnerable. The one exception is a test that already needs a specific home — those
keep passing it explicitly, and the explicit value wins.

**D5. Wire the three official commands, not a new wrapper.** `test`, `test:coverage`,
and `test:bilingual` each get `--import ./checks/test/preload.mjs`. A wrapper would
duplicate the file globs, the reporters, and the exit-code forwarding; the preload
adds one flag and preserves all three.

## Alternatives

- **One shared temp home for the whole suite.** Rejected: a file that writes to the
  home would leak into the next file; per-file isolation is cheaper to reason about.
- **`withHome` at the top of each test file.** Rejected: 151 files, easy to forget,
  and the failure mode (slow or personal-data read) is silent.
- **Edit only the two measured tests.** Rejected: fixes the symptom, not the fence;
  the next trace-like test inherits the hole.
- **Make the product `sessionsRoot()` ignore the ambient home in tests.** Rejected:
  product code must not know about tests.
- **A shell `DSH_HOME=$(mktemp -d) pnpm test` wrapper.** Rejected: not cross-platform
  and loses the cleanup/guard contract.

## Risks / Trade-offs

- **A test that deliberately reads the real home.** None found; the fixture home is
  the supported way. If one appears, it must build a synthetic home, not the
  developer's.
- **Cleanup races.** A child that outlives its test file could lose its home on exit;
  tests already await their children. A leaked temp dir is harmless and OS-cleaned.
- **Direct `node --test` with `DSH_HOME=~/.dsh` now fails the guard.** Intended: the
  message names `pnpm test` and an isolated home as the two ways out.
- **`--import` propagation differs across Node versions.** The repo pins Node 22 in
  CI; the preload is a no-op if it runs twice, because each process only reads its
  own env.

## Migration Plan

No data migration. Land the pure module, the preload, the guard, the script wiring,
and the README note together. Prove the guard red with `DSH_HOME=$HOME/.dsh` and no
marker, then restore. Archive with `--skip-specs`.
