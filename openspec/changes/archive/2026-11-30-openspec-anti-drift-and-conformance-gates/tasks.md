# Tasks

## 1. Shared recursive spec discovery and full shipped-surface guard

- [x] 1.1 Add `discoverSpecFiles` in `checks/gates/lib.mjs` and wire it into `checks/gates/process.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/openspec.mjs`, `checks/gates/archive-status.mjs`, and `tests/contracts/spec-trace.spec.mjs` (plus `run/gates` forward-compatibility)
- [x] 1.2 Derive `isShippedPackPath` in `checks/gates/openspec.mjs` from `packages/bizsim-pack/package.json#files` + `src/client/**` + `package.json`, and wire it into `skipSpecsRuntimeErrors` and `isCoreImpactFile`

## 2. `x-conforms-to` exit, anti-pollution, capacity ratchet, and docs alignment

- [x] 2.1 Implement `parseConformsTo`, `conformsToErrors`, `--conforms-to` in `tools/openspec/new-change.mjs`, and archive-time enforcement in `tools/openspec/archive-change.mjs`
- [x] 2.2 Implement `specPollutionFindings`, `deltaPollutionErrors`, and `mainSpecHealthErrors` (with `SUPPORTED_SCHEMA_MIN` from `compat.mjs` and temporary `LEGACY_SPEC_RATCHET`), and update `removedRequirementErrors` for nested/retired paths
- [x] 2.3 Align `openspec/methods/bug-fix.md` (Step 0 & Step 7 `--conforms-to`) and `openspec/AGENTS.md` (within 60 non-empty line budget)

## 3. Sighting and verification

- [x] 3.1 Real entry: run `pnpm test:census -- --write`, `pnpm test:checks`, `pnpm test:spec`, `pnpm openspec:check`, and `pnpm verify:fast`
- [x] 3.2 Falsifier: verify `openspec-flow.test.mjs`, `repo-gates.test.mjs`, and `spec-trace.spec.mjs` reject unguarded `presets/`/`scaffold/` edits, invalid `x-conforms-to`, polluted deltas, over-ceiling/ratchet-violating main specs, and verify nested `<domain>/<capability>` discovery

## Delivery Record

- 外部行为: 将 OpenSpec 受控上线面从仅 `src/` 扩大至 `packages/bizsim-pack/package.json#files` 完整打包产物（含 `presets/`、`scaffold/`、`scripts/`、`cordis.patch.yml`、`src/client/`、`client/`、`locale/`、`package.json`）；落地 OpenSpec 原生 `x-conforms-to: <capability>::<requirement>` 契约内修复出口与 `--conforms-to` 脚手架并同步更新 `bug-fix.md` 与 `openspec/AGENTS.md`；新增 Delta 零容忍反污染、主 Spec 容量红线（≤25 条 / ≤500 行）与临时递减棘轮；全仓统一 `discoverSpecFiles` 递归支持 `<domain>/<capability>` 嵌套能力
- 影响面: `checks/gates/lib.mjs`, `checks/gates/openspec.mjs`, `checks/gates/process.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/archive-status.mjs`, `tools/openspec/new-change.mjs`, `tools/openspec/archive-change.mjs`, `openspec/methods/bug-fix.md`, `openspec/AGENTS.md`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/contracts/spec-trace.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate
- 选层理由: 本变更全部为仓库确定性门禁、CLI 包装器与静态扫描规则，通过 `tests/checks/`、`tests/contracts/spec-trace.spec.mjs`、`pnpm openspec:check` 与 `pnpm verify:fast` 可直接观测每一条规则的正反例（无需启动宿主或浏览器）
- 台阶: n/a
- 实际跑了什么: `pnpm test:census -- --write`, `node --test tests/checks/gates/openspec-flow.test.mjs tests/checks/gates/repo-gates.test.mjs tests/contracts/spec-trace.spec.mjs` (126/126 PASS), `pnpm test:checks`, `pnpm test:spec`, `pnpm openspec:check`, `pnpm verify:fast`
- 证据坐标: `tests/checks/gates/openspec-flow.test.mjs` :: `skip_specs and core impact cover full shipped pack surface including presets, scaffold, scripts, and cordis patch`, `x-conforms-to validates targets (flat and nested), permits shipped pack bugfixes, and requires test evidence when applied`, `anti-pollution and capacity gates reject polluted deltas, enforce ceilings/ratchets, and avoid false positives`, `nested domain/capability paths work across checkChangeShape, removedRequirementErrors, and seamProofErrors`, `new-change CLI --conforms-to rejects unknown targets fail-closed before creating any directory`; `tests/checks/gates/repo-gates.test.mjs` :: `docs-links gate discovers superseded requirements under nested domain/capability deltas`; `tests/contracts/spec-trace.spec.mjs` :: `spec discovery walks nested domain/capability paths recursively`
- 先红检查: 修改前 `skipSpecsRuntimeErrors` 对 `presets/lead/preset.patch.yml` 与 `scaffold/AGENTS.md` 放行，且 `docs-links`/`spec-trace`/`removedRequirementErrors` 仅 1 层扫描 `openspec/specs/`；改后全部回归用例先红后绿
- 未执行的检查: `pack-artifact`/`pack-install`（`verify:fast` 跳过，因未触碰 `packages/bizsim-pack/`）

## Deviation Register

- none: landed cleanly within the planned `skip_specs: true` repository-gate scope
