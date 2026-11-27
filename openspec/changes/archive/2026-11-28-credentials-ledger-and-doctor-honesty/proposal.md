# Proposal: credentials-ledger-and-doctor-honesty

## Why

十三维接手评估在架构边界台账（Dim 1）、部署诊断诚实性（Dim 10）与凭据持久化治理（Dim 13）上发现三处契约缺口（源单：[`2026-11-28-credentials-ledger-and-doctor-honesty`](../../../_backlog/issues/2026-11-28-credentials-ledger-and-doctor-honesty.md)）：
1. `packages/bizsim-pack/src/host/credentials.mjs` 通过反射 `ctx.constructor` 与 `ctx.get('credentials')?.constructor` 挂载隔离 `LocalCredentialProvider` 并扫描 `.credentials.yaml` 的 `refs:` 候选键，但缺少对构造器与 `store.credentials.{describe,resolve}` 方法签名的显式运行前守卫，且未列入 `docs/distribution/pack-conformance.md` 与 `docs/distribution/contract.md` 的 DSH 私有适配器台账。
2. `0.4.0` 已移除 `--profile-mode` 与 `--confine-workspace`，但 `bsim doctor` 仍输出 `PASS mode` 与 `PASS confinement: a dedicated profile confines the workspace` 虚假断言，同时未对 `<home>/.credentials.yaml` 执行符号链接与属主专有权限（`0600`）检查。
3. `<home>/.credentials.yaml` 未纳入 `bsim doctor --data` 与 `docs/architecture/data-and-storage.md` 部署数据卡，且 `README.md` / `packages/bizsim-pack/README.md` / `docs/engineering/dev-environment.md` 未写清“首次启动环境变量阻止空库继承”与“落盘后 `credentials-local` 文件源优先于 `process.env`”的真实优先级。

## 可观察断言

- 入口: `bsim doctor [--data] [--json]` 与宿主启动凭据继承 `inheritCredentials`
- 看到: `doctor` 不再输出虚假的 `mode` / `confinement`，改为校验 `<home>/.credentials.yaml` 的符号链接与 `0600` 权限并在 `--data` 清点该文件；异常 `Context`/`Provider` 构造器平稳降级为 `unreadable-source`；第五项私有适配器入账。
- 反例: 在 POSIX 环境将 `<home>/.credentials.yaml` 设为 `0644` 运行 `bsim doctor`，必须报 `FAIL credentials` 并以非零退出码失败，而不是静默通过。

## What Changes

- 在 `packages/bizsim-pack/src/host/credentials.mjs` 的 `readSourceValues` 中显式校验 `ContextClass`、`ProviderClass` 构造器及挂载后的 `store.credentials.{describe,resolve}` 方法，不满足时抛出结构化错误并由 `inheritCredentials` 平稳降级为 `unreadable-source`；在 `docs/distribution/pack-conformance.md` §4 与 `docs/distribution/contract.md` 登记第五项 DSH 私有适配器。
- 在 `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 中移除已退役的 `mode` 与 `confinement` 检查，新增 `credentials` 检查（缺失 -> `PASS credentials`；符号链接或 POSIX `(mode & 0o077) !== 0` -> `FAIL credentials` 提示 `chmod 600`；合规常规文件 -> `PASS credentials` 仅报八进制权限、绝不读取密钥），并在 `doctor --data` 增加 `credentials` 行。
- 更新 `docs/architecture/data-and-storage.md`、`docs/distribution/standalone.md`、`docs/engineering/dev-environment.md`、`README.md` 与 `packages/bizsim-pack/README.md`，补齐 `.credentials.yaml` 数据卡行与凭据继承/解析优先级说明。
- 明确不做：不恢复已移除的 `--profile-mode`/`--confine-workspace` 写入，不让 `bsim clean` 或 `bsim uninstall` 删除用户凭据文件，也不修改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: 移除过时的 `Doctor reports the recorded mode and confinement`；更新 `Doctor reports environment readiness`、`Doctor exposes the deployment data inventory` 与 `Credential inheritance respects its boundaries`。

## Impact

- Owner files: `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `docs/distribution/pack-conformance.md`, `docs/distribution/contract.md`, `docs/architecture/data-and-storage.md`, `docs/distribution/standalone.md`, `docs/engineering/dev-environment.md`, `README.md`, `packages/bizsim-pack/README.md`
- Compatibility: `setup-record.mjs` 继续容忍历史 `setup.json` 中的可选旧字段以保持向后可读；`bsim doctor` 输出移除虚假的 `mode`/`confinement` 并新增 `credentials` 检查，包变更同步刷新分发摘要与变异基线。
- Acceptance: `pnpm verify`、`pnpm test:spec`、`pnpm test:e2e`（相关 CLI 套件）与 `pnpm test:checks` 全绿。

## Decomposition

- source_issue: 2026-11-28-credentials-ledger-and-doctor-honesty
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 宿主凭据继承容错、`.credentials.yaml` 权限与数据卡诊断、以及私有适配器与优先级契约均属于同一部署与凭据边界（`deployment` capability），合并为单次契约变更最清晰。
- not_split_because: `doctor` 权限检查、`doctor --data` 清单与数据卡文档互为运行时实现与规格载体，拆分会产生中间态文档与 CLI 不一致。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `docs/architecture/data-and-storage.md`
- seam: protocol
- bounded question: 如何让宿主凭据继承接缝具备显式契约守卫与台账记录，并让 `bsim doctor` 与数据卡诚实反映真实权限边界与凭据归属？
- adjacent contracts: `docs/distribution/pack-conformance.md`, `docs/distribution/contract.md`, `docs/distribution/standalone.md`
- evidence seam: `tests/lib/host/host-credentials.spec.mjs`, `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/contracts/doc-contract.spec.mjs`
- not in scope: 客户端打包器迁移、生命周期清理与导出收窄（第四波）
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `docs/architecture/data-and-storage.md`
- discovery entry: `bsim doctor --help`, `docs/architecture/data-and-storage.md`, `docs/reference/spec-trace.md`
- earliest capture layer: `tests/lib/host/host-credentials.spec.mjs`, `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`
