# Tasks

## 1. Front-load Red Tests

- [x] 1.1 Update `tests/cli/concurrency.e2e.mjs` lock-refusal tests to explicit manual release (`holdManual` -> `--manual`) and confirm deterministic RED on legacy `lock-holder.mjs`
- [x] 1.2 Add failing `resolveSignedInWorkspace` test in `tests/checks/e2e/e2e-preflight.test.mjs`
- [x] 1.3 Add failing Vitest 4 ANSI `vitestCounts` test in `tests/checks/backlog/prove-red.test.mjs`

## 2. Implementation

- [x] 2.1 Add `--manual` stdin-release mode to `tests/fixtures/lock-holder.mjs` while keeping numeric `ms` mode backwards-compatible
- [x] 2.2 Export and wire `resolveSignedInWorkspace` in `probes/e2e/decision-signedin.mjs` to read `<home>/storages/workspace.json` when `--workspace` is omitted
- [x] 2.3 Strip ANSI SGR escape sequences in `tools/backlog/prove-red.mjs` (`vitestCounts`)

## 3. Sighting & Prove-Red

- [x] 3.1 Real entry: `tests/cli/concurrency.e2e.mjs` + `tests/lib/run/comparison-set.e2e.mjs` + `tests/checks/e2e/e2e-preflight.test.mjs` (29/29 PASS) + real `pnpm test:page:decision` (`ok: true`, 11/11 live browser checks PASS)
- [x] 3.2 Falsifier: `pnpm backlog:prove-red` RED → GREEN on `BUG-604` and `BUG-605` independently

## Delivery Record

- 外部行为: 消除 `tests/cli/concurrency.e2e.mjs` 在并发覆盖率负载下固定 1000ms 持锁超时假红（BUG-604）；修复 `pnpm test:page:decision` 在标准 dev home 上因默认工作区未注册触发跨工作区 400 拒绝的问题（BUG-605）。
- 影响面: `tests/fixtures/lock-holder.mjs`, `tests/cli/concurrency.e2e.mjs`, `probes/e2e/decision-signedin.mjs`, `tests/checks/e2e/e2e-preflight.test.mjs`, `tools/backlog/prove-red.mjs`, `tests/checks/backlog/prove-red.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: E2E lock-holder timing race under parallel CPU load and signed-in page probe workspace resolution
- 选层理由: `tests/cli/concurrency.e2e.mjs` requires real cross-process OS lock contention (in-process specs cannot exercise cross-process PID locks); `tests/checks/e2e/e2e-preflight.test.mjs` pins `resolveSignedInWorkspace` deterministically in milliseconds paired with real `pnpm test:page:decision` sighting.
- 台阶: n/a
- 实际跑了什么:
  - `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs tests/lib/run/comparison-set.e2e.mjs tests/checks/e2e/e2e-preflight.test.mjs` → 29/29 PASS
  - `pnpm test:page:decision` → `ok: true` (11/11 live browser checks PASS on `runtime/harness-home` + global `dsh@0.2.2-rc.5`)
  - `pnpm backlog:prove-red` on BUG-604 and BUG-605 → RED then GREEN
- 证据坐标: `runtime/e2e/decision/dsh-page-report.json`, `tests/cli/concurrency.e2e.mjs`, `tests/checks/e2e/e2e-preflight.test.mjs`
- 先红检查: `concurrency.e2e.mjs` failed with `restore must refuse while another process holds the lock` before `lock-holder.mjs` `--manual` support; `e2e-preflight.test.mjs` failed before `resolveSignedInWorkspace` and `pnpm test:page:decision` failed with 400 cross-workspace bind refusal; verified via `pnpm backlog:prove-red`.
- 未执行的检查: none

## Deviation Register

- none: non-pack test & probe harness only (`--no-spec`, zero changes under `packages/bizsim-pack/`)
