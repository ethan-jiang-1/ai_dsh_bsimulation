# tests — keyless

`node:test` only. No model, no browser, no child process in the default suite.

| Dir | Role |
|---|---|
| `lib/` | pure state/run/check logic |
| `contracts/` | pack/workspace/process/vendor contracts |
| `cli.test.mjs` | `bsim init/check/advance` skeleton |
| `fixtures/bp/` | sample BP for keyless runs |

Run:

```sh
node --test tests/lib/*.test.mjs tests/contracts/*.test.mjs tests/cli.test.mjs
```

`pnpm test` uses `tsx` for TypeScript imports later; the current tests are
plain `.mjs` and also run with bare `node --test`.
