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
pnpm test   # node --test tests/lib tests/contracts tests/cli ... (see package.json)
```

`pnpm test` uses `tsx` for TypeScript imports later; the current tests are
plain `.mjs` and also run with bare `node --test`.
