# Tasks

## 1. Type matrix

- [ ] 1.1 Add the six-type matrix to `tests/README`.
- [ ] 1.2 Mark `probes/` as live observation, not part of `pnpm test`.

## 2. Refusal branches

- [ ] 2.1 Add `tests/lib/case/case-archive.test.mjs` for no-yes, not-found, archived, locked, restore, and purge errors.
- [ ] 2.2 Add `tests/lib/case/case-export.test.mjs` for manifest/hash/target/unlisted-file errors.
- [ ] 2.3 Extend session-log, gate-brief, and CLI-brief malformed/legacy/no-brief tests.

## 3. Property loops

- [ ] 3.1 Add table-pipe, tar traversal, and malformed-session loop cases.

## 4. Coverage and delivery

- [ ] 4.1 Run `pnpm test:coverage`; confirm branch ≥85.
- [ ] 4.2 Raise the `test:coverage` branch floor to 85.
- [ ] 4.3 Run `pnpm verify` and `pnpm test`; record the delivery and archive.

## Delivery Record

- 外部行为: test-only; no product behavior change.
- 影响面: tests, README type matrix, coverage floor.
- 实际跑了什么: not run yet at open; the record will be updated after the uplift.
- 未执行的检查: real page gate (Phase 3), client section guard (Phase 4).

## Deviation Register

- none: the open record has no deviation; the uplift is the planned landing.
