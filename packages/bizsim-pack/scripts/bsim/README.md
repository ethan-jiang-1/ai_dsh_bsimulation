# scripts/bsim — the product CLI

> Read when: you need to find, add, or change one `bsim` verb.

`cli.mjs` is the permanent bare-Node entry shell; `cli-main.ts` holds the **command table and nothing else**: `parse` → lookup → `command.run`.
All argument handling is `args.ts`; all behavior is in `src/lib/`. One module per
verb group keeps the table readable, but it also means **a verb's file is not
always named after the verb**. This table is that mapping.

| Module | Verbs |
|---|---|
| `ledger.ts` | block, decide, feedback, journal, session, trace |
| `lifecycle.ts` | advance, init, publish, status |
| `archive.ts` | archive, purge, restore |
| `runs.ts` | digest, index, list |
| `export.ts` | export, import |
| `adopt.ts` | adopt |
| `basis.ts` | basis |
| `brief.ts` | brief |
| `calc.ts` | calc |
| `check.ts` | check |
| `clean.ts` | clean |
| `diff.ts` | diff |
| `compat.ts` | accept-pack |
| `doctor.ts` | doctor |
| `ingest.ts` | ingest |
| `method.ts` | method, methods |
| `migrate.ts` | migrate-case |
| `pack.ts` | pack |
| `panel.ts` | panel |
| `rerun.ts` | rerun |
| `research.ts` | research |
| `scaffold.ts` | scaffold |
| `setup.ts` | setup |
| `start.ts` | start |
| `uninstall.ts` | uninstall |

Not verbs:

- `cli-main.ts` — the command table and dispatcher loaded live in checkout or compiled into `lib/bsim-cli.js` when installed under `node_modules/`;
- `env.ts` — profile/home/workspace resolution and the shared setup record readers;
- `profile-patch.ts` — a small, read-only view of the profile's block-YAML patch;
- `workspace.ts` — a stable re-export of `src/lib/workspace.ts` for CLI imports.

Two traps this table exists to close:

- **`bsim trace` lives in `ledger.ts`.** `src/lib/trace.ts` is the library that
  derives the projection, not the command. Searching for "trace" reaches the
  library first and stops there.
- **`bsim status` lives in `lifecycle.ts`**, not in `runs.ts` with `list`/`index`.
  The split is "phases and publishing" versus "reading the run set".

[tests/contracts/doc-structure.spec.ts](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/doc-structure.spec.ts) keeps the table equal to `COMMANDS` +
the imports, so a new verb that skips this page fails the suite.

## Adding a verb

1. Implement it in `commands/<group>.ts` (or a new module when it is its own
   safety boundary, as `migrate` and `clean` are).
2. Add one entry to `COMMANDS` in `cli-main.ts`.
3. Add the row here — the guard fails without it.
4. Add a case to [tests/cli/surface.e2e.ts](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/cli/surface.e2e.ts) so the help and flag surface is
   pinned.

## See also

- The code map: [src/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/src/README.md)
- The command surface test: [surface.e2e.ts](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/cli/surface.e2e.ts)
- The dev loop: [dev-loop](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/dev-loop.md)
