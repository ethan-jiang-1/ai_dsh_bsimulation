# Design

## Context

`bsim` registers 31 top-level commands (plus 4 `research` subcommands) in `packages/bizsim-pack/scripts/bsim/cli.mjs`. Previously, `cli.mjs` called a command-blind `parse(raw)` using a single global `BOOLEAN_FLAGS` set in `args.mjs`, and each command separately called `allowFlags(flags, [...])` and manually checked `flags.<name>`. Every new flag created two synchronization obligations: registering boolean flags in `BOOLEAN_FLAGS` and avoiding raw `flags.<name>` coercion in every command handler.

## Goals / Non-Goals

- **Goals:**
  - Make each command's `flags` object the single source of truth for allowed flags, boolean vs valued arity, required flags, and removed-flag migration errors.
  - Enforce parsing once in `cli.mjs` via `parseCommand(argv, schema)` and re-enforce object shape via `validateFlags(flags, schema)` for direct `command.run(...)` callers.
  - Export `COMMANDS` from `cli.mjs` (guarding `main()` behind direct-entry check) so a dynamic matrix test automatically covers every current and future command and flag.
  - Add a CLI wiring mutant to `checks/mutants/run.mjs` proving the test matrix catches parser bypasses.
- **Non-Goals:**
  - Changing `doctor --port <bad-value>` reporting (a valued bad string such as `--port nope` or `--port 0` still reaches `doctor` so it prints `FAIL port`; only a valueless `--port` exits 2 at parse time).
  - Introducing external CLI frameworks (`commander`, `yargs`, etc.).
  - Changing any existing valid CLI syntax or output format.

## Decisions

1. **Command-first dispatch in `cli.mjs`**: Identify `raw[0]` (and `raw[1]` for `research` subcommands) before parsing flags, keeping `--which`, `help`, and `--help` handled first. Every command (and `research` subcommand) MUST declare `flags: { [name]: { type: 'boolean' | 'string' | 'removed', ... } }`.
2. **Schema entry shape**:
   - `{ type: 'boolean' }`: never consumes the next token; sets `flags[key] = true`; rejects non-boolean values in `validateFlags`.
   - `{ type: 'string', role?: 'workspace' | 'outFile', allowNumber?: boolean, missingMessage?: string }`: in `parseCommand`, requires a non-empty, non-`--*` next token (otherwise throws `missingMessage ?? 'missing --<key> <value>'`); in `validateFlags`, rejects `boolean` (`true`) and blank strings (accepting `number` only when `allowNumber: true`, preserving direct `setup.run({ flags: { port: 0 } })` unit tests). `role: 'outFile'` targets refuse symlinks (`lstatSync`) before writing; `role: 'workspace'` flags refuse a run bundle as a workspace.
   - `{ type: 'removed', message: string }`: immediately throws `new Error(message)` whether passed with or without a value, preserving `setup`'s migration errors.
3. **Delete `BOOLEAN_FLAGS` and `allowFlags`**: Leaving the old global set around would keep a dead second source of truth. Keep `requireDir`, `requireText`, `optionalText`, and `statusOf` exported for command ergonomics.
4. **Usage-to-schema parity check**: The dynamic matrix checks that every non-removed flag in `command.flags` appears as `--<flag>` in `command.usage` (except `research` whose top-level usage summarizes subcommands, checked per subcommand), preventing help text and schema from drifting.

## Alternatives

- **Keep global `BOOLEAN_FLAGS` and add `--events` + patch each command**: Rejected. Leaves the synchronization obligation intact; the next added boolean or valued flag would reproduce `BUG-149`/`BUG-170`/`BUG-172` again.
- **Use `node:util` `parseArgs`**: Considered, but `parseArgs` does not natively support per-flag custom `removed` migration errors, `bsim`'s `--flag` error message contract, or direct `command.run({ flags })` object validation; a ~70-line declarative `parseCommand` + `validateFlags` in `args.mjs` is simpler, zero-dependency, and preserves exact error contracts.

## Risks / Trade-offs

- **Negative numeric values**: `bsim` currently has no flag that takes negative numbers; rejecting `--*` as a missing flag value preserves existing `parse()` behavior while allowing single-dash values if ever needed.
- **Direct `command.run()` tests**: Existing tests in `tests/cli/commands-errors.e2e.mjs` call `setup.run({ flags: { port: 0 } })` and `doctor.run({ flags: { ... } })` directly without `cli.mjs`; `validateFlags` ensures direct callers also enforce the same schema.

## Migration Plan

All changes land atomically in this single change, followed by `pnpm test:census`, `pnpm export-dist` (re-cut 0.5.6 manifest/manual), full `pnpm test`, `pnpm verify`, and `pnpm test:mutants`.
