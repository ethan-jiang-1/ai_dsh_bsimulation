# Tasks

## 1. Customization legibility, catalog generator, and what-if single source

- [x] 1.1 Write failing-capable contract & drift specs first (`tests/contracts/extension-catalog.spec.ts` checking `SHARED_FORMULAS` / `SHARED_METRIC_LABELS` single source, zero catalog drift, mutated-catalog red failure, 2-hop customization reachability, and `.agents/` hygiene rejection; `tests/contracts/cockpit-studio.spec.ts` asserting strict identity `WHAT_IF_FORMULAS === SHARED_FORMULAS`)
- [x] 1.2 Converge `packages/bizsim-pack/src/shared/what-if.ts` (`SHARED_FORMULAS` + `SHARED_DOMAIN_CHECKS` + `SHARED_METRIC_LABELS`) across `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, and `packages/bizsim-pack/src/client/contract/what-if-calc.ts`
- [x] 1.3 Author `docs/engineering/customization-architecture.md` and three Fresh Agent SOPs (`sop-add-industry-profile.md`, `sop-add-formula-or-gate.md`, `sop-add-simulation-method.md`), and wire 2-hop links from `CONTEXT-MAP.md` and `docs/README.md` with zero tracked `.agents/` files
- [x] 1.4 Implement `tools/build/extension-catalog.ts` (`pnpm catalog:gen` / `pnpm catalog:check`), generate `docs/reference/extension-catalog.generated.md`, and align `tests/contracts/README.md`, `tests/contracts/doc-structure.spec.ts`, `checks/test/docs-suites.ts`, `tests/checks/dev/docs-lane.test.ts`, and `tools/README.md`

## 2. Sighting

- [x] 2.1 Real entry: `CONTEXT-MAP.md` -> `docs/engineering/customization-architecture.md` -> `docs/reference/extension-catalog.generated.md`, plus `pnpm catalog:check` and `bsim calc` (`tests/lib/method/calc.spec.ts`); verified `EXTENSION_CATALOG_REL` contains live `SHARED_FORMULAS`, `GATES`, `COMMANDS`, role presets, and Cockpit slots
- [x] 2.2 Falsifier: replaced `calc.runway.v1` with `calc.broken.v0` in `docs/reference/extension-catalog.generated.md` -> `pnpm catalog:check` exited 1 (`extension-catalog: FAIL (docs/reference/extension-catalog.generated.md drifted from live source; run \`pnpm catalog:gen\`)`); restored via `pnpm catalog:gen` -> `pnpm catalog:check` exited 0 (`PASS`), plus in-process negative control in `tests/contracts/extension-catalog.spec.ts`

## Delivery Record

- 外部行为: 无外部运行协议变更；新增面向 Fresh Coding Agent 的定制架构地图、3 份任务 SOP 与源码生成扩展目录（`docs/reference/extension-catalog.generated.md`），并将 What-If 公式/域检查/标签收敛至 `packages/bizsim-pack/src/shared/what-if.ts` 单一事实源。
- 影响面: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `tools/build/extension-catalog.ts`, `checks/test/docs-suites.ts`, `package.json`, `CONTEXT-MAP.md`, `docs/README.md`, `tools/README.md`, `docs/engineering/customization-architecture.md`, `docs/engineering/sop-add-industry-profile.md`, `docs/engineering/sop-add-formula-or-gate.md`, `docs/engineering/sop-add-simulation-method.md`, `docs/reference/extension-catalog.generated.md`, `tests/contracts/extension-catalog.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/contracts/README.md`, `tests/checks/dev/docs-lane.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / rule drift
- 选层理由: 源码生成目录漂移与 `what-if` 单一事实源对象身份（`FORMULAS === SHARED_FORMULAS` / `WHAT_IF_FORMULAS === SHARED_FORMULAS`）只能在进程内模块绑定与目录比较层检验；纯静态 grep 看不到运行时引用同一性，跨进程 CLI/浏览器对证明该类问题属于冗余开销，因此 L0 契约 spec 为最低充分层
- 台阶: 2
- 实际跑了什么: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm catalog:check && pnpm test:docs (144/144) && pnpm test (300/300 files, 2799/2799 tests) && pnpm test:client:whole (6/6 files, 43/43 tests) && pnpm verify --strict-warnings (32/32 gates, 0 warnings)`
- 证据坐标: `tests/contracts/extension-catalog.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/lib/method/calc.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `docs/reference/extension-catalog.generated.md`
- 先红检查: 修改 `docs/reference/extension-catalog.generated.md`（`calc.runway.v1` -> `calc.broken.v0`）后 `pnpm catalog:check` 退出码 `1` 并报错 `drifted from live source`，运行 `pnpm catalog:gen` 后恢复 `PASS`（退出码 `0`）；另含 `tests/contracts/extension-catalog.spec.ts` 内存漂移负例
- 未执行的检查: `none`

## Deviation Register

- none: scoped cleanly per proposal and blueprint (`tests/checks/dev/docs-lane.test.ts` updated alongside `DOC_MIN_TESTS` bump to consume the live floor constant instead of hardcoded `138`)
