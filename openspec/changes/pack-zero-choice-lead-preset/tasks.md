# Tasks: pack-zero-choice-lead-preset

## 1. Bundle default preset & UI preset suppression

- [ ] 1.1 Add red contract test in `tests/contracts/` (`agent-preset-default`) checking `cordis.patch.yml`, real upstream `AgentPresetRegistry.Config` schema, user Settings / profile override precedence, and `ui-agent-preset: disabled: true`
- [ ] 1.2 Mount `agent-preset-registry` (`config.default: lead`) and disable `ui-agent-preset` in `packages/bizsim-pack/cordis.patch.yml`; mirror `@deepseek-ai/dsh-agent-preset-registry` in `packages/bizsim-pack/package.json` + root `package.json`; update `tests/contracts/dsh-bundle-composition.spec.mjs` and swap negative peer sentinel in `tests/checks/gates/framework.test.mjs`
- [ ] 1.3 Narrow `R-005 -> R-059` in `openspec/rejected/platform.md`; sync `docs/reference/spec-trace.md`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`, `tools/release/export-dist.mjs`, and `_dist/安装手册.md` via `pnpm export-dist`

## 2. Sighting

- [ ] 2.1 Real entry: `dsh --profile bizsim` bundle composition composes base + web-app + bizsim-pack over real `applyEntryPatches`
- [ ] 2.2 Falsifier: remove `default: lead` or `ui-agent-preset` in `packages/bizsim-pack/cordis.patch.yml`; contract test goes RED; restore

## Delivery Record

- 外部行为: （开卡提案阶段）`dsh --profile bizsim` 新会话默认以 `lead` 启动并默认隐藏 `ui-agent-preset`，个人 `selectedDefault` 与 profile patch 覆写仍优先
- 影响面: `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `openspec/rejected/platform.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader / composition drift
- 选层理由: Real `applyEntryPatches` composition + upstream `AgentPresetRegistry.Config` import catches missing row IDs, upstream config key drift, and override precedence in milliseconds without launching a live DSH server
- 台阶: 2
- 实际跑了什么: `pnpm openspec:check`（提案形态校对中；代码实施后补齐测试结果）
- 证据坐标: `tests/contracts/dsh-bundle-composition.spec.mjs`（待补 `agent-preset-default` 新建用例）
- 先红检查: 待写入红灯测试后执行 `node --test tests/contracts/agent-preset-default.spec.mjs` 采集先红证据
- 未执行的检查: `pnpm verify --strict-warnings`, `pnpm test`, `pnpm test:coverage`（提案刚开立，尚未开始代码修改）

## Deviation Register

- none: scoped purely to bundle composition, rejected-route narrowing, tests, and docs
