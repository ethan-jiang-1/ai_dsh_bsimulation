# Design: bare-uuid-subagent-session-discovery

## Context

In DSH v4, root sessions use `session-<uuid>` while subagent sessions created by `@deepseek-ai/dsh-tool-subagent` use bare UUIDs (`<uuid>`). `trace.mjs` already scans subdirectories without prefix assumptions, whereas `session-log.mjs` (`SESSION_ID = /^session-[A-Za-z0-9-]+$/`) and `pev.mjs` (`/^session-/`) hardcoded the `session-` prefix, duplicating an outdated assumption across two owners.

## Goals / Non-Goals

- **Goal**: Unify session id recognition into one exported predicate `isSessionId` in `session-log.mjs` accepting `session-[A-Za-z0-9-]+` and standard UUIDs (`8-4-4-4-12` hex), and reuse it in `pev.mjs`.
- **Non-Goal**: Do not accept arbitrary directory names (e.g., `logs`, `.git`, `notes`) as session ids, and do not change `attachSession` root session format.

## Decisions

- Export `isSessionId(sessionId)` from `packages/bizsim-pack/src/lib/session-log.mjs` and update `tests/contracts/module-surface.spec.mjs` to include it, deleting the duplicated `/^session-/` check in `packages/bizsim-pack/src/lib/gates/pev.mjs`.

## Alternatives

- Keeping `validSessionId` private and duplicating the UUID regex in `pev.mjs`: rejected because duplicating format predicates causes drift (CHARTER / bug-fix class graduation).

## Risks / Trade-offs

- A random directory whose name is not a UUID or `session-*` continues to be ignored; symlinks and `..` remain blocked by `realChildDirs` and `insidePath`.

## Migration Plan

- Pure additive format support; existing `session-*` logs continue working identically.
