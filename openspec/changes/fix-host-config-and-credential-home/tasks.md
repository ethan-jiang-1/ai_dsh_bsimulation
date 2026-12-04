# Tasks

## 1. Host Config & Credential Home Resolution

- [x] 1.1 Red tests first in `tests/contracts/host-exports.spec.mjs` and `tests/lib/host/host-credentials.spec.mjs` (confirmed 3 RED before implementation).
- [x] 1.2 Implement `Config` leaf validation fixes (`src/index.js`) and `expandHome`/`resolveHostHomeAndProfile` reuse (`src/lib/setup-record.mjs`, `src/host/default-workspace.mjs`, `src/host/credentials.mjs`).
- [x] 1.3 Run targeted tests, update test census, and prove-red each carried bug card (`BUG-478`, `BUG-503`, `BUG-489`).

## 2. Sighting

- [x] 2.1 Real entry: DSH plugin load validates `Config` and startup invokes `inheritCredentials(ctx, options)` with `BSIM_HOME` / tilde homes; verified across `tests/contracts/host-exports.spec.mjs` + `tests/contracts/dsh-loader-composition.spec.mjs` + `tests/lib/host/host-credentials.spec.mjs`.
- [x] 2.2 Falsifier: Reverting each minimal hunk in `BUG-478`, `BUG-503`, `BUG-489` fails the corresponding spec (`pnpm backlog:prove-red` RED -> GREEN).

## Delivery Record

- 外部行为: `Config` 正确放行 `credentials.inherit` / `credentials.sourceHome` 与纯对象 `defaultWorkspace.env`，拒绝字符串型 `defaultWorkspace.env`；`inheritCredentials` 与 `resolveHostHomeAndProfile` 一致解析 `BSIM_HOME` 与 `~` 路径。
- 影响面: `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/lib/setup-record.mjs`, `checks/test/suite-census.json`, `tests/contracts/host-exports.spec.mjs`, `tests/lib/host/host-credentials.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader
- 选层理由: `Config['~standard'].validate` 与 `inheritCredentials` 均是纯函数/确定性进程内契约，L0 单测与 `dsh-loader-composition` 直接覆盖其真实导入路径；无需更重 GUI。
- 台阶: 1, 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/contracts/host-exports.spec.mjs tests/lib/host/host-credentials.spec.mjs tests/contracts/dsh-loader-composition.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (39/39 pass); `pnpm test:census -- --update`; `pnpm verify:fast`; `pnpm backlog:prove-red` on BUG-478, BUG-503, BUG-489.
- 证据坐标: `tests/contracts/host-exports.spec.mjs`, `tests/lib/host/host-credentials.spec.mjs`
- 先红检查: `tests/contracts/host-exports.spec.mjs` (BUG-478, BUG-503) 与 `tests/lib/host/host-credentials.spec.mjs` (BUG-489) 在修改源码前观察到 3 处失败。
- 未执行的检查: full `pnpm verify --strict-warnings` / `pnpm test:mutants` deferred to final batch settlement per repo cadence.

## Deviation Register

- none: all three bugs share `platform/host-boundary` config & home resolution contract and land together cleanly.
