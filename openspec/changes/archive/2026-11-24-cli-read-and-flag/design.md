# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-271` | `runs/INDEX.md` is a directory or unreadable | `bsim index` throws a raw fs error | `tests/cli/runs.e2e.mjs :: index refuses a directory or unreadable INDEX.md with a named error` |
| `BUG-272` | `--tail abc` | the value reaches the renderer and falls back silently | `tests/cli/commands-errors.e2e.mjs :: trace refuses a non-integer tail value` |

## Context

`index.run` read `INDEX.md` inside `exists()` and let the read throw; `trace` passed `flags.tail` through and the renderer defaulted it.

## Goals / Non-Goals

- Goals: a named refusal for a wrong-kind index and a malformed tail.
- Non-Goals: the index body, the trace body, other flags.

## Decisions

- `index` asks `caseFiles.kind` (the shared classifier) and refuses any non-`file` kind with the path and the kind.
- `trace` validates `--tail` as `^\d+$` before `requireDir`, so the error names the flag rather than a later symptom.

## Alternatives

- Catching the read error: rejected — it would still read a directory's content path and the message would lose the kind.
- Letting the renderer default: rejected — that is the bug.

## Risks / Trade-offs

- `--tail -1` is now refused instead of defaulted; a negative tail is meaningless.

## Migration Plan

- None.
