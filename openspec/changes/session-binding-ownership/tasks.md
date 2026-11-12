# Tasks

## 1. Ownership guard

- [x] 1.1 Red tests first: a second session's host auto-link leaves the owner
      unchanged; `enterSession` refuses and does not call `workingDirectory.set`;
      `bsim session` refuses; the same session repeats idempotently.
- [x] 1.2 Add the owner check in `attachSession` and return a readable error.
- [x] 1.3 Add the owner check in `enterSession` before `workingDirectory.set`.
- [x] 1.4 Keep `installSessionLink`'s warning/pending path and the unbound-run
      bind behavior.

## 2. Verification

- [x] 2.1 `node --test tests/lib/host/host-session-link.test.mjs tests/lib/host/host-workspace.test.mjs`
- [x] 2.2 `pnpm test` (1080 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: an existing `state.session_id` is only repeatable, never replaced:
  host auto-link warns and leaves the owner, `enterSession` returns a readable
  error without `workingDirectory.set`, and `bsim session` refuses a different
  id. An unbound run still binds; the same session is idempotent.
- 影响面: `src/lib/trace.mjs`, `src/host/workspace.mjs`,
  `tests/lib/host/host-session-link.test.mjs`,
  `tests/lib/host/host-workspace.test.mjs`, `docs/decisions.md` (D122).
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1080 pass, 0 fail); `pnpm verify:fast` (15 gates PASS); targeted `node --test
  tests/lib/host/host-session-link.test.mjs
  tests/lib/host/host-workspace.test.mjs` (12 pass);
  `runtime/tmp/explore/round2-session-link.mjs` now reports
  `stolen:false`; `runtime/tmp/explore/round2-enter-session.mjs` returns the
  refusal and `bound:[]`.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify:fast`; user review of the
  protected change (required before archive).

## Deviation Register

- none: the guard is in the single `session_id` writer + the bind route; no force
  flag was added.
