# tests — keyless

`node:test` only. No model and no browser; the CLI suites spawn `bsim` as a
child process with a temp run bundle.

| Dir | Role |
|---|---|
| `lib/` | pure state/run/check logic |
| `contracts/` | product contracts: specs, docs↔code tables, module surfaces, authority text |
| `checks/` | the dev gates and audits themselves (`checks/` infra) |
| `cli/` | end-to-end `bsim` sequences (including init → closed) |
| `cli.test.mjs` | one test per CLI command or flag |
| `helpers/` | shared run builder, fixtures, CLI runner |
| `fixtures/bp/` | sample BP for keyless runs |

Run:

```sh
pnpm test            # the suite; works from any cwd (roots resolve from the file)
pnpm test:coverage   # same suite with a floor: 90% lines, 75% branches, 90% functions
```

Every file resolves fixtures from `tests/helpers/paths.mjs`, never from
`process.cwd()`. A new suite must keep that property.

Which test proves which requirement: [docs/spec-trace.md](../docs/spec-trace.md)
(kept 1:1 with `openspec/specs/` by `contracts/spec-trace.test.mjs`). A real
session-log fixture also lives at [snapshots/session](../snapshots/session/).
