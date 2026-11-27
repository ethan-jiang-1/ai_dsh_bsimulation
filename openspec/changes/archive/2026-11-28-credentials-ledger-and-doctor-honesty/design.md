# Design: credentials-ledger-and-doctor-honesty

## Context

`0.4.0` 收敛了插件分发职责（不再代写 `cordis.patch.yml` 的 `workspace-controller` 与预设模式），但 `bsim doctor` 仍残留 `mode` 与 `confinement` 两项历史检查，在未配置任何沙箱限制的 profile 上打印 `PASS confinement: a dedicated profile confines the workspace`，违反 `evidence-and-claims` 诚实性原则。与此同时，`src/host/credentials.mjs` 新增了启动期凭据单向继承，使 `$DSH_HOME/.credentials.yaml` 成为部署期关键持久化资产，但该文件尚未进入 `doctor` 权限检查、`doctor --data` 清单、数据卡与 DSH 私有适配器台账。

## Goals / Non-Goals

**Goals:**
- 在 `readSourceValues` 中对反射取得的 `ContextClass`、`ProviderClass` 及挂载后的 `store.credentials.{describe,resolve}` 实施显式类型守卫，并在 `pack-conformance.md` / `contract.md` 登记第五项 DSH 私有格式适配器。
- 移除 `doctor` 中失实的 `mode` 与 `confinement` 检查，新增只读 `credentials` 检查（符号链接拒绝 + POSIX `0600` 属主专有权限校验，零密钥读取）。
- 在 `doctor --data` 与 `data-and-storage.md` 补齐 `credentials`（`$DSH_HOME/.credentials.yaml`）行，并在用户与开发文档中澄清首次继承与落盘后解析优先级的区别。

**Non-Goals:**
- 不改变 `LocalCredentialProvider` 的真实解析语义，也不在 `bsim clean` 或 `bsim uninstall` 中触碰或删除 `.credentials.yaml`。

## Decisions

1. **只读元数据审计 `.credentials.yaml`（`lstatSync` + 位掩码）**：
   - `bsim doctor` 通过 `lstatOf(credFile)` 检查 `<home>/.credentials.yaml`，绝不 `readFileSync` 文件内容，从根源杜绝诊断输出泄露密钥。
   - 若文件不存在：报告 `PASS credentials: absent (uses environment or inherits on first Web boot)`（未落盘凭据文件在无密钥安装验证或纯环境变量部署中均合法）。
   - 若为符号链接或非常规文件：报告 `FAIL credentials` 指明必须为常规文件。
   - 在非 Windows 平台（`process.platform !== 'win32'`）若 `(stat.mode & 0o077) !== 0`：报告 `FAIL credentials` 指明当前八进制权限及修复命令 `chmod 600 <path>`（与宿主 `LocalCredentialProvider` 拒绝群组/全局可读文件的一致性对齐）。
   - 合规常规文件：报告 `PASS credentials: <mode> (owner-only)`。
2. **隔离 Provider 反射守卫**：
   - `readSourceValues` 在调用 `new ContextClass()` 前检查 `typeof ContextClass === 'function'` 与 `typeof ProviderClass === 'function'`，并在 `await store.plugin(...)` 后检查 `typeof store.credentials?.describe === 'function' && typeof store.credentials?.resolve === 'function'`，否则抛出不含敏感数据的 `Error('host credential provider constructor is unavailable')`，交由 `inheritCredentials` 统一记录 `unreadable-source` 告警并继续启动。

## Alternatives

- **继续在 `bsim doctor` 保留 `confinement` 并改为提示用户自配**：失败原因——`0.4.0` 已将沙箱与目录策略完全归还宿主，`bsim` 既不写入也不解析 `cordis.patch.yml` 的 `permission` 行；继续输出 `confinement` 会制造插件拥有该边界的错觉，彻底移除并专注真实部署文件与 `.credentials.yaml` 权限更诚实。
- **在 `credentials.mjs` 自行用正则解析 `.credentials.yaml` 键值替代反射挂载 `LocalCredentialProvider`**：失败原因——违反“复用宿主真实解析器、不造第二事实源”原则，多行块标量与转义引号极易解析失真；保留真实 Provider 挂载并补齐构造器类型守卫与适配器台账是最稳妥方案。

## Risks / Trade-offs

- [修改 `packages/bizsim-pack/` 触发构建摘要与变异基线漂移] → 遵循仓库两步规程：先提交包源码改动，再在干净工作区运行 `pnpm export-dist` 与 `pnpm test:mutants --record-baseline` 并纳入 `Delivery Record.影响面`。

## Migration Plan

无需数据迁移；历史 `setup.json` 中的旧可选字段仍由 `setup-record.mjs` 兼容忽略，`bsim doctor` 立即切换为真实凭据权限检查。
