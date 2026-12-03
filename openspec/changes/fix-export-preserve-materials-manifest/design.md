# Design

## Context

`packages/bizsim-pack/src/lib/case-export.mjs` originally placed `'manifest.json'` in basename `SKIP_NAMES` to prevent a stray root-level `manifest.json` inside a case from colliding with the tar archive's root `MANIFEST_NAME`. Once `bsim init --inbox` introduced `input/materials/manifest.json`, basename-only skipping silently stripped `input/materials/manifest.json` from every exported archive (`BUG-432`).

## Goals / Non-Goals

- **Goals**: Preserve `input/materials/manifest.json` (and any nested non-root `manifest.json`) across `exportCase` → `importCase` with full SHA-256 verification while continuing to exclude root-level `manifest.json`.
- **Non-Goals**: Altering tar archive `MANIFEST_NAME` (`manifest.json`), `manifest.schema`, or `collectCaseFiles` semantics for unrelated callers.

## Decisions

1. Remove `'manifest.json'` from `SKIP_NAMES` in `case-export.mjs` and exclude only `file.path === MANIFEST_NAME` after `collectCaseFiles(...)`, keeping `MANIFEST_NAME` in `manifest.excluded` for backward metadata compatibility.

## Alternatives

- Renaming `input/materials/manifest.json`: rejected — breaks the frozen `intake-ingest-and-convert` contract and existing cases/manifests.

## Risks / Trade-offs

- Negligible: minimal two-line scoping change; a stray root-level symlink named `manifest.json` is now even refused rather than silently skipped.
