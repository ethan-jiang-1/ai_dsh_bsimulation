# Design

## Context

`rotateRunIterationDirs` moves `dirs` (`assessment`, `candidates`, `pev`, `panel`, `scenarios`, ...) into `history/iter-<old>` and copies fresh templates. When `history/iter-<old>/<dir>` already existed (e.g., `history/iter-0/panel`), `renameSync` threw `ENOTEMPTY` mid-loop after earlier directories had already been moved out of the case root.

## Goals / Non-Goals

- Goals: preflight `history/iter-<old>` for non-directory or child entry collisions before any move, and roll back any `moved`/`copied` entries on failure using `GrammarError(RULE.TRANSACTION, ...)`.
- Non-Goals: no change to template copy list or `rerun` CLI arguments.

## Decisions

- Preflight via `lstatSync` on `history` and each `path.join(history, name)` for `name in present`, plus track `moved` and `copied` arrays in `try/catch` to reverse renames and remove newly created `history` if empty on failure.

## Alternatives

- `none: preflight + rollback in rotateRunIterationDirs is the minimal G20 transaction fix`.

## Risks / Trade-offs

- Low risk: no change when `history/iter-<old>` does not collide.

## Migration Plan

- None required.
