# Tasks

## 1. Cases identity

- [x] 1.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `two runs in one workspace render distinct keys and one busy card`
- [x] 1.2 Red: the current run is marked from the session binding
- [x] 1.3 Key/busy by run path and current by the bound run/run cwd

## 2. Process not-ready

- [x] 2.1 Red: `a not-ready run still shows the fetched phase rail and checks`
- [x] 2.2 Render the readiness banner plus the fetched detail instead of the early return

## 3. Run-set refusal

- [x] 3.1 Red: `a run-set refusal renders the parent and run-set paths`
- [x] 3.2 Keep `workspace` in the store failure; name both directories in RunSetState

## 4. Poll lifecycle

- [x] 4.1 Red: `a late projection response does not rearm polling after unsubscribe`
- [x] 4.2 Guard `schedule`/late responses by `started`/`listeners`; resume on subscribe

## 5. Landing

- [x] 5.1 Rebuild `src/client/client.js`; `pnpm test:coverage:client`
- [x] 5.2 `pnpm backlog:prove-red` for BUG-053/060/064/066; record RED/GREEN
- [x] 5.3 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: Cases renders distinct run identities with only the opened run busy and the bound run current; Process keeps the fetched phase rail/checks for a not-ready run; the run-set refusal names the case directory and its parent; the poll stops when the last subscriber leaves.
- 影响面: `src/client/surfaces/cases.mjs`, `src/client/surfaces/process.mjs`, `src/client/store.mjs`, `src/client/helpers.mjs`, `src/client/surfaces/brief.mjs`, `src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test` on the five new client tests (RED before the fix); `pnpm backlog:prove-red` for BUG-053/060/064/066 (each RED with its reverse patch, GREEN clean); `pnpm test` (160 files/1199 tests); `pnpm test:coverage:client`; `pnpm verify:fast`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` :: the four named tests; `prove-red` outputs: BUG-053/060/064/066 RED then GREEN
- 先红检查: the five new tests failed before the client changes (duplicate keys/both busy, not-ready early return, dropped `workspace`, rearmed timer); each card's reverse patch was then re-run through `prove-red` and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- none: no deviation
