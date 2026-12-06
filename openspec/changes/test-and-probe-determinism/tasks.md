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

- [x] 3.1 Real entry: `tests/cli/concurrency.e2e.mjs` + `tests/lib/run/comparison-set.e2e.mjs` + `tests/checks/e2e/e2e-preflight.test.mjs` + `tests/checks/backlog/prove-red.test.mjs` (34/34 PASS) + real `pnpm test:page:decision` (`ok: true`, 11/11 live browser checks PASS)
- [x] 3.2 Falsifier: `pnpm backlog:prove-red` RED → GREEN on `BUG-604`, `BUG-605`, and `BUG-607` independently

## Delivery Record

- 外部行为: 消除 `tests/cli/concurrency.e2e.mjs` 全部纯持锁拒绝用例（含 `restore`/`purge`、`blockedTrace`、`blockedPlan`、`blockedAdvance`）在并发覆盖率负载下的固定时长持锁竞态假红（BUG-604）；修复 `pnpm test:page:decision` 在标准 dev home 上因默认工作区未注册触发跨工作区 400 拒绝的问题（BUG-605）；修复 `tools/backlog/prove-red.mjs::vitestCounts` 未剥离 Vitest 4 ANSI 转义序列导致误报 `0 passed` 的问题（BUG-607）。
- 影响面: `tests/fixtures/lock-holder.mjs`, `tests/cli/concurrency.e2e.mjs`, `probes/e2e/decision-signedin.mjs`, `tests/checks/e2e/e2e-preflight.test.mjs`, `tools/backlog/prove-red.mjs`, `tests/checks/backlog/prove-red.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: E2E lock-holder timing race under parallel CPU load, signed-in page probe workspace resolution, and Vitest 4 ANSI output parsing in `prove-red`
- 选层理由: `tests/cli/concurrency.e2e.mjs` requires real cross-process OS lock contention (in-process specs cannot exercise cross-process PID locks); `tests/checks/e2e/e2e-preflight.test.mjs` pins `resolveSignedInWorkspace` deterministically in milliseconds paired with real `pnpm test:page:decision` sighting; `tests/checks/backlog/prove-red.test.mjs` pins ANSI-colored Vitest 4 `vitestCounts` parsing in milliseconds alongside real `pnpm backlog:prove-red` execution on `BUG-602/603/606`.
- 台阶: n/a
- 实际跑了什么:
  - `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs tests/lib/run/comparison-set.e2e.mjs tests/checks/e2e/e2e-preflight.test.mjs tests/checks/backlog/prove-red.test.mjs` → 34/34 PASS
  - `pnpm test:page:decision` → `ok: true` (11/11 live browser checks PASS on `runtime/harness-home` + global `dsh@0.2.2-rc.5`)
  - `pnpm backlog:prove-red` on BUG-604, BUG-605, and BUG-607 → RED then GREEN
- 证据坐标: `runtime/e2e/decision/dsh-page-report.json`, `tests/cli/concurrency.e2e.mjs`, `tests/checks/e2e/e2e-preflight.test.mjs`, `tests/checks/backlog/prove-red.test.mjs`
- 先红检查: `concurrency.e2e.mjs` failed with `restore must refuse while another process holds the lock` before `lock-holder.mjs` `--manual` support; `e2e-preflight.test.mjs` failed before `resolveSignedInWorkspace` and `pnpm test:page:decision` failed with 400 cross-workspace bind refusal; `prove-red.test.mjs` failed with `{ passed: 0, failed: 0, skipped: 0 }` on ANSI-colored Vitest 4 output before `ANSI_SGR_RE` stripping; all three verified via `pnpm backlog:prove-red`.
- 未执行的检查: none

## Deviation Register

- none: non-pack test & probe harness only (`--no-spec`, zero changes under `packages/bizsim-pack/`)
