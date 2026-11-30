# Tasks

## 1. Rebuild `openspec/specs/` into 5 domains / 17 nested capabilities

- [x] 1.1 Write all 17 nested `<domain>/<capability>/spec.md` files (138 requirements, max 17/cap, zero `BUG-`/`ISSUE-`/`checks/`/`tests/`/`v0..v6` pollution, <=500 chars per requirement body) and remove the 13 flat legacy spec directories
- [x] 1.2 Verify `openspec list --specs --json`, `openspec validate --specs --strict` (17/17 pass), and clear `LEGACY_SPEC_RATCHET = {}` in `checks/gates/openspec.mjs`

## 2. Synchronize repo anchors, retire `run-protocol-map.md`, and register `D150`

- [x] 2.1 Update thin Capability Catalog (`openspec/methods/issues-to-openspec.md`), 138/138 `docs/reference/spec-trace.md`, `CHARTER.md`, `docs/reference/{decisions,decision-homes}.md` (`D150`), `openspec/triggers.md` (`T-017` resolved), and `openspec/changes/archive/STATUS.md` (`v11`/`v7..v11`, debt settled, old→new map)
- [x] 2.2 Retire `run-protocol-map.md`, update all `docs/` links and `docs/architecture/artifact-grammar.md` §9, `tools/openspec/map-guard.mjs`, and affected tests (`authority`, `engine-range-authority`, `doc-contract`, `spec-trace`, `retired-entry-carrier`)

## 3. Sighting and verification

- [x] 3.1 Real entry: run `pnpm test:census -- --write`, `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test:checks`, `pnpm test:spec`, and `node --test tests/lib/cockpit/retired-entry-carrier.e2e.mjs`
- [x] 3.2 Falsifier: verify `mainSpecHealthErrors(root, { ratchet: {} })` returns 0 errors on the 17 rebaselined specs and fails immediately if any spec exceeds 25 reqs, 500 lines, or introduces pollution

## Delivery Record

- 外部行为: 执行 `openspec/specs/` 受控重基线（D150，零产品运行时改动）：将 13 个扁平域 / 327 条存量需求无损压实重整为 5 域 17 能力两层嵌套基线（138 条，单域 ≤17 条），清退 7 条非产品内部门禁/TS 约定与 `v0..v6` 死版本条款，清零 `checks/gates/openspec.mjs#LEGACY_SPEC_RATCHET`，同步薄 Catalog、`spec-trace.md`、`CHARTER.md`、`STATUS.md`、`decisions.md`、`docs/` 与合约测试，关闭 `T-017` 并退休 `run-protocol-map.md`
- 影响面: `openspec/specs/`, `checks/gates/openspec.mjs`, `openspec/methods/issues-to-openspec.md`, `openspec/triggers.md`, `openspec/changes/archive/STATUS.md`, `CHARTER.md`, `docs/README.md`, `docs/distribution/contract.md`, `docs/distribution/pack-conformance.md`, `docs/architecture/artifact-grammar.md`, `docs/architecture/cockpit.md`, `docs/architecture/data-and-storage.md`, `docs/architecture/overview.md`, `docs/architecture/roles-and-pev.md`, `docs/architecture/run-state.md`, `docs/architecture/simulation-method.md`, `docs/architecture/traces-and-feedback.md`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `docs/reference/spec-trace.md`, `tools/openspec/map-guard.mjs`, `tests/contracts/authority.spec.mjs`, `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/engine-range-authority.spec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema
- 选层理由: 本变更零运行时改动，全部为规范基线、文档锚点与静态/契约测试同步，`openspec validate --specs --strict`、`pnpm test:checks`、`pnpm test:spec`、`retired-entry-carrier.e2e.mjs` 与 `pnpm verify:fast` 是直接观测所有契约锚点与零棘轮门禁的最低确定性层
- 台阶: n/a
- 实际跑了什么: `pnpm test:census -- --write`, `npx openspec list --specs --json`, `npx openspec validate --specs --strict` (17/17 PASS), `pnpm test:checks`, `pnpm test:spec`, `node --test tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `pnpm verify:fast`
- 证据坐标: `openspec validate --specs --strict` (17 passed, 0 failed); `mainSpecHealthErrors(root, { ratchet: {} })` (0 errors); `tests/contracts/spec-trace.spec.mjs` (138/138 1:1 proof rows PASS); `tests/contracts/{authority,engine-range-authority,doc-contract}.spec.mjs` & `tests/lib/cockpit/retired-entry-carrier.e2e.mjs` PASS
- 先红检查: 清零 `LEGACY_SPEC_RATCHET` 前 13 个扁平域在 `mainSpecHealthErrors(root, { ratchet: {} })` 上大量超限报红，且首次 `--strict` 暴露 13 份 spec 存在 >500 字符超长条款；压实重基线后全部转绿
- 未执行的检查: `pack-artifact`/`pack-install`（`verify:fast` 跳过，因未触碰 `packages/bizsim-pack/`）

## Deviation Register

- none: landed cleanly as a zero-runtime-change Controlled Rebaseline (`D150`, `skip_specs: true`)
