# Tasks

## 1. Probe

- [x] 1.1 Add `probes/e2e/dom-replay.mjs` with React/ReactDOM + Chrome.
- [x] 1.2 Assert `.bsim-doc`, `case-fixture`, `recommendation.conditional_go`, and no `undefined`.
- [x] 1.3 Write `report.json` and a PNG next to `--out`.

## 2. Gate and CI

- [x] 2.1 Add `pnpm test:page`.
- [x] 2.2 Add the `dom-smoke` CI job.
- [x] 2.3 Document the P3a failure and the P3b boundary.

## 3. Verification

- [x] 3.1 Run the probe locally and inspect the PNG/report.
- [x] 3.2 Run `pnpm verify` and `pnpm test`; record the delivery and archive.

## Delivery Record

- 外部行为: test infrastructure only; no product behavior change.
- 影响面: probes, package script, CI workflow, tests README.
- 实际跑了什么: `pnpm test:page` PASS (Chrome 756x413, report.json + replay.png); `.bsim-doc`/case-fixture/recommendation present; no undefined; `pnpm verify` 13 gates; `pnpm test` 645.
- 未执行的检查: P3a full DSH page (blocked by onboarding/session cache); model turn; L4 clean run.

## Deviation Register

- none: P3b is the selected candidate after the P3a spike; the boundary is recorded.
