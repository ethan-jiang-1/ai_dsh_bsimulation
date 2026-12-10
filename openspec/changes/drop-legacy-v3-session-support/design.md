# Design

## Context

- Plane: deterministic software plane (`packages/bizsim-pack/src/lib/{session-log,publish,trajectory-diagnose,trace}.ts`).
- Checked rejected: `R-021` (fail closed on unsupported session-log generations via one adapter), `R-022` (discover local children authoritatively from parent `subagent/catalog`; never scan `$DSH_HOME/sessions` or cap by mtime). This change tightens `R-022`'s `Instead` clause by removing the pre-catalog legacy bucket fallback rather than reopening any rejected route.

## Goals / Non-Goals

- **Goals**:
  - Support only DSH session format `v4` (`SUPPORTED_GENERATIONS = ['v4']`).
  - Make child-session discovery unconditionally `subagent/catalog`-only with zero workspace-bucket directory scanning.
  - Eliminate hardcoded `v4/v3` string drift in `publish.ts` by sourcing `SUPPORTED_GENERATIONS` from `session-log.ts`.
  - Remove dead `realChildDirs`, `sessionLogGeneration`, `hasCatalog`, and secondary `loadBucketTree` fallback code.
- **Non-Goals**:
  - Do not modify `vendor/dsh/`.
  - Do not alter the exported symbol list of `session-log.ts` (`tests/contracts/module-surface.spec.ts`).
  - Do not alter run-schema (`state.json`) compatibility (`v7..v11`).

## Decisions

1. **Single supported generation (`v4`) with DSH highest-generation resolution**: Set `SUPPORTED_GENERATIONS = ['v4'] as const` in `session-log.ts` and unify directory probing into `inspectSessionDir(dir)` matching `vendor/dsh`'s `resolveGenerationInDirectory` (select numerically highest canonical generation). Consequently:
   - `{v3, v4}` (DSH-migrated session retaining its immutable `v3` predecessor) resolves `v4` with `unsupported: []`.
   - `{v3}`-only, `{v5}`-only, and `{v4, v5}` fail closed with `log: null` and `unsupported: ['v3' | 'v5']` across `resolveSessionLog`, `describeSessionLookup`, `checkTrace`, and `publishRun`.
2. **Single source of truth for generation error text**: Import `SUPPORTED_GENERATIONS` in `publish.ts` so `publishRun` renders `this pack supports ${SUPPORTED_GENERATIONS.join('/')}` (matching `gates/trace.ts`).
3. **Unconditional catalog-only child discovery**:
   - `session-log.ts::readParentCatalog(dir)` returns `string[]` (non-external `subagent/catalog` child IDs); missing or corrupt parent v4 logs return `[]` without scanning siblings.
   - `session-log.ts::childSessionCandidates` resolves only catalog IDs via `findSessionDir(id, sessionsDir)`; `realChildDirs` and `sessionLogGeneration` are deleted.
   - `trajectory-diagnose.ts::loadBucketTree` iterates `lead.catalogChildren` directly and deletes `hasCatalog` plus the legacy fallback loop.

## Alternatives

- Keeping `SUPPORTED_GENERATIONS = ['v4', 'v3']` while dropping only the bucket fallback: rejected because no tracked v3 session fixtures remain, DSH already runs and migrates on v4, and carrying a half-supported v3 generation leaves unnecessary compatibility surface.
- Promote to openspec/rejected/: no (R-021 and R-022 already own the session-log generation fail-closed and catalog-authority invariants; only R-022 Instead wording is tightened to drop the legacy fallback caveat)

## Risks / Trade-offs

- **Trade-off**: An unmigrated historical DSH home containing only `session.v3.jsonl` files will now fail closed with `unsupported log generation (v3); this pack supports v4` (and `bsim publish` still accepts a portable `logs/present.jsonl` receipt when no supported log is present). Opening that session in DSH migrates it to `v4`.

## Migration Plan

none
