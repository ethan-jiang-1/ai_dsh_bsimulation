# tests — keyless

`node:test` only. No model and no browser; the CLI suites spawn `bsim` as a
child process with a temp workspace and one `runs/case-<slug>` run bundle.

| Dir | Role |
|---|---|
| `lib/` | grouped state/run/check logic (`state/`, `gates/`, `evidence/`, `case/`, `host/`, `cockpit/`, `core/`) |
| `contracts/` | product contracts: specs, docs↔code tables, module surfaces, authority text |
| `checks/` | the dev gates and audits themselves (`checks/` infra) |
| `cli/` | end-to-end `bsim` sequences (including init → closed); `surface.test.mjs` holds the command/flag surface |
| `installation/` | temp `DSH_HOME`/pack install, profile resolution, and setup/doctor boundaries |
| `helpers/` | shared run builder, fixtures, CLI runner |
| `fixtures/bp/` | sample BP for keyless runs |

## Test types

| Type | Directory | Runner | Needs |
|---|---|---|---|
| unit | `lib/` | `pnpm test` | none |
| contract | `contracts/` | `pnpm test` | none |
| CLI | `cli/` | `pnpm test` | a temp workspace + run |
| installation | `installation/` | `pnpm test` | temp `DSH_HOME`/pack |
| dev-gate | `checks/` | `pnpm test` | temp repo fixtures |
| live probe | `../probes/` | manual / scheduled | Chrome and/or a model; **not** part of `pnpm test` |
| real DOM | `../probes/e2e/dom-replay.mjs` | `pnpm test:page` | Chrome only; no DSH/model |
| real DSH page | `../probes/e2e/dsh-page.mjs` | `pnpm test:page:dsh` | npm dsh (pinned rc.3) + Chrome; no model; see the probe's known limit |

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
| CLI surface and lifecycle | `cli/surface.test.mjs`, `cli/lifecycle.test.mjs`, `cli/runs.test.mjs` |
| setup, doctor, clean | `cli/setup.test.mjs`, `cli/setup-data.test.mjs`, `installation/setup-doctor-boundaries.test.mjs` |
| dev gates and audits | `checks/*.test.mjs` |
| install and release artifact | `installation/*.test.mjs`, `checks/install-gate.test.mjs` |
| docs / specs / traceability | `contracts/doc-*.test.mjs`, `contracts/spec-trace.test.mjs`, `contracts/module-surface.test.mjs` |

Run:

```sh
pnpm test            # the suite; works from any cwd (roots resolve from the file)
pnpm test:coverage   # same suite with the floor from package.json

Both commands write a JUnit report to `runtime/reports/test/junit.xml` (local,
gitignored); `pnpm verify` writes `runtime/reports/verify/<ISO>.json`.
```

Every file resolves fixtures from `tests/helpers/paths.mjs`, never from
`process.cwd()`. A new suite must keep that property.

**What the floor measures.** `pnpm test:coverage` instruments every file the run
loads, including the test corpus (~17.6k lines at ~100%), so its printed
95.8/86.0/96.0 is *suite-inclusive*. On 2026-11-03 the same tests restricted to
non-test source read 92.0/**82.1**/95.2 (branch would miss the 85 floor) and the
pack alone read 96.1/85.3/97.1. Cite the configured number as "the command's
number", not as source coverage; `src/client/client.js` is never instrumented
(it is loaded as text). A source-scoped floor is an open gap, not a solved one.

The per-group map for `lib/`: [tests/lib/README.md](lib/README.md).

Which test proves which requirement: [docs/spec-trace.md](../docs/spec-trace.md)
(kept 1:1 with `openspec/specs/` by `contracts/spec-trace.test.mjs`). A real
session-log fixture also lives at [snapshots/session](../snapshots/session/).

Coverage excludes generated `bsim-data-*` temporary fixture trees; they are copies, not source.
