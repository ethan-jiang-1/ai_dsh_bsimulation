# Tasks

## 1. Control plane, schema, and templates

- [x] 1.1 Refine `openspec/config.yaml` (`context`, `rules.specs`, `rules.{proposal,design,tasks}`, `operations.{apply,archive}.guidance`) and verify `openspec instructions {proposal,specs,design,tasks,apply,archive} --json`
- [x] 1.2 Tighten `openspec/schemas/bizsim/schema.yaml` (`design.requires: [proposal, specs]`, `apply.requires: [proposal, design, tasks]`, DSH-native instructions) and align `templates/spec.md` & `templates/design.md`, verified via `openspec schema validate bizsim` and `tests/checks/test/lane-ssot.test.mjs`

## 2. Thin Capability Catalog, triggers, and scaffolder

- [x] 2.1 Upgrade `openspec/methods/issues-to-openspec.md` Step 2 to a 5-column thin Capability Catalog + controlled-rebaseline playbook, and update `checks/gates/process.mjs#parseCapabilityCatalog` with a regression test in `tests/checks/gates/repo-gates.test.mjs` (+ `suite-census.json`)
- [x] 2.2 Add `T-028` periodic spec-truth inspection trigger to `openspec/triggers.md` and two-step narrow discovery hints to `tools/openspec/new-change.mjs`

## 3. Sighting

- [x] 3.1 Real entry: run `openspec schema validate bizsim` and `openspec instructions {proposal,specs,design,tasks,apply,archive} --change openspec-control-plane-and-catalog --json` and verify exact `rules`/`operationGuidance`/`dependencies` routing
- [x] 3.2 Falsifier: verify `tests/checks/gates/repo-gates.test.mjs` fails when a nested `cockpit/ui` spec fixture lacks its Catalog row, and passes when present

## Delivery Record

- 外部行为: 配对 `openspec/config.yaml`（补齐 6 条 `rules.specs`、精炼 DSH 双面 `context` 与 `operations` 指引）、收紧 `openspec/schemas/bizsim/schema.yaml` DAG 为 `proposal -> specs -> design -> tasks` 并对齐模板、将 `issues-to-openspec.md` 升级为 5 列薄 Capability Catalog（`process.mjs` 兼容 2 列与 5 列及嵌套路径）、新增 `T-028` 巡检触发器与 `new-change.mjs` 两步窄发现提示
- 影响面: `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `openspec/schemas/bizsim/templates/spec.md`, `openspec/schemas/bizsim/templates/design.md`, `openspec/methods/issues-to-openspec.md`, `openspec/triggers.md`, `tools/openspec/new-change.mjs`, `checks/gates/process.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/checks/openspec/openspec-config.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema
- 选层理由: 本变更仅涉及 OpenSpec schema/config 路由与仓库 `process` 门禁，`openspec schema validate` + `openspec instructions --json` + `tests/checks/**/*.test.mjs` 是直接观测 schema/gate 契约的最低确定性层（无需启动宿主或浏览器）
- 台阶: n/a
- 实际跑了什么: `npx openspec schema validate bizsim`, `npx openspec instructions {proposal,specs,design,tasks,apply,archive} --change openspec-control-plane-and-catalog --json`, `pnpm test:census -- --write`, `pnpm test:checks` (64 suites / 530 tests PASS), `pnpm openspec:check`, `pnpm verify:fast` (21/21 gates PASS)
- 证据坐标: `tests/checks/gates/repo-gates.test.mjs` :: `process gate parses 5-column thin Capability Catalog including nested domain/capability paths`; `tests/checks/test/lane-ssot.test.mjs` (6/6 PASS); `openspec instructions specs --json` (`rulesCount: 6`, `design.deps: [proposal:done, specs:skipped]`)
- 先红检查: 新建 5 列薄 Catalog 前 `process.mjs` 旧正则 `^\|\s*([^|]+?)\s*\|\s*`([a-z0-9][a-z0-9/-]*)`\s*\|?\s*$` 仅匹配 2 列，对 5 列及嵌套路径缺行用例先红后绿
- 未执行的检查: `pack-artifact`/`pack-install`（`verify:fast` 跳过，因未触碰 `packages/bizsim-pack/`）

## Deviation Register

- none: landed cleanly within the planned `skip_specs: true` tooling scope
