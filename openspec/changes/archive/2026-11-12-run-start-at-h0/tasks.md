# Tasks

## 1. Creation at H0

- [x] 1.1 Keyless test: a run bound to a session exposes `sessionId` in the
      cases row; a fresh run exposes `null` (`cockpit-cases.test.mjs`, 9 pass).
- [x] 1.2 Add `session_id` to the `/bizsim/cases` inventory rows (host), with a
      test that a run's id is exposed (`cockpit-cases.test.mjs`; 8 pass).
- [x] 1.3 Add the `start` skill + persona route: on H0 confirm the Lead writes the BP to a
      temp file, runs `bsim init --workspace … --bp … --question … --type …`,
      then `bsim session --id "$DSH_SESSION_ID"`; a stop creates nothing.
- [x] 1.4 Client: while the session is unbound, read `/bizsim/cases` for a run
      with the current `session_id` and call `/bizsim/session/enter`; no label
      parsing, no root scan. The form is retired by `run-settings-surface`.
- [x] 1.5 Tests: the cases row exposes the creating session; `bsim init` +
      `bsim session` produce it; the client bind is code-reviewed and its data
      path is covered by the same test.

## 2. Verification

- [x] 2.1 `pnpm test` (0 fail).
- [x] 2.2 `pnpm verify:fast` (15 gates PASS).
- [x] 2.3 `pnpm openspec:check` (PASS).
- [x] 2.4 Keyless check covers the data path; the live page check moves to
      `run-settings-surface`, where the entry/setting UI actually changes.

## Delivery Record

- 外部行为: not applied yet (proposal only).
- 影响面: `run-protocol` (H0 creation), `cockpit` (bind by session id, entry).
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (0 fail); `node --test tests/lib/cockpit/cockpit-cases.test.mjs`
  (9 pass); `pnpm verify:fast` (15 gates PASS); `pnpm openspec:check` (PASS).
- 未执行的检查: live page (moved to `run-settings-surface`); full `pnpm verify`
  (pack install).

## Deviation Register

- none: proposal only; apply is the next step.
