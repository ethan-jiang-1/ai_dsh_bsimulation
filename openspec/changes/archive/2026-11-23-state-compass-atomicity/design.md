# Design

## Context

`mutateState` holds the run lock and updates both `state.json` (authoritative state) and `CURRENT.md` (derived compass). Previously it wrote `state.json` before calling `writeCurrent`, so a `deriveCompass` failure (`GrammarError` G18 on `frame/GOAL.md`) aborted the call after `state.json` was already committed.

## Goals / Non-Goals

- Goals: compute `deriveCompass(runDir, next)` after `validateState(next)` and commit both `state.json` and `CURRENT.md` via `writeTransaction`.
- Non-Goals: no change to `deriveCompass` content or `readState` validation.

## Decisions

- Use `writeTransaction(runDir, [{ file: 'state.json', ... }, { file: 'CURRENT.md', ... }])` after `validateState` and `deriveCompass` so both read failures in `deriveCompass` and write/symlink failures on `CURRENT.md` leave `state.json` untouched.

## Alternatives

- `deriveCompass` before `writeStateAtomic` alone without `writeTransaction`: rejected because a symlinked `CURRENT.md` could still fail after `state.json` commits.

## Risks / Trade-offs

- Low risk: `writeTransaction` preserves existing modes and rolls back cleanly on rename failure.

## Migration Plan

- None required.
