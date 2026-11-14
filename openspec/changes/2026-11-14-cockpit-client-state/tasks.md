# Tasks

## 1. Cases identity

- [ ] 1.1 Red: `tests/contracts/cockpit-client.spec.mjs` :: `two runs in one workspace render distinct keys and one busy card`
- [ ] 1.2 Red: the current run is marked from the session binding
- [ ] 1.3 Key/busy by run path and current by the bound run/run cwd

## 2. Process not-ready

- [ ] 2.1 Red: `a not-ready run still shows the fetched phase rail and checks`
- [ ] 2.2 Render the readiness banner plus the fetched detail instead of the early return

## 3. Run-set refusal

- [ ] 3.1 Red: `a run-set refusal renders the parent and run-set paths`
- [ ] 3.2 Keep `workspace` in the store failure; name both directories in RunSetState

## 4. Poll lifecycle

- [ ] 4.1 Red: `a late projection response does not rearm polling after unsubscribe`
- [ ] 4.2 Guard `schedule`/late responses by `started`/`listeners`; resume on subscribe

## 5. Landing

- [ ] 5.1 Rebuild `src/client/client.js`; `pnpm test:coverage:client`
- [ ] 5.2 `pnpm backlog:prove-red` for BUG-053/060/064/066; record RED/GREEN
- [ ] 5.3 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: not collected
- 影响面: `src/client/surfaces/cases.mjs`, `src/client/surfaces/process.mjs`, `src/client/store.mjs`, `src/client/helpers.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not collected
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: all — the change is not applied yet

## Deviation Register

- none: no deviation yet
