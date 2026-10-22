# Tasks

## 1. Red tests

- [x] 1.1 A matching `deliverables/presented` event publishes and appends PASS.
- [x] 1.2 A log without the event fails, keeps status, and appends FAIL.
- [x] 1.3 An event naming another file does not satisfy the check.
- [x] 1.4 Unset `DSH_HOME` fails with an actionable message, status unchanged.

## 2. Implement

- [x] 2.1 `publish.mjs`: verify session link, home, log, and FINAL-path present
      event; log FAIL before throwing.
- [x] 2.2 Docs: deliver skill order (close → present → publish), run manual,
      `50-run-state`, `70-feedback-and-traces`, playbook.

## 3. Verify and close

- [x] 3.1 `pnpm verify`, `pnpm test`, `openspec validate --strict`.
- [x] 3.2 Archive; update the issue and the audit progress table.

## Delivery Record

- 外部行为: `bsim publish` now requires a `deliverables/presented` event whose
  path resolves to the run’s FINAL; failure leaves status unchanged and appends
  a FAIL row. The documented order is close → present → publish.
- 影响面: publish.mjs, deliver skill, run manual, NODES.md,
  docs/design/50-run-state.md, docs/design/70-feedback-and-traces.md,
  docs/guides/61-run-playbook.md, docs/evaluation.md, tests/lib/publish.test.mjs.
- 实际跑了什么: red tests (3 failures: publish ignored the log); then `pnpm test`
  60/60; `pnpm verify` 9/9; `openspec validate --strict` valid; inspected the
  real `deliverables/presented` event in the sample-1 session log to match its
  shape (`data.files[].path`).
- 未执行的检查: no live `bsim publish` on `runs/sample-1` (would mutate evidence);
  no browser run of the full close→present→publish sequence (unit covers publish).
- deviation: none.

## Deviation Register

- none: no deviation; one capability, one publish contract
