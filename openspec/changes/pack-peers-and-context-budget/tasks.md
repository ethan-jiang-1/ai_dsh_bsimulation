# Tasks

## 1. 宿主依赖镜像与 `locale` Schema 守卫（AC1, AC3）

- [x] 1.1 在 `tests/checks/gates/framework.test.mjs` 与 `tests/contracts/locale-default.spec.mjs` 先写红灯测试：补丁引用与 `peerDependencies` / 根 `devDependencies` 双向对齐（含缺包、多包、残留 `experimental-agent-team` 负例）及 `@deepseek-ai/dsh-client-locale` `Config` 字段精确守卫
- [x] 1.2 更新 `packages/bizsim-pack/package.json`、根 `package.json`（运行 `pnpm install --no-frozen-lockfile` 刷新 `pnpm-lock.yaml`）与 `checks/gates/pack.mjs`，实现动态补丁包名提取与双向门禁校验
- [x] 1.3 更新 `packages/bizsim-pack/README.md` 补充常驻/按需上下文预算说明并修正 `rc.3` → `rc.5` 基线描述，对齐 `docs/distribution/pack-conformance.md`

## 2. 常驻提示词去重与字节预算硬上限（AC2）

- [x] 2.1 在 `tests/contracts/presets.spec.mjs` 先写常驻字节预算硬上限断言（`lead.patchBytes <= 6200`、`totals.patchBytes <= 16500`、`totals.skillCatalogBytes <= 2200`）并观察当前 `6899` / `17002` 红灯
- [x] 2.2 精简 `packages/bizsim-pack/presets/lead/preset.patch.yml` 冗余叙述，同步在 `checks/release/profile-smoke.mjs` 增加相同字节上限门禁，运行 `node checks/release/profile-smoke.mjs --record-surface` 更新 `snapshots/surface/assembled.json`（`lead.patchBytes = 5420`、`totals.patchBytes = 15523`），并更新 `checks/test/suite-census.json`（`docs/reference/spec-trace.md` 于归档合并主规格时同步写入）
- [ ] 2.3 提交包改动后运行 `pnpm export-dist` 刷新 `_dist/安装手册.md` 与 `checks/release/artifact-manifest.json`，并实跑完整 `pnpm test:checks` 与 `pnpm verify` 确认零红灯零警告

## 3. Sighting

- [x] 3.1 Real entry: 运行 `node checks/release/profile-smoke.mjs --record-surface`（清洁临时 `DSH_HOME` 安装 tarball + 启动 DSH Web + `--dump-config` 录制组装表面，`lead.patchBytes` 6899→5420 B、`totals.patchBytes` 17002→15523 B）及 `pnpm verify:fast` + 契约与门禁测试套件
- [x] 3.2 Falsifier: 临时从 `packages/bizsim-pack/package.json#peerDependencies` 删除 `@deepseek-ai/dsh-tool-subagent-control` 实跑 `checkPack` 确认报红 `peerDependencies missing @deepseek-ai/dsh-tool-subagent-control`，恢复后转绿

## Delivery Record

- 外部行为: 插件包 `peerDependencies` 与根仓 `devDependencies` 1:1 精确镜像补丁与客户端注入宿主包，`lead` 常驻上下文去重并受硬字节上限门禁保护，`locale` 整行替换受上游真实 `Config` Schema 守卫
- 影响面: `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `checks/gates/index.mjs`, `checks/gates/pack.mjs`, `checks/gates/release.mjs`, `checks/release/profile-smoke.mjs`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/README.md`, `docs/distribution/pack-conformance.md`, `snapshots/surface/assembled.json`, `checks/test/suite-census.json`, `tests/checks/gates/framework.test.mjs`, `tests/contracts/presets.spec.mjs`, `tests/contracts/locale-default.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node checks/release/profile-smoke.mjs --record-surface` (PASS; `lead.patchBytes=5420`, `totals.patchBytes=15523`), `pnpm verify:fast` (19/19 PASS), `node --import ./checks/test/preload.mjs --test tests/checks/gates/framework.test.mjs tests/contracts/presets.spec.mjs tests/contracts/locale-default.spec.mjs tests/contracts/doc-contract.spec.mjs tests/contracts/executive-language.spec.mjs tests/lib/gates/brief.e2e.mjs` (PASS)
- 证据坐标: `tests/checks/gates/framework.test.mjs` :: `checkPack enforces exact peerDependencies and root devDependencies mirroring against patches and client.inject`, `tests/contracts/presets.spec.mjs` :: `assembled resident prompt surface stays within lead, total patch, and skill catalog byte ceilings`, `tests/contracts/locale-default.spec.mjs` :: `upstream @deepseek-ai/dsh-client-locale Config schema exposes only preference so wholesale row override is safe`
- 先红检查: 实现前运行 `node --import ./checks/test/preload.mjs --test tests/checks/gates/framework.test.mjs tests/contracts/presets.spec.mjs tests/contracts/locale-default.spec.mjs` 观察 3 项预期红灯（缺包未拦、`@deepseek-ai/dsh-client-locale` 未装、`lead.patchBytes=6899 > 6200`）；实现后 `FALSIFIER_RED_CONFIRMED` 验证删 `@deepseek-ai/dsh-tool-subagent-control` 报红并还原转绿
- 未执行的检查: `probes/e2e/session.mjs`（需真模型密钥）

## Deviation Register

- `checks/gates/index.mjs`, `checks/gates/release.mjs`: 首次在本仓开启 `pre-commit`（`pnpm verify:fast`）修改 `packages/bizsim-pack/` 时暴露出死锁（`export-dist` 要求提交后干净工作区记录 `HEAD` commit，而 `verify:fast` 此前在提交前对 `artifact cut-commit drift` 报硬错误）；在 `--skip-pack`（本地快速提交层）将该滞后检查降为 `warning`，在完整 `pnpm verify`（`pre-push`/CI）维持硬错误阻断。新增 `distribution` requirements 的 `spec-trace.md` 行随 `openspec:archive` 同步写入。
