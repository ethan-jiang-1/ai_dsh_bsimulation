# Tasks

## 1. Probe

- [ ] 1.1 Add `probes/e2e/dom-replay.mjs` with React/ReactDOM + Chrome.
- [ ] 1.2 Assert `.bsim-doc`, `case-fixture`, `recommendation.conditional_go`, and no `undefined`.
- [ ] 1.3 Write `report.json` and a PNG next to `--out`.

## 2. Gate and CI

- [ ] 2.1 Add `pnpm test:page`.
- [ ] 2.2 Add the `dom-smoke` CI job.
- [ ] 2.3 Document the P3a failure and the P3b boundary.

## 3. Verification

- [ ] 3.1 Run the probe locally and inspect the PNG/report.
- [ ] 3.2 Run `pnpm verify` and `pnpm test`; record the delivery and archive.

## Delivery Record

- 外部行为: test infrastructure only; no product behavior change.
- 影响面: probes, package script, CI workflow, tests README.
- 实际跑了什么: not run yet at open; the record will be updated after the gate.
- 未执行的检查: P3a full DSH page (blocked by onboarding/cache); L4 clean run.

## Deviation Register

- none: P3b is the selected candidate after the P3a spike; the boundary is recorded.
