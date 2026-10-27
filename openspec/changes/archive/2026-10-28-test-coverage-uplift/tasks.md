# Tasks

## 1. Type matrix

- [x] 1.1 Add the six-type matrix to `tests/README`.
- [x] 1.2 Mark `probes/` as live observation, not part of `pnpm test`.

## 2. Refusal branches

- [x] 2.1 Add `tests/lib/case/case-archive.test.mjs` for no-yes, not-found, archived, locked, restore, and purge errors.
- [x] 2.2 Add `tests/lib/case/case-export.test.mjs` for manifest/hash/target/unlisted-file errors.
- [x] 2.3 Extend session-log, gate-brief, and CLI-brief malformed/legacy/no-brief tests.

## 3. Property loops

- [x] 3.1 Add table-pipe, tar traversal, and malformed-session loop cases.

## 4. Coverage and delivery

- [x] 4.1 Run `pnpm test:coverage`; confirm branch ≥85.
- [x] 4.2 Raise the `test:coverage` branch floor to 85.
- [x] 4.3 Run `pnpm verify` and `pnpm test`; record the delivery and archive.

## Delivery Record

- 外部行为: test-only; no product behavior change.
- 影响面: tests, README type matrix, coverage floor.
- 实际跑了什么: `pnpm test` 645/645; `pnpm verify` 13 gates; coverage 96.07/85.06/96.11; `test:coverage` branch floor 85; `spec-trace` 1:1.
- 未执行的检查: real page gate (Phase 3), client section guard (Phase 4), L4 clean run.

## Deviation Register

- none: the type matrix, refusal tests, and floor are the planned landing.
