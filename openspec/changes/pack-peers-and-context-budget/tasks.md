# Tasks

## 1. 宿主依赖镜像与 `locale` Schema 守卫（AC1, AC3）

- [ ] 1.1 在 `tests/checks/gates/framework.test.mjs` 与 `tests/contracts/locale-default.spec.mjs` 先写红灯测试：补丁引用与 `peerDependencies` / 根 `devDependencies` 双向对齐（含缺包、多包、残留 `experimental-agent-team` 负例）及 `@deepseek-ai/dsh-client-locale` `Config` 字段精确守卫
- [ ] 1.2 更新 `packages/bizsim-pack/package.json`、根 `package.json`（运行 `pnpm install` 刷新 `pnpm-lock.yaml`）与 `checks/gates/pack.mjs`，实现动态补丁包名提取与双向门禁校验
- [ ] 1.3 更新 `packages/bizsim-pack/README.md` 补充常驻/按需上下文预算说明并修正 `rc.3` → `rc.5` 基线描述，对齐 `docs/distribution/pack-conformance.md`

## 2. 常驻提示词去重与字节预算硬上限（AC2）

- [ ] 2.1 在 `tests/contracts/presets.spec.mjs` 先写常驻字节预算硬上限断言（`lead.patchBytes <= 6200`、`totals.patchBytes <= 16500`、`totals.skillCatalogBytes <= 2200`）并观察当前 `6899` / `17002` 红灯
- [ ] 2.2 精简 `packages/bizsim-pack/presets/lead/preset.patch.yml` 冗余叙述，同步在 `checks/release/profile-smoke.mjs` 增加相同字节上限门禁，运行 `pnpm surface:record` 更新 `snapshots/surface/assembled.json`，并更新 `docs/reference/spec-trace.md` 与 `checks/test/suite-census.json`

## 3. Sighting

- [ ] 3.1 Real entry: 运行 `pnpm surface:record`（走真实清洁临时 `DSH_HOME` 安装 tarball + 启动 DSH Web + `--dump-config` 录制组装表面）及 `pnpm verify:fast` + `pnpm test:spec` + `pnpm test:checks`
- [ ] 3.2 Falsifier: 临时在 `packages/bizsim-pack/package.json#peerDependencies` 删去 `@deepseek-ai/dsh-tool-subagent-control` 实跑 `pnpm verify:fast` 确认 `pack` 门禁报红，随后恢复转绿

## Delivery Record

- 外部行为: 插件包 `peerDependencies` 与根仓 `devDependencies` 1:1 精确镜像补丁与客户端注入宿主包，`lead` 常驻上下文去重并受硬字节上限门禁保护，`locale` 整行替换受上游真实 `Config` Schema 守卫
- 影响面: `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `checks/gates/pack.mjs`, `checks/release/profile-smoke.mjs`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/README.md`, `docs/distribution/pack-conformance.md`, `docs/reference/spec-trace.md`, `snapshots/surface/assembled.json`, `checks/test/suite-census.json`, `tests/checks/gates/framework.test.mjs`, `tests/contracts/presets.spec.mjs`, `tests/contracts/locale-default.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not collected (open proposal)
- 证据坐标: not collected (open proposal)
- 先红检查: not collected (open proposal)
- 未执行的检查: `probes/e2e/session.mjs`（需真模型密钥）

## Deviation Register

- none: 按提案范围实施
