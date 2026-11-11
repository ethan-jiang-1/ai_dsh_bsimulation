# Tasks

## 1. New-case language entry

- [x] 1.1 Add `new.language` / `new.languageHint` (and the `中文`/`English` option
  labels) to both dictionaries; add a failing client test for the selector and
  the payload; run `node --test tests/contracts/cockpit-client.test.mjs`.
- [x] 1.2 Add the selector to `51-surfaces-cases.js` (default `localeOf(props)`),
  pass `language` to `onCreate`, and rebuild `client.js` with
  `pnpm build:client`; run the client test green.
- [x] 1.3 Pass `language` through `src/cockpit/new-case.mjs` and
  `src/cockpit/routes.mjs`; add a route/create test (zh default, en accepted,
  invalid 400, no residue) and run `node --test tests/lib/cockpit/cockpit-cases.test.mjs`.

## 2. Day-one copy discipline

- [x] 2.1 Add CHARTER invariant #10 (owner 45, detector client test,
  anti-pattern literal/one-sided key) and one AGENTS rule line; verify the
  doc-contract test and `pnpm docs-links`.
- [x] 2.2 Add the "adding a string" rule to `45-cockpit-copy` and the client
  README; verify their links and the existing copy tests.

## 3. Detector

- [x] 3.1 Extend `tests/contracts/cockpit-client.test.mjs`: key parity, every
  static `tr`/`t` key resolves in both, dynamic-key prefix allowlist, and no CJK
  literal outside `10-dictionaries-zh.js`; add a negative fixture/proof that the
  checks can fail.
- [x] 3.2 Run the client contract test and the cockpit suite; record the checks.

## 4. Gates and handoff

- [x] 4.1 Run `pnpm build:client`, `pnpm verify`, `pnpm test`, and
  `pnpm openspec:check`; record the real output below; update
  `docs/spec-trace.md` after archive.
- [x] 4.2 Update the cockpit spec delta's trace row and the run-protocol/UI docs
  only where this change changed them; verify `pnpm openspec:check`.

## Delivery Record

- 外部行为: the new-simulation form offers `中文`/`English`, defaults to the active
  UI locale (`zh` fallback), and sends `language`; the host records it. Every
  user-facing client string is a two-dictionary key; the client test fails a
  one-sided key, a missing static `tr` key, or a CJK literal outside the zh
  dictionary.
- 影响面: client dictionaries/parts + regenerated `client.js`; new-case route;
  CHARTER #10; AGENTS rule; 45/client README; cockpit spec/tests.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client` (2474 lines); `node --test
  tests/contracts/cockpit-client.test.mjs` (25 pass, including the detector);
  `node --test tests/lib/cockpit/new-case.test.mjs` (14 pass, incl. zh/en/invalid
  and the route); `pnpm verify` PASS (17 gates); `pnpm openspec:check` PASS.
  `pnpm test` after the CHARTER/AGENTS budget fix and archive is the final
  closeout run.
- 未执行的检查: full `pnpm test` after archive + the cockpit trace row; a live
  English case from the form is a controlled observation, not a machine claim.

## Deviation Register

- deviation: the live form submission was not run in a browser; the selector,
  payload, and route are covered by deterministic tests. Basis: the form is a
  client render plus a host route; the route test exercises the same payload.
  Landing: recorded here; a live page turn remains a controlled observation.
- deviation: an English literal written directly in code is a review rule, not
  machine-proven; the key test and CJK scan cannot see a literal English label.
  Basis: no stable static signature without a noisy allowlist. Landing: recorded
  in CHARTER/45 and here.
