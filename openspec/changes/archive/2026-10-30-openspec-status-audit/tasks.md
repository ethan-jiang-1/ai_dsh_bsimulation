# Tasks

## 1. Make the archive map auditable

- [x] 1.1 Add `tests/checks/status-audit.test.mjs`: the real repository passes and a missing change, an orphan banner, a missing process-only row, and a missing successor decision each fail.
- [x] 1.2 Add `checks/openspec/status-audit.mjs`; wire it into `checkOpenSpec` and the archive closeout hint.
- [x] 1.3 Backfill the seven proposal banners and add the STATUS step to `openspec/config.yaml`, `docs/guides/60-dev-loop.md`, and `_backlog/methods/issues-to-openspec.md`.
- [x] 1.4 Add D86 to `docs/decisions.md`; add this change to the STATUS process-only list after archive.

## 2. Verify and record

- [x] 2.1 Run `node --test tests/checks/status-audit.test.mjs` and record the result.
- [x] 2.2 Run `pnpm openspec:check` and `pnpm verify`; record the result.
- [x] 2.3 Run `pnpm test`; record the result.

## Delivery Record

- 外部行为: No runtime behavior; `pnpm openspec:check` now audits STATUS.md, and archive closeout prints a STATUS reminder when the map drifts.
- 影响面: one new check module, one gate call, one closeout hint, one test, seven archived proposal banners, the closeout docs, D86, and the STATUS process-only list.
- 实际跑了什么: `node --test tests/checks/status-audit.test.mjs` (5 pass); `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail; one concurrency case flaked once under parallel load and passed alone and in the rerun).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- The red test was not captured before implementation; the test and the audit landed together. Basis: the audit was written from the same structural rules and then exercised against the real archive. Landing: the test now locks the failure modes; no behavior deviation.
