# Tasks

## 1. 宿主凭据 Provider 构造守卫与适配器台账（AC1）

- [ ] 1.1 在 `tests/lib/host/host-credentials.spec.mjs` 先写红灯测试：非函数 `Context`/`Provider` 构造器或挂载后缺失 `describe`/`resolve` 时平稳降级为 `unreadable-source` 且日志不泄密
- [ ] 1.2 在 `packages/bizsim-pack/src/host/credentials.mjs` 的 `readSourceValues` 中实现显式类型守卫，并在 `docs/distribution/pack-conformance.md` §4 与 `docs/distribution/contract.md` 登记第五项 DSH 私有适配器

## 2. 诚实化 `bsim doctor`、数据卡与凭据优先级文档（AC2, AC3）

- [ ] 2.1 在 `tests/cli/doctor-checks.e2e.mjs`、`tests/cli/setup-data.e2e.mjs` 与 `tests/contracts/doc-contract.spec.mjs` 先写红灯测试：断言 `doctor` 不再输出 `mode`/`confinement`、对 `0644` 或符号链接 `.credentials.yaml` 报 `FAIL credentials`、对 `0600` 或缺失报 `PASS credentials`，且 `doctor --data` 与数据卡包含 `credentials`
- [ ] 2.2 更新 `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 与 `docs/architecture/data-and-storage.md`、`docs/distribution/standalone.md`、`docs/engineering/dev-environment.md`、`README.md`、`packages/bizsim-pack/README.md`，刷新 `checks/test/suite-census.json`
- [ ] 2.3 提交包改动后运行 `pnpm export-dist` 与 `pnpm test:mutants --record-baseline` 刷新分发摘要与变异基线，并实跑 `pnpm verify` 与相关测试车道

## 3. Sighting

- [ ] 3.1 Real entry: 实跑 `bsim doctor --data`、`tests/cli/doctor-checks.e2e.mjs`、`tests/cli/setup-data.e2e.mjs`、`tests/lib/host/host-credentials.spec.mjs` 及完整 `pnpm verify`
- [ ] 3.2 Falsifier: 在临时 `DSH_HOME` 写入 `0644` 权限的 `.credentials.yaml` 运行 `bsim doctor`，确认报红 `FAIL credentials` 且退出码为 `1`；改为 `chmod 600` 后转为 `PASS credentials`

## Delivery Record

- 外部行为: Not collected (work in progress)
- 影响面: `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `docs/distribution/pack-conformance.md`, `docs/distribution/contract.md`, `docs/architecture/data-and-storage.md`, `docs/distribution/standalone.md`, `docs/engineering/dev-environment.md`, `README.md`, `packages/bizsim-pack/README.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: Not collected (work in progress)
- 证据坐标: Not collected (work in progress)
- 先红检查: Not collected (work in progress)
- 未执行的检查: `probes/e2e/session.mjs`（需真模型密钥）

## Deviation Register

- none
