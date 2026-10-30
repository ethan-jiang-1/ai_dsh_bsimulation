# Design

## Context

`STATUS.md` is hand-written because eras, supersessions, and load-bearing history are judgments, not derivable metadata. `INDEX.md` is generated from proposals and `docs/decisions.md`; the closeout audit checks archived task boxes and Delivery Records. Neither checks the map. The archive now has 91 changes, 13 capabilities, and 85 decisions; a stale map is the next drift surface.

## Goals / Non-Goals

- Goal: every structural claim in STATUS.md is checked by `pnpm openspec:check`.
- Goal: the check fails on a missing change name, an orphan or missing banner, a process-only mismatch, a missing successor D-id, and a broken link.
- Goal: archive closeout tells the author when the map needs an update.
- Non-goal: generate STATUS.md; make the audit judge whether a change is really superseded; change the archive's conclusions.

## Decisions

- The map stays hand-written; the audit checks only structural claims.
- Every superseded/amended row carries a proposal banner, so a reader landing on the proposal sees the warning. This backfills the seven rows that only had a STATUS entry.
- The process-only list is derived by comparing it to the archived changes with no `specs/**/spec.md`.
- The audit is a tooling change (`skip_specs: true`); it has no delta spec.
- D86 records the durable decision.

## Alternatives

- Generate STATUS.md from archive metadata: rejected — era, supersession, and load-bearing labels are judgments; a generator would either lie or need hand-written metadata in every proposal.
- Check only at archive time: rejected — the map can drift between archives and a reader sees the stale map first.
- Require only banners, not the process-only list: rejected — the no-spec set is mechanical and currently exact; leaving it unchecked lets a tooling change disappear from the map.
- Move STATUS.md out of the archive: rejected — it would break the reading entry and the `openspec archive` convention.

## Risks / Trade-offs

- The audit can become a second place to edit when a change is reclassified; the test and the single module keep the failure named. The map still needs human judgment for load-bearing entries.
- Requiring a banner for every superseded row is stricter than the 2026-10-30 commit; the seven backfilled banners close that gap now, and future rows pay one paragraph.

## Migration Plan

1. Add `tests/checks/status-audit.test.mjs` with the real-repo pass and four failure modes.
2. Implement `checks/openspec/status-audit.mjs`; wire it into `checkOpenSpec` and the archive closeout hint.
3. Backfill the seven proposal banners; add D86 and the closeout guidance.
4. Run `pnpm openspec:check`, `pnpm verify`, and the focused test; archive with `--skip-specs`; add this change to the STATUS process-only list.
