# tests — keyless

`node:test` only. No model and no browser; the CLI suites spawn `bsim` as a
child process with a temp run bundle.

| Dir | Role |
|---|---|
| `lib/` | pure state/run/check logic |
| `contracts/` | product contracts: specs, docs↔code tables, module surfaces, authority text |
| `checks/` | the dev gates and audits themselves (`checks/` infra) |
| `cli/` | end-to-end `bsim` sequences (including init → closed); `surface.test.mjs` holds one test per command or flag |
| `helpers/` | shared run builder, fixtures, CLI runner |
| `fixtures/bp/` | sample BP for keyless runs |

## Find the suite

Load the one row that matches the change; each row is a directory or a small
set of files, not a mandate to read every test.

| Concern | Start here |
|---|---|
| run state, phases, decisions | `lib/state.test.mjs`, `lib/run.test.mjs`, `lib/human-control.test.mjs`, `lib/phase-graph.test.mjs` |
| gates and artifact shape | `lib/gates.test.mjs`, `lib/artifact-gates.test.mjs`, `lib/brief.test.mjs`, `lib/candidate-plan.test.mjs` |
| Basis, sources, scenarios, research | `lib/sources.test.mjs`, `lib/scenario.test.mjs`, `lib/calc.test.mjs`, `lib/research.test.mjs`, `lib/egress.test.mjs` |
| case identity, portability, export | `lib/pack-id.test.mjs`, `lib/compat.test.mjs`, `lib/portability.test.mjs`, `lib/case-tar.test.mjs`, `cli/export.test.mjs` |
| trace and session log | `lib/trace.test.mjs`, `lib/trace-run.test.mjs`, `lib/session-log.test.mjs`, `lib/session-adapter.test.mjs` |
| cockpit | `lib/cockpit.test.mjs`, `lib/cockpit-process.test.mjs`, `contracts/cockpit-*.test.mjs` |
| CLI surface and lifecycle | `cli/surface.test.mjs`, `cli/lifecycle.test.mjs`, `cli/runs.test.mjs` |
| setup, doctor, clean | `cli/setup.test.mjs`, `cli/setup-data.test.mjs`, `installation/setup-doctor-boundaries.test.mjs` |
| dev gates and audits | `checks/*.test.mjs` |
| install and release artifact | `installation/*.test.mjs`, `checks/install-gate.test.mjs` |
| docs / specs / traceability | `contracts/doc-*.test.mjs`, `contracts/spec-trace.test.mjs`, `contracts/module-surface.test.mjs` |

Run:

```sh
pnpm test            # the suite; works from any cwd (roots resolve from the file)
pnpm test:coverage   # same suite with a floor: 90% lines, 75% branches, 90% functions
```

Every file resolves fixtures from `tests/helpers/paths.mjs`, never from
`process.cwd()`. A new suite must keep that property.

The per-file map for the flat `lib/` suite: [tests/lib/README.md](lib/README.md).

Which test proves which requirement: [docs/spec-trace.md](../docs/spec-trace.md)
(kept 1:1 with `openspec/specs/` by `contracts/spec-trace.test.mjs`). A real
session-log fixture also lives at [snapshots/session](../snapshots/session/).
