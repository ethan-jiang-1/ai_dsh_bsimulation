# Tasks

## 1. Lock the outcome

- [ ] 1.1 Red: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `a closed run with FINAL is summarized as delivered even after a gate exception`
- [ ] 1.2 Red: `a closed run without FINAL stays pending`
- [ ] 1.3 Check `present('final')` before the phase state in `summaryOf`
- [ ] 1.4 Update `checks/test/suite-census.json` for the new cases

## 2. Sighting

- [ ] 2.1 Real entry: `buildProcessDetail` for a closed run with FINAL returns `closedDelivered` and keeps the gate exception; J10 KNOWN→PASS
- [ ] 2.2 Falsifier: remove the FINAL check; the named case returns `closedPending`

## Delivery Record

- 外部行为: a closed run with FINAL is summarized as delivered even after a later gate failure; no FINAL stays pending; the exception remains visible.
- 影响面: `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and `prove-red` recorded after the fix
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `a closed run with FINAL is summarized as delivered even after a gate exception`
- 先红检查: the named case returns `closedPending` for a closed run with FINAL
- 未执行的检查: J10 page observation; full `verify` and the release-clean full test after the Wave 5 `export-dist` re-cut

## Deviation Register

- none: no deviation
