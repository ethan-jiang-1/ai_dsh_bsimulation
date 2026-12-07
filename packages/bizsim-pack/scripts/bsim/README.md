# scripts/bsim — the product CLI

> Read when: you need to find, add, or change one `bsim` verb.

`cli.mjs` is the permanent bare-Node entry shell; `cli-main.ts` holds the **command table and nothing else**: `parse` → lookup → `command.run`.
All argument handling is `args.mjs`; all behavior is in `src/lib/`. One module per
verb group keeps the table readable, but it also means **a verb's file is not
always named after the verb**. This table is that mapping.

| Module | Verbs |
|---|---|
| `ledger.mjs` | block, decide, feedback, session, trace |
| `lifecycle.mjs` | advance, init, publish, status |
| `archive.mjs` | archive, purge, restore |
| `runs.mjs` | digest, index, list |
| `export.mjs` | export, import |
| `adopt.mjs` | adopt |
| `brief.mjs` | brief |
| `calc.mjs` | calc |
| `check.mjs` | check |
| `clean.mjs` | clean |
| `compat.mjs` | accept-pack |
| `doctor.mjs` | doctor |
| `ingest.mjs` | ingest |
| `migrate.mjs` | migrate-case |
| `pack.mjs` | pack |
| `rerun.mjs` | rerun |
| `research.mjs` | research |
| `setup.mjs` | setup |
| `start.mjs` | start |
| `uninstall.mjs` | uninstall |

Not verbs:

- `cli-main.ts` — the command table and dispatcher loaded live in checkout or compiled into `lib/bsim-cli.js` when installed under `node_modules/`;
- `env.mjs` — profile/home/workspace resolution and the shared setup record readers;
- `profile-patch.mjs` — a small, read-only view of the profile's block-YAML patch;
- `workspace.mjs` — a stable re-export of `src/lib/workspace.mjs` for CLI imports.

Two traps this table exists to close:

- **`bsim trace` lives in `ledger.mjs`.** `src/lib/trace.mjs` is the library that
  derives the projection, not the command. Searching for "trace" reaches the
  library first and stops there.
- **`bsim status` lives in `lifecycle.mjs`**, not in `runs.mjs` with `list`/`index`.
  The split is "phases and publishing" versus "reading the run set".

[tests/contracts/doc-structure.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/doc-structure.spec.mjs) keeps the table equal to `COMMANDS` +
the imports, so a new verb that skips this page fails the suite.

## Adding a verb

1. Implement it in `commands/<group>.mjs` (or a new module when it is its own
   safety boundary, as `migrate` and `clean` are).
2. Add one entry to `COMMANDS` in `cli-main.ts`.
3. Add the row here — the guard fails without it.
4. Add a case to [tests/cli/surface.e2e.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/cli/surface.e2e.mjs) so the help and flag surface is
   pinned.

## See also

- The code map: [src/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/src/README.md)
- The command surface test: [surface.e2e.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/cli/surface.e2e.mjs)
- The dev loop: [dev-loop](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/dev-loop.md)
