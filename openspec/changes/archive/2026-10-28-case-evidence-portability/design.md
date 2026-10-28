# Design

## Context

`appendCheckLog` writes the detail verbatim, and `fail()` puts the absolute
receipt path (and, since D76, the resolved log path) into it. `writeTrace`
writes `traceRun` verbatim, and `logLine` falls back to `lookup.sessions` — an
absolute path, and the expanded `~/.dsh/sessions` when `DSH_HOME` is unset.
Both files travel in the export tar, so the leak is portable.

## Goals / Non-Goals

- Goal: one chokepoint that makes persisted evidence text portable.
- Goal: the operator-facing error still names the real file.
- Non-goal: rewriting every gate's message, scrubbing at export time, or
  normalizing historical rows.

## Decisions

- **Sanitize at the write boundary, not in the message builders.** There are
  many `fail()` call sites and gate errors; only two functions persist evidence
  into a case. A boundary helper cannot be forgotten by the next gate.
- **Replacement order matters.** Case root first (it may sit under the home or
  under `$DSH_HOME`), then `DSH_HOME`, then `os.homedir()`. Case-root
  replacement uses both `path.resolve(runDir)` and `canonicalPath(runDir)` so a
  symlinked case matches.
- **Tokens instead of removal.** `$DSH_HOME/sessions/…` and `~` keep the row
  useful; deleting the location would make a failed gate harder to act on.
- **`TRACE.md` is derived, so the transform is idempotent.** Re-writing a trace
  from an already-portable row yields the same text because the tokens contain no
  absolute path.

## Alternatives

- **Rewrite each gate error to relative paths.** Rejected: easy to miss one, and
  gate errors are also used on stdout where the absolute path is helpful.
- **Scrub on export only.** Rejected: the case on disk would still leak, and
  `archive` / `purge` / manual copies bypass export.
- **Store paths relative everywhere in state.** Rejected: state has no paths, and
  relative resolution would need a base that a moved case can change.

## Risks / Trade-offs

- [Over-replacement of a short home string] → Only the three known roots are
  replaced; a home path is by definition a prefix of the machine's paths, so a
  false positive is unlikely and harmless in an evidence row.
- [A user legitimately wants the absolute path in a check row] → The CLI output
  still prints it; the persisted copy is the portable one.
- [Older cases keep absolute rows] → No migration; new writes are clean and the
  export claim holds for new artifacts.

## Migration Plan

None. This changes only text written after the pack upgrade. Existing
`logs/checks.md` and `TRACE.md` rows keep their old content; regenerating a trace
cleans it.
