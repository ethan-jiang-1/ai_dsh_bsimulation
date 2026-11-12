# Tasks

## 1. Route and writer

- [x] 1.1 Red tests first: POST missing/null/array/scalar `settings` is 400 and
      leaves the previous file bytes; a failed rename leaves no `.tmp` and the
      previous file is unchanged.
- [x] 1.2 Require a plain `settings` object in `runSettingsRoute`; map the
      refusal to `code: 'invalid-settings-payload'`.
- [x] 1.3 Wrap the temp write/rename in `try/finally` cleanup in
      `writeRunSettings`.
- [x] 1.4 Keep the valid success path (three groups, locale preservation,
      custom validation) unchanged.

## 2. Verification

- [x] 2.1 `node --test tests/lib/cockpit/cockpit-cases.test.mjs tests/lib/cockpit/run-settings.test.mjs`
- [x] 2.2 `pnpm test` (1080 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: a settings POST without a plain `settings` object is a 400
  (`invalid-settings-payload`) and leaves the previous file; a failed atomic
  write returns 400, keeps the previous file, and removes its `.tmp`.
- 影响面: `src/cockpit/routes.mjs`, `src/lib/run-settings.mjs`; route/writer
  tests.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1080 pass, 0 fail); `pnpm verify:fast` (15 gates PASS); targeted `node --test
  tests/lib/cockpit/cockpit-cases.test.mjs
  tests/lib/cockpit/run-settings.test.mjs` (pass); `node
  runtime/tmp/explore/round2-route.mjs` now returns 400 for missing `settings`
  and leaves no `.tmp`.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify:fast`; live UI.

## Deviation Register

- none: full-object semantics are unchanged; only a missing/non-object payload
  is refused.
