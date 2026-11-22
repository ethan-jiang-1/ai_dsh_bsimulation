# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-203 | `runs/.gitignore` or `runs/.bizsim.json` is a dangling symlink | the write follows it and creates a file outside the project | `tests/cli/init-workspace.e2e.mjs` :: `a dangling run-set bootstrap symlink is not followed` |

## Context

The one-shot bootstrap writes predate the workspace containment work. They use
`existsSync` (false for a dangling link) and an unflagged `writeFileSync` (which
follows the link). The run-set refusal (BUG-193) checks `runs/` itself, not the
two files inside it.

## Goals / Non-Goals

Goals: a symlink at either bootstrap name is refused by name before any write;
nothing outside the workspace is created; a normal first run keeps writing both
once.

Non-goals: a new bootstrap file, a change to the `runs/` refusal, or a change to
case creation.

## Decisions

1. **`lstat` before write.** `ensureRunsDir` and `writeRunSetMarker` inspect the
   leaf: a symlink throws naming the link; an existing regular file is kept
   (`.gitignore` may carry user additions; the marker is never rewritten); a
   missing leaf is created.
2. **Refuse, do not skip.** Skipping a symlinked `.gitignore` would leave a
   tampered run set in place silently; the command fails closed and the message
   names the file to replace.
3. **The requirement is additive.** `deployment` owns workspace writes; a new
   requirement is clearer than stuffing the rule into the long run-set
   requirement, whose description is already near the validation limit.
4. **One test, two sites.** The e2e test covers a dangling `.gitignore` and a
   symlinked marker in separate workspaces.

## Alternatives

- **Write with `flag: 'wx'` and ignore EEXIST** (lost): a dangling symlink yields
  EEXIST, so the outside target is never written — but the tampered link stays
  and the command silently proceeds; the refusal is the honest behavior.
- **`realpath` the leaf** (lost): the leaf does not exist for a dangling link.

## Risks / Trade-offs

- A workspace with a symlinked bootstrap file must have it replaced before
  `bsim init`; the message says so.
- The `.gitignore` write remains one-shot; user edits are never overwritten.

## Migration Plan

No migration. A normal workspace behaves identically.
