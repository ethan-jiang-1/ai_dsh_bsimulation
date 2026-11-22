# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-207 | a positional the command does not take, or `clean` without `--home` | the command acts on the ambient home/workspace and deletes its record | `tests/cli/target-argument.e2e.mjs` :: `an extra positional argument is refused instead of retargeting the command` |
| BUG-209 | `restore --to` / `migrate-case` target outside a run set | a case bundle is created where nothing lists it | `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a target outside a run set` |

## Context

`parseCommand` collects every non-flag token; nothing counts them. Targets
resolved through `resolveHome`/`resolveWorkspace` fall back to `DSH_HOME`, the
setup record, or the cwd, so a dropped path silently retargets the command. Case
creation elsewhere is guarded by `assertCaseTarget` (protected roots only), not
by the run-set location.

## Goals / Non-Goals

Goals: one arity rule enforced at dispatch; an explicit `--home` for the two
deleting commands; a case created by restore/migrate lives under a run set.

Non-goals: new flags, changes to legal invocations, `import`'s target rule, or
the output format of any command.

## Decisions

1. **Arity is declared, not inferred.** Each command carries `positionalMax` next
   to its `usage`; `main()` calls `assertPositionalLimit` before `run()`. A table
   test compares every declaration with its usage line, so a new argument cannot
   appear without a count.
2. **Refusal order keeps safety first.** `clean` checks `--yes` before `--home`,
   so "without --yes" still names the confirmation, not the path; `restore`
   keeps the protected-root check before the run-set shape, so a target inside
   `$DSH_HOME` is still refused as protected.
3. **The run-set rule is a location predicate.** `assertRunSetChild` requires the
   target's parent to be `runs`; the default restore path already satisfies it,
   so only `--to` and `migrate-case` change behavior.
4. **`import` stays out of scope.** Its target rule deserves its own evidence;
   the card records it as a residual.

## Alternatives

- **Derive arity from usage text** (lost): the usage string is prose with
  `[--flag <v>]` groups; a declaration plus a table test is simpler and exact.
- **Reject only the two dangerous commands** (lost): `index <path>` has the same
  silent retarget; the rule belongs at dispatch.
- **Require every command to name its target explicitly** (lost): most commands
  legitimately default (`status` uses the cwd); only deleting/creating commands
  need the explicit form.

## Risks / Trade-offs

- A caller that passed a path positionally to `init`/`index` now gets an error
  instead of a silent fallback; that is the intent (and the removed `init`
  positional form was already documented as gone).
- `migrate-case` into a run root (`.../runs`) is now refused earlier with the
  run-set message; the existing test asserts a refusal either way.

## Migration Plan

No migration; legal invocations are unchanged.

## Open Questions

none.
