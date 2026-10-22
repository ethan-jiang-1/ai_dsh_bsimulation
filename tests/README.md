# tests — keyless

`node:test` only. No model and no browser; the CLI suites spawn `bsim` as a
child process with a temp run bundle.

| Dir | Role |
|---|---|
| `lib/` | pure state/run/check logic |
| `contracts/` | repo gates, framework, authority text, snapshots |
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

`pnpm test` uses `tsx` for TypeScript imports later; the current tests are
plain `.mjs` and also run with bare `node --test`.
