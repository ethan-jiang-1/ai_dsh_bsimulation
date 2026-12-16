# Design

## Context

- Checked rejected: R-009 (runs strictly under `<workspace>/runs/case-<slug>/`), R-020 (never treat run directories as workspaces).

## Goals / Non-Goals

- Goal: Refuse any workspace path inside an existing run bundle (`bsim init`, `/bizsim/cases/new`, `bsim setup`, `/bizsim/intake/import`), refuse any `withCaseMove` case target inside an existing run bundle, and require CLI `bsim import` targets to sit inside `<workspace>/runs/`.
- Non-Goal: Reject ordinary non-case workspace subdirectories or break `case-export.spec.ts` standalone `importCase()` helpers.

## Decisions

1. `assertNotInsideRunBundle` in `src/lib/workspace.ts` walks strict ancestors checking for `state.json` in `refuseRunSet` and `assertWorkspaceBoundary`.
2. `assertCaseTarget` in `src/lib/paths.ts` walks strict ancestors checking for `state.json`, protecting `importCase`, `adopt`, `migrate`, and `restore --to`.
3. `importCaseCommand` in `scripts/bsim/commands/export.ts` requires `path.basename(parent) === 'runs'` and validates `assertWorkspace(path.dirname(parent))`.

## Alternatives

- Promote to openspec/rejected/: no (completes existing R-009/R-020 containment boundary)

## Risks / Trade-offs

- None; strictly prevents orphan nested runs inside cases.

## Migration Plan

- none
