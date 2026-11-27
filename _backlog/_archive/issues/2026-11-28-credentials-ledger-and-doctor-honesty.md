---
status: 已结
opened: 2026-11-28
type: Task
review: agent
reviewed: 2026-11-28
reviewer: subagent:f6e596a6-b287-482f-9e10-8d5d5bb9daa1
review_note: Reviewed Wave 3 credential provider constructor guards, 5th DSH adapter ledger, honest doctor .credentials.yaml mode audit, and storage/precedence docs
---

# Issue: credentials-ledger-and-doctor-honesty

## 问题与期望结果

十三维接手评估在架构耦合台账（Dim 1）、部署诊断诚实性（Dim 10）与凭据持久化治理（Dim 13）上识别出三处缺口：
1. `packages/bizsim-pack/src/host/credentials.mjs` 通过反射 `ctx.constructor` 与 `ctx.get('credentials')?.constructor` 挂载隔离 `LocalCredentialProvider` 并手写 `refs:` 候选键扫描，但缺少对构造器与 `store.credentials.{describe,resolve}` 的运行前类型守卫，且未登记入 `docs/distribution/pack-conformance.md` §4 与 `docs/distribution/contract.md` 的 DSH 私有格式适配器台账。
2. `0.4.0` 已移除 `bsim setup` 的 `--profile-mode` 与 `--confine-workspace`，但 `bsim doctor` 仍输出 `PASS mode` 与 `PASS confinement: a dedicated profile confines the workspace` 虚假安全断言，且未检查 `<home>/.credentials.yaml` 是否满足属主专有（`0600`）权限。
3. `<home>/.credentials.yaml` 由插件启动继承经 `ctx.credentials.set` 落盘，却未列入 `bsim doctor --data` 与 `docs/architecture/data-and-storage.md` 数据卡，且 `README.md` / `packages/bizsim-pack/README.md` / `docs/engineering/dev-environment.md` 未区分“首次启动时环境变量阻止空库拷贝”与“一旦写入 `.credentials.yaml` 后 `credentials-local` 的 `file` 源优先于 `process.env`”。

期望：补齐 `credentials.mjs` 类型守卫与第五项适配器台账；移除虚假 `mode`/`confinement` 检查并代之以诚实的 `credentials` 权限与符号链接检查；将 `.credentials.yaml` 纳入数据卡与 `doctor --data`，并写准凭据优先级契约。

## 当前情况

- `packages/bizsim-pack/src/host/credentials.mjs:128-148` 直接 `new ContextClass()` 与 `store.plugin(ProviderClass, ...)`，当上游替换自定义包装器或未暴露同名构造器时会在 `store.credentials.describe` 抛 `TypeError`，虽被外层捕获但缺少明确契约诊断。
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs:144-151` 仍在打印 `mode` 与 `confinement`，`doctor --data`（第 329–341 行）与 `docs/architecture/data-and-storage.md` 均缺失 `credentials` 行。
- `openspec/specs/deployment/spec.md` 仍保留过时的 `Requirement: Doctor reports the recorded mode and confinement`。

## 未决问题

无。

## 下一步

通过 1 个契约变更 `credentials-ledger-and-doctor-honesty` 同步更新 `deployment` 规格、宿主凭据模块、`bsim doctor` 与文档台账。

## 方案与取舍

- **方案**：
  1. 在 `readSourceValues` 中显式校验 `typeof ContextClass === 'function'`、`typeof ProviderClass === 'function'` 以及 `typeof store.credentials?.describe === 'function' && typeof store.credentials?.resolve === 'function'`；不满足时抛出清晰原因并由 `inheritCredentials` 降级为 `unreadable-source`（日志不含任何密钥值）。在 `pack-conformance.md` §4 与 `contract.md` §Deliberate deviations 登记第五项适配器。
  2. 从 `deployment` 主规格移除 `Doctor reports the recorded mode and confinement`，在 `Doctor reports environment readiness` 与 `doctor.mjs` 中删除 `mode`/`confinement`，新增 `credentials` 检查（缺失 -> `PASS credentials`；符号链接或 POSIX `(mode & 0o077) !== 0` -> `FAIL credentials` 提示 `chmod 600`；属主专有常规文件 -> `PASS credentials` 报告八进制权限，绝不读取或输出密钥内容）。
  3. 在 `doctor --data` 与 `data-and-storage.md` 增加 `credentials`（`$DSH_HOME/.credentials.yaml`）行；同步更新 `standalone.md`、`dev-environment.md`、`README.md` 与 `packages/bizsim-pack/README.md` 的凭据优先级与诊断说明。
- **取舍**：保留 `setup-record.mjs` 对历史 `setup.json` 中可选 `profileMode`/`workspaceConfined` 字段的兼容读取，不在磁盘破坏旧记录，但 `doctor` 不再宣称任何模式或工作区禁闭保证。

## 验收标准

- AC1: `src/host/credentials.mjs` 校验隔离 `Context`/`Provider` 构造器与 `describe`/`resolve` 接口并安全降级为 `unreadable-source`，且登记入 DSH 格式适配器台账 -> `tests/lib/host/host-credentials.spec.mjs` :: `unusable Context or Provider constructors degrade cleanly to unreadable-source without leaking secrets`
- AC2: `bsim doctor` 移除 `mode`/`confinement` 虚假断言，改为校验 `<home>/.credentials.yaml` 的符号链接与 `0600` 属主专有权限 -> `tests/cli/doctor-checks.e2e.mjs` :: `doctor checks .credentials.yaml owner-only permissions and no longer claims mode or confinement`
- AC3: `bsim doctor --data` 与数据卡登记 `<home>/.credentials.yaml` 的归属、权限与保留规则，文档准确说明启动继承与落盘后优先级 -> `tests/cli/setup-data.e2e.mjs` :: `doctor --data prints the deployment inventory and its deletion note`

## Change map

- change_count: 1
- changes: credentials-ledger-and-doctor-honesty
- why_this_many: 凭据继承守卫、`.credentials.yaml` 权限诊断、数据卡清点与适配器台账围绕同一宿主凭据接缝与 `deployment` 规格，单次契约变更即可闭环。
- not_split_because: `doctor` 权限检查、`doctor --data` 清单与数据卡文档互为运行时实现与规格载体，拆分会产生中间态文档与 CLI 不一致。
- landing_order: 1/1 (`credentials-ledger-and-doctor-honesty`)

## 落地关联

- change: `credentials-ledger-and-doctor-honesty` (archived 2026-11-28)
- AC1: `tests/lib/host/host-credentials.spec.mjs` :: `unusable Context or Provider constructors degrade cleanly to unreadable-source without leaking secrets`
- AC2: `tests/cli/doctor-checks.e2e.mjs` :: `doctor checks .credentials.yaml owner-only permissions and no longer claims mode or confinement`
- AC3: `tests/cli/setup-data.e2e.mjs` :: `doctor --data prints the deployment inventory and its deletion note`
