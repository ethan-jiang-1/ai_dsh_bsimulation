# tests — keyless

`node:test` only. No model and no browser; the CLI suites spawn `bsim` as a
child process with a temp workspace and one `runs/case-<slug>` run bundle.

| Dir | Role |
|---|---|
| `lib/` | grouped state/run/check logic (`state/`, `gates/`, `evidence/`, `case/`, `host/`, `cockpit/`, `core/`) |
| `contracts/` | product contracts: specs, docs↔code tables, module surfaces, authority text |
| `checks/` | the dev gates and audits themselves (`checks/` infra) |
| `cli/` | end-to-end `bsim` sequences (including init → closed); `surface.test.mjs` holds the command/flag surface |
| `installation/` | install *logic* against a fake host: home resolution, profile patch, and setup/doctor boundaries. The **real** tarball install is the `pack-install` gate in `pnpm verify`; the test suite does not re-run it |
| `helpers/` | shared run builder, fixtures, CLI runner |
| `fixtures/bp/` | sample BP for keyless runs |

## Test types

| Type | Directory | Runner | Needs |
|---|---|---|---|
| library behavior | `lib/` | `pnpm test` | none for most; the suites listed under "Suites that drive the CLI" in [tests/lib/README.md](lib/README.md) spawn `bsim` and need a temp workspace |
| contract | `contracts/` | `pnpm test` | none |
| CLI | `cli/` | `pnpm test` | a temp workspace + run; these test the command surface itself, not a library rule |
| installation logic | `installation/` | `pnpm test` | temp `DSH_HOME`; a fake `dsh`, not a real install |
| dev-gate | `checks/` | `pnpm test` | temp repo fixtures |
| live probe | `../probes/` | manual / scheduled | Chrome and/or a model; **not** part of `pnpm test` |
| real DOM | `../probes/e2e/dom-replay.mjs` | `pnpm test:page` | Chrome only; no DSH/model |
| real DSH page | `../probes/e2e/dsh-page.mjs` | `pnpm test:page:dsh` | npm dsh (tested on rc.5) + Chrome; no model; green on 2026-11-03 (renders the case document in a real host; CI runs it on dispatch only) |

The fake hooks runtime (`helpers/client-hooks.mjs`) is a data-flow harness, not a
renderer: its tests are `accepted-contract consistency`, not the `ui` seam's
deterministic proof. The real-entry proof is `probes/e2e/dom-replay.mjs`.

## Cost classes

Each asset should be the cheapest class that can falsify its claim:

| Class | What it is | Budget | Typical proof |
|---|---|---|---|
| U unit | in-process, small fixture | < 50ms | parsing, state transitions, gate rules, text contracts |
| I integration | temp fs / fake host, no spawn | < 500ms | wiring, atomic writes, routes |
| C process | spawn `bsim` / a child | < 3s | command surface, exit codes, stderr, concurrency |
| D entry | real browser / real host | < 60s, one per seam | mount/render at the real entry only |
| E release | real tarball / install / upgrade | minutes, release only | install, upgrade, uninstall, artifact identity |

Start at the lowest class. D is only for "does the real entry exist and work";
one per seam (`dom-replay` for `ui`, `dsh-page` on dispatch). Add a D asset only
when you can name the claim U/I cannot falsify; a fixture mount is
`accepted-contract consistency`, not `deterministic test`
([evaluation](../docs/evaluation.md)).

## Find the suite

Load the one row that matches the change; each row is a directory or a small
set of files, not a mandate to read every test.

| Concern | Start here |
|---|---|
| run state, phases, decisions | `lib/state/` |
| gates and artifact shape | `lib/gates/` |
| Basis, sources, scenarios, research | `lib/gates/sources.test.mjs`, `lib/gates/scenario.test.mjs`, `lib/core/calc.test.mjs`, `lib/evidence/research.test.mjs`, `lib/evidence/egress.test.mjs` |
| case identity, portability, export | `lib/case/`, `cli/export.test.mjs` |
| trace and session log | `lib/evidence/` |
| cockpit | `lib/cockpit/`, `contracts/cockpit-*.test.mjs` |
| bilingual UI / locale regression | `pnpm test:bilingual` (locale metadata vs dictionaries, tab/form copy, presets/reference, pack, init language) |
| CLI surface and lifecycle | `cli/surface.test.mjs`, `cli/lifecycle.test.mjs`, `cli/runs.test.mjs` |
| setup, doctor, clean | `cli/setup.test.mjs`, `cli/setup-data.test.mjs`, `installation/setup-doctor-boundaries.test.mjs` |
| dev gates and audits | `checks/*.test.mjs` |
| install and release artifact | `installation/*.test.mjs`; the real tarball install is the `pack-install` verify gate; tests cover the install logic only |
| docs / specs / traceability | `contracts/doc-*.test.mjs`, `contracts/spec-trace.test.mjs`, `contracts/module-surface.test.mjs` |

Run:

```sh
pnpm test            # the suite; works from any cwd (roots resolve from the file)
pnpm test:bilingual  # fast zh/en regression: dictionaries, tab/form copy, presets, pack (~3s)
pnpm test:coverage   # same suite with the floor from package.json
```

Both commands write a JUnit report to `runtime/reports/test/junit.xml` (local,
gitignored); `pnpm verify` writes `runtime/reports/verify/<ISO>.json`.

The JUnit reporter is `checks/report/junit.mjs`, not Node's built-in one, for
one reason: attribution. A case carries `classname="<test file>"` and each
file is its own `<testsuite>`, so a red run answers "which file do I open?"
without grepping 130 files. Node's built-in reporter stamps every case
`classname="test"`.

Local gates are tiered: every commit runs `pnpm verify:fast` (no
`pack-artifact`/`pack-install`); `pre-push` runs `pnpm verify` + `pnpm test`; CI
runs `verify` + `test:coverage`. The real tarball install is `pack-install` in
`pnpm verify`; the test suite does not re-run it.

**Hermetic home.** `pnpm test` (and `test:coverage` / `test:bilingual`) preloads
`checks/test/preload.mjs`, so every test file gets its own empty temp `DSH_HOME`
marked by `BSIM_TEST_HOME`; `tests/checks/test-home.test.mjs` fails when a test
process sees the developer's global `~/.dsh`. A test that needs session logs
passes a home explicitly with `withHome` — never the developer's home. Running
`node --test` directly with `DSH_HOME=~/.dsh` is refused on purpose; use an
isolated home or the `pnpm test` entry.

Every file resolves fixtures from `tests/helpers/paths.mjs`, never from
`process.cwd()`. A new suite must keep that property.

A new suite must also live under one of the five directories the `test` script
names (`installation/`, `lib/<group>/`, `contracts/`, `checks/`, `cli/`).
`tests/checks/suite-discovery.test.mjs` walks `tests/**` and fails when a
`.test.mjs` file exists that no glob reaches — otherwise a test can be written,
reviewed, and never run.

**What the floor measures, and what it does not.** `pnpm test:coverage` scopes
instrumentation to `packages/bizsim-pack/**` — the shipped product — so the
printed number is product coverage, not a pool that includes the test corpus
itself. Repo tooling (`checks/`, `probes/`) is measured by its own tests, not
by this floor. `packages/bizsim-pack/src/client/client.js` is **not**
instrumented: the client is loaded as text (`new Function`), so the client half
of the product has no coverage number; its contracts are pinned by
`tests/contracts/client-parts.test.mjs` and the cockpit document tests instead.
Keep the `--test-coverage-include` scope in place; without it the same run counts
the test corpus and reports a comfortable number that means nothing
(`tests/checks/coverage-scope.test.mjs` fails if the scope is dropped).

Branch coverage is the binding constraint: the reported branch number sits a
fraction of a point above the floor declared in `package.json`, so a change that
drops a branch is expected to add a test, not to lower the floor. Neither number
is restated here — `pnpm test:coverage` prints both.

The per-group map for `lib/`: [tests/lib/README.md](lib/README.md).

Which test proves which requirement: [docs/spec-trace.md](../docs/spec-trace.md)
(kept 1:1 with `openspec/specs/` by `contracts/spec-trace.test.mjs`). A real
session-log fixture also lives at [snapshots/session](../snapshots/session/).

Coverage excludes generated `bsim-data-*` temporary fixture trees; they are copies, not source.
