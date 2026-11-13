# Tasks

## 1. The ledger

- [x] 1.1 Red test first: the v3 gate tests fail against the v1 path-list baseline (no per-file ledger, no client scope) and pass once `coverage-gate.mjs` counts uncovered lines.
- [x] 1.2 `checks/quality/coverage-gate.mjs`: format 3, `maxUncovered`, allowances 2/5, total branch floors 85.5/66, exemptions, `--update` ratchets down, line-labelled errors.
- [x] 1.3 `checks/verify/coverage.mjs`: host/client scopes, `lcov-client.info`, `--client`, per-scope `--update` preserving the other scope.
- [x] 1.4 `coverage-baseline.json`: 87 host files + 18 client modules recorded from the current lcov.
- [x] 1.5 `package.json` `posttest:coverage:client`; CI keyless job runs `pnpm test:coverage:client`.
- [x] 1.6 Docs: `checks/README`, `tests/README`; `coverage-scope.test.mjs` asserts the client post-step.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm test:coverage` — `coverage: PASS (host, 87 file(s))`; `pnpm test:coverage:client` — `coverage: PASS (client, 18 file(s))`; `pnpm test` — 1,141 pass.
- [x] 2.2 Falsifier: delete one test from `tests/lib/gates/posture.spec.mjs`; `pnpm test:coverage` exits 1 with `trace.mjs: 11 uncovered line(s) exceed the ledger's 5 (18, 19, 20, …)`; restore it and the gate is green.

## Delivery Record

- 外部行为: every product file has an absolute uncovered-line ledger; a test that stops covering more than the 2-line allowance (5 for the client) fails the gate naming the lines. The client half is gated by `posttest:coverage:client`; total branch floors remain 85.5 host / 66 client. Exemptions are `{ reason, remove }`, and `--update` never raises an existing ledger.
- 影响面: `checks/quality/coverage-gate.mjs`, `checks/quality/coverage-baseline.json`, `checks/verify/coverage.mjs`, `package.json`, `.github/workflows/release-canary.yml`, `tests/checks/coverage-gate.test.mjs`, `tests/checks/coverage-scope.test.mjs`, `checks/README.md`, `tests/README.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:coverage` — 1,141 pass, `coverage: PASS (host, 87 file(s))`; `pnpm test:coverage:client` — `coverage: PASS (client, 18 file(s))`; `node --test tests/checks/coverage-gate.test.mjs` — 11 pass; `pnpm test` — 1,141 pass, 0 skipped; `pnpm verify:fast` — 15 gates PASS.
- 证据坐标: `runtime/reports/test/lcov.info`, `runtime/reports/test/lcov-client.info`, `checks/quality/coverage-baseline.json`, `runtime/reports/test/junit.xml`, `runtime/reports/verify/latest.json`.
- 先红检查: delete one `posture.spec.mjs` test → `trace.mjs: 11 uncovered line(s) exceed the ledger's 5`; `coverage: FAIL (host, 1 error(s))`; restore → `coverage: PASS (host, 87 file(s))`. Pure tests also cover a new file with gaps, a missing record, a stale path, an exemption without a reason, and a v2 baseline refusal.
- 未执行的检查: the host `branchFloor` and client `clientBranchFloor` were not exercised by a forced red (the live numbers sit above them); no real branch regression was staged. Full `pnpm verify` (pack gates) was not run after this change; verify:fast passed and the change does not touch the pack. The ledger's known limit (branch-only loss) is recorded in the design.

## Deviation Register

- deviation: the card proposed per-file absolute floors; the first version used percentages (observed − 5) and failed on the next run (basis/structure/trace by 1–2pp). Basis: two identical runs moved per-file percentages by 1–12pp and branch sets by 223 entries, while line sets moved by 2. Landing place: the ledger counts uncovered lines with an allowance; total branch floors carry branch pressure. The card's "delete one branch test → red" is met through the lines that test covered (trace, 11 vs 5), not through a branch percentage.
