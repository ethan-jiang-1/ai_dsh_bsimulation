# Design

## Context

`exportCase` checks `insidePath(source, target)`, and `insidePath` realpaths the target: a
link inside the case resolving outside passes. `writeTar` then writes at the lexical path
(inside). `parse` consumes the next token for every flag. `adopt` resolves `positional[1] ??
''`. `runs.resolveWorkspace` treats only a string as explicit. `workspaceOfInput` refuses a
run set but not a run bundle (a dir with `state.json`). `purgeCase` removes the case before
`appendAudit`. `finalRoute` reads `deliverables/FINAL.md` after `existsSync`, following a
symlink, with no method gate.

## Goals / Non-Goals

- Goal: every command touches the path it names, after validating the invocation.
- Goal: a failed audit never loses the archived case.
- Non-goal: new flags, a different tar format, or a changed archive layout.

## Decisions

1. **Lexical `--out`.** Containment compares the resolved target string to the case root; a
   symlink target is refused outright (lstat), so the outside file is never written and the
   link is never replaced.
2. **A boolean flag set.** `BOOLEAN_FLAGS` names the flags that never take a value; the
   parser assigns `true` without consuming the next token. Valued flags keep the old rule,
   and a valueless valued flag still parses as `true` (each command's own validator rejects
   it, e.g. `--port`).
3. **A missing positional is usage.** `adopt` requires `<caseDir>` before resolving, so a
   cwd run is never the implicit source.
4. **A valueless `--workspace` is usage.** `resolveWorkspace` throws on `true`; the run
   bundle is refused by the shared resolver, so every read and write command shares it.
5. **Audit first.** `purgeCase` appends the audit row before removing the case; a failed
   append names the audit and leaves the case and sidecar.
6. **GET of a regular file.** `finalRoute` answers 405 for any non-GET and lstat's the FINAL;
   a non-regular file is refused without reading.

## Alternatives

- **Change `insidePath`.** It is G17's shared containment check; two other callers rely on
  realpath semantics. The export-specific lexically-first rule is local.
- **A per-command flag spec.** Larger; the shared boolean set is enough for the reported
  flags.
- **Audit row after delete with a rollback.** A rollback of a deleted tree is unreliable;
  ordering is the invariant.

## Risks / Trade-offs

- A boolean flag that a command wanted a value for (none today) would misparse; the set is
  explicit and small.
- A no-workspace deployment's `list` now errors instead of guessing; the message names the
  flag.
- A refused purge leaves an archived case a human must clean; that is safer than losing it.

## Migration Plan

No migration. Land the seven regressions red, change the guards, run the lanes, re-cut, and
archive with the cards.
