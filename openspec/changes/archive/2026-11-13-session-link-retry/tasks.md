# Tasks

## 1. Listener retry

- [x] 1.1 Red test first: no case at the first event, then create the case and
      update the session log; the later event links `state.session_id`.
- [x] 1.2 Stop settling a session in the no-run branch; keep successful links
      idempotent and owner refusals warnings.
- [x] 1.3 Keep the no-case event silent and cheap (no timer).

## 2. Verification

- [x] 2.1 `node --test tests/lib/host/host-session-link.test.mjs`
- [x] 2.2 `pnpm test` (1082 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: a session whose first event has no case remains retryable; when the
  same session later creates a case and its log records the working directory,
  the next event auto-links it. Successful links and owner refusals are
  unchanged.
- 影响面: `src/host/session-link.mjs`,
  `tests/lib/host/host-session-link.test.mjs`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/host/host-session-link.test.mjs` (6 pass);
  `pnpm test` (1082 pass, 0 fail); `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` PASS; `round3-session-link-settle.mjs` now links the
  later case.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify:fast`.

## Deviation Register

- none: retry uses the existing event stream, no timer/poll added.
