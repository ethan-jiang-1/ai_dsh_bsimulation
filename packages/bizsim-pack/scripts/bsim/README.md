# scripts/bsim — the product CLI

> Read when: you need to find, add, or change one `bsim` verb.

`cli.mjs` is a **command table and nothing else**: `parse` → lookup → `command.run`.
All argument handling is `args.mjs`; all behavior is in `lib/`. One module per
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
| `migrate.mjs` | migrate-case |
| `pack.mjs` | pack |
| `rerun.mjs` | rerun |
| `research.mjs` | research |
| `setup.mjs` | setup |
| `start.mjs` | start |
| `uninstall.mjs` | uninstall |

Two traps this table exists to close:

- **`bsim trace` lives in `ledger.mjs`.** `src/lib/trace.mjs` is the library that
  derives the projection, not the command. Searching for "trace" reaches the
  library first and stops there.
- **`bsim status` lives in `lifecycle.mjs`**, not in `runs.mjs` with `list`/`index`.
  The split is "phases and publishing" versus "reading the run set".

`tests/contracts/doc-structure.test.mjs` keeps the table equal to `COMMANDS` +
the imports, so a new verb that skips this page fails the suite.

## Adding a verb

1. Implement it in `commands/<group>.mjs` (or a new module when it is its own
   safety boundary, as `migrate` and `clean` are).
2. Add one entry to `COMMANDS` in `cli.mjs`.
3. Add the row here — the guard fails without it.
4. Add a case to `tests/cli/surface.proc.test.mjs` so the help and flag surface is
   pinned.

## See also

- The code map: [src/README](../../src/README.md)
- The command surface test: [surface.test.mjs](../../../../tests/cli/surface.proc.test.mjs)
- The dev loop: [60-dev-loop](../../../../docs/guides/60-dev-loop.md)
