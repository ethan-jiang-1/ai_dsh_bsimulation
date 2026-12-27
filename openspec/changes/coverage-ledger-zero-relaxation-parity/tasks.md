# Tasks

## 1. Zero-relaxation coverage parity

- [x] 1.1 Add real behavioral host coverage tests in `tests/lib/gates/render-and-diff-coverage.spec.ts`, `tests/lib/gates/drifted-host-coverage.spec.ts`, and narrow fault-injection route tests in `tests/lib/cockpit/routes-fault-injection.spec.ts`; register all three in `tests/lib/README.md`.
- [x] 1.2 Extend real React/jsdom client coverage tests in `tests/contracts/defensive-coverage-client.spec.ts` (including `Brief` `BindFailedBanner` auto-bind failure/retry/reconnect and `QuickstartDock` receipt/error paths).
- [x] 1.3 Add only the 17 new host entries (`maxUncovered <= 8`) and 7 new client entries (`maxUncovered <= 12`) to `checks/quality/coverage-baseline.json` in sorted key order with zero relaxation to existing entries or floors.

## 2. Sighting

- [x] 2.1 Real entry: run `source tools/dev/env.sh && pnpm test:coverage` and record exact PASS output for host and client.
- [x] 2.2 Falsifier: `pnpm check:baseline-guard -- --base HEAD` fails if any existing ceiling rises or floor drops; verified PASS on the updated ledger.

## Delivery Record

- 外部行为: 无生产运行时行为变更；恢复 `pnpm test:coverage` 全量宿主与客户端零松弛全绿并纳管 24 个此前未登记的产品模块。
- 影响面: `checks/quality/coverage-baseline.json`, `tests/contracts/defensive-coverage-client.spec.ts`, `tests/lib/README.md`, `tests/lib/cockpit/routes-fault-injection.spec.ts`, `tests/lib/gates/drifted-host-coverage.spec.ts`, `tests/lib/gates/render-and-diff-coverage.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: coverage regression / untested defensive guard / ledger relaxation
- 选层理由: `pnpm test:coverage` 与 `checks/verify/coverage.ts` 是覆盖率台账的唯一真实执行入口；单测或局部运行无法证明全量并集后的逐文件未覆盖行计数。
- 台阶: n/a (repo gate/test parity)
- 实际跑了什么: `source tools/dev/env.sh && pnpm test:coverage` (400 file(s), 3780 passed; lines 98.51%, branches 86.97%, functions 99.06%; `coverage: PASS (host, 144 file(s))`; `coverage: PASS (client, 55 file(s))`), `pnpm check:baseline-guard -- --base HEAD` (`baseline-guard: PASS`), re-ran all 4 modified/new suites post-lint/type edits (client 10/10 PASS, host 3 files / 14/14 PASS), `pnpm verify --strict-warnings` (32/32 PASS)
- 证据坐标: `task-1423` (`runtime/reports/test/lcov.info`, `runtime/reports/test/vitest-coverage/lcov.info`), `task-1488` (`runtime/reports/verify/2026-12-27T15-37-25-275Z.json`), `git diff checks/quality/coverage-baseline.json` (strictly additive: +17 host, +7 client, 0 existing lines modified/removed)
- 先红检查: prior `pnpm test:coverage` failed with host 34 error(s) and client 12 error(s); `task-1385` reduced host to 17 unregistered new files + 1 line (`studio.ts:347`) and client to 7 unregistered new files (0 existing ceiling failures); final `task-1423` exited 0 with `coverage: PASS (host, 144 file(s))` and `coverage: PASS (client, 55 file(s))`.
- 未执行的检查: none
- 删除项: 清理了中间临时覆盖率目录 `runtime/reports/test/tmp-cov-ab` 与 `runtime/reports/test/tmp-cov-c`；本变更为覆盖率棘轮补全（新增纳管 24 个产品模块，无冗余门禁或文档可删除）。

## Deviation Register

- none: all existing ceilings preserved strictly; zero `BSIM_ALLOW_BASELINE_RELAX` used.
