# Tasks: pack-zero-choice-lead-preset

## 1. Bundle default preset & UI preset suppression

- [x] 1.1 Add red contract test in `tests/contracts/` (`agent-preset-default`) checking `cordis.patch.yml`, real upstream `AgentPresetRegistry.Config` schema, user Settings / profile override precedence, and `ui-agent-preset: disabled: true`
- [x] 1.2 Mount `agent-preset-registry` (`config.default: lead`) and disable `ui-agent-preset` in `packages/bizsim-pack/cordis.patch.yml`; mirror `@deepseek-ai/dsh-agent-preset-registry` in `packages/bizsim-pack/package.json` + root `package.json`; update `tests/contracts/dsh-bundle-composition.spec.mjs` and swap negative peer sentinel in `tests/checks/gates/framework.test.mjs`
- [x] 1.3 Narrow `R-005 -> R-059` in `openspec/rejected/platform.md`; sync `docs/reference/spec-trace.md`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`, `tools/release/export-dist.mjs`, and `_dist/安装手册.md` via `pnpm export-dist`

## 2. Sighting

- [x] 2.1 Real entry: `dsh --profile bizsim` bundle composition composes base + web-app + bizsim-pack over real `applyEntryPatches`
- [x] 2.2 Falsifier: remove `default: lead` or `ui-agent-preset` in `packages/bizsim-pack/cordis.patch.yml`; contract test goes RED; restore

## Delivery Record

- 外部行为: `dsh --profile bizsim` 新会话默认以 `lead` 启动（`agent-preset-registry` `config.default: lead`）并默认隐藏角色选择入口（`ui-agent-preset: disabled: true`），同时保留个人 `selectedDefault` 与 profile patch 覆写优先级
- 影响面: `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `openspec/rejected/platform.md`, `openspec/changes/archive/INDEX.md`, `checks/release/profile-smoke.mjs`, `checks/release/artifact-manifest.json`, `checks/test/suite-census.json`, `docs/reference/spec-trace.md`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`, `tools/release/export-dist.mjs`, `_dist/安装手册.md`, `tests/contracts/agent-preset-default.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/README.md`, `tests/checks/gates/framework.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader / composition drift
- 选层理由: Real `applyEntryPatches` composition + upstream `AgentPresetRegistry.Config` import + `checks/release/profile-smoke.mjs` catches missing row IDs, upstream config key drift, profile install composition, and override precedence without launching a live model
- 台阶: 2
- 实际跑了什么: `node --test tests/contracts/doc-structure.spec.mjs tests/contracts/agent-preset-default.spec.mjs tests/contracts/dsh-bundle-composition.spec.mjs tests/checks/gates/framework.test.mjs` (33/33 PASS); `node checks/release/profile-smoke.mjs` (PASS); `pnpm openspec:check` (PASS); `pnpm test` 归档与 baseline settle 后复核
- 证据坐标: `tests/contracts/agent-preset-default.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/checks/gates/framework.test.mjs`, `checks/release/profile-smoke.mjs`
- 先红检查: `node --test tests/contracts/agent-preset-default.spec.mjs` 改动前实测红灯（1 fail / 2 pass，`cordis.patch.yml` 缺少 `agent-preset-registry` `default: lead`），改动后 3/3 转绿
- 未执行的检查: none（归档与 settle 后补齐全量 `pnpm test`、`pnpm test:coverage`、`pnpm verify --strict-warnings`）

## Deviation Register

- none: scoped purely to bundle composition, rejected-route narrowing, tests, and docs
