# Tasks

## 1. Ownership guard

- [x] 1.1 Red tests first for the host auto-link and `enterSession`: a second
      session leaves the owner unchanged, and `enterSession` refuses without
      calling `workingDirectory.set`. The CLI different-session refusal, the
      same-session repeat, and the concurrent-writer case are covered at
      closeout (the first two in `tests/cli/surface.test.mjs`, the last in
      `tests/cli/concurrency.test.mjs`).
- [x] 1.2 Add the owner check in `attachSession` and return a readable error,
      both before the write and inside the locked state mutation so concurrent
      binds cannot both observe an unbound run.
- [x] 1.3 Add the owner check in `enterSession` before `workingDirectory.set`.
- [x] 1.4 `installSessionLink` pre-checks the owner, warns and settles on a
      different owner without calling `attachSession`, keeps the no-run branch
      retryable, and keeps the unbound-run bind behavior.

## 2. Verification

- [x] 2.1 `node --test tests/lib/host/host-session-link.test.mjs
      tests/lib/host/host-workspace.test.mjs tests/lib/cockpit/cockpit.test.mjs`
      (30 pass)
- [x] 2.2 `pnpm test` (1098 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: an existing `state.session_id` is only repeatable, never replaced:
  host auto-link refuses with a warning before the writer (and does not retry the
  refusal), `enterSession` returns a readable error without
  `workingDirectory.set`, and `bsim session` refuses a different id. An unbound
  run still binds; the same session is idempotent.
- 影响面: `src/lib/trace.mjs` (the guard and its locked repeat),
  `src/host/workspace.mjs` (`enterSession`, shared owner read),
  `src/host/session-link.mjs` (refusal before the writer),
  `tests/lib/host/host-session-link.test.mjs`,
  `tests/lib/host/host-workspace.test.mjs`, `tests/lib/cockpit/cockpit.test.mjs`,
  `tests/cli/surface.test.mjs`, `tests/cli/concurrency.test.mjs`,
  `docs/decisions.md` (D122).
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/host/host-session-link.test.mjs
  tests/lib/host/host-workspace.test.mjs tests/lib/cockpit/cockpit.test.mjs`
  (30 pass); `node --test tests/cli/surface.test.mjs` (28 pass, including the
  different-session refusal and the same-session repeat); `node --test
  tests/cli/concurrency.test.mjs` (2 pass: a held lock refuses, and two
  concurrent bind writers leave exactly one owner); `pnpm test` (1098 pass, 0
  fail); `pnpm verify:fast` (15 gates PASS); `pnpm openspec:check` PASS;
  `runtime/tmp/explore/round2-session-link.mjs` reports `stolen:false`;
  `runtime/tmp/explore/round2-enter-session.mjs` returns the refusal and
  `bound:[]`; `runtime/tmp/explore/race-bind.mjs` (two child `bsim session`
  writers behind a held lock) leaves one owner and the loser exits 2 with
  `already linked`.
- 未执行的检查: none for this change's face. The protected change's review is
  recorded on the bug card at closeout; no other check was skipped.

## Deviation Register

- none: the guard is in the single `session_id` writer + the bind route; no force
  flag was added.
