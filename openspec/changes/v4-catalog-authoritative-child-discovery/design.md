# Design: v4-catalog-authoritative-child-discovery

## Context

In pinned `vendor/dsh` (`dsh-v0.2.1-rc.5`), format v4 establishes a parent-owned completeness invariant for direct child subagents:
- `vendor/dsh/packages/subagent/subagent/src/manager.ts:467` unconditionally appends `subagent/catalog` via `establishCatalogChild` whenever any local child subagent is created.
- `vendor/dsh/packages/session/session-format-v3-to-v4/src/migration.ts:155-172` backfills `subagent/catalog` for every historical v3 child during v3→v4 migration.
- `vendor/dsh/packages/api/session-controller/src/client/sessions/{service,manager}.ts` discovers children exclusively from `subagentCatalog`, never by scanning sibling directories in a workspace bucket.

`session-log.mjs::readParentCatalog` previously conflated "format v3 log without catalog" with "format v4 log with zero children (zero `subagent/catalog` events)", falling back to `realChildDirs(path.dirname(parentDir))` on every childless v4 Lead session. `trajectory-diagnose.mjs::loadBucketTree` carried a second copy of the same fallback.

## Goals / Non-Goals

- **Goals:**
  - Make `session-log.mjs::childSessionCandidates` strictly catalog-authoritative for all DSH v4 logs (`session.v4.jsonl` / `session.v4.jsonl.zstd`), guaranteeing O(1) file opens (0 sibling logs opened) regardless of workspace bucket size `N`.
  - Keep single-bucket fallback exclusively for legacy pre-catalog DSH v3 logs (`session.v3.jsonl` / `session.v3.jsonl.zstd`) that carry no `subagent/catalog` events.
  - Eliminate the duplicate workspace-bucket scan in `trajectory-diagnose.mjs::loadBucketTree` by delegating non-catalog candidate discovery to `childSessionCandidates`.
  - Update `openspec/specs/run/evidence/spec.md` and pre-catalog synthetic v4 test fixtures to match the real DSH v4 contract.
- **Non-Goals:**
  - Introducing arbitrary candidate count caps, mtime heuristics, or sidecar indexes.
  - Changing `session-log.mjs`'s pinned export list in `tests/contracts/module-surface.spec.mjs`.

## Decisions

1. **Generation boundary (`v4` vs `v3`) as the sole discriminator**: `sessionLogGeneration(log)` reuses the existing `LOG_NAME` regex (`/^session\.(v\d+)\.jsonl(?:\.zstd)?$/`). On `v4`, `authoritative` is always `true` (even with 0 catalog events or on a corrupt/missing log), so no v4 session can ever trigger an O(N) workspace-bucket scan. On `v3`, `authoritative` is `present`, preserving legacy pre-catalog discovery.
2. **Single owner across all consumers**: `trajectory-diagnose.mjs::loadBucketTree` delegates `!lead.hasCatalog` to `childSessionCandidates(leadId, { sessionsDir })` rather than maintaining a second `fs.readdirSync(bucketDir)` implementation.

## Alternatives

- **Adding a time-window or max-N cap on workspace-bucket scanning**: Rejected because it would still do wasted O(min(N, cap)) I/O on every childless v4 session, introduce arbitrary silent truncation on busy projects, and diverge from DSH v4's authoritative `subagent/catalog` architecture.

## Risks / Trade-offs

- Synthetic test fixtures that hand-craft `session.v4.jsonl` parent+child pairs without emitting `subagent/catalog` on the parent are no longer treated as valid DSH v4 sessions; the 4 existing fixtures of this kind in `tests/` are updated in this same change to reflect real DSH v4 logs (or v3 where testing legacy pre-catalog behavior).
