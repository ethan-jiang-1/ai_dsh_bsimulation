---
status: 修就绪
opened: 2026-11-17
severity: P1
fix: home-credential-inheritance
---

# BUG-095: A fresh DSH environment boots without the user's model credential, so the Web client asks for an API key

## 症状

在一台已经配好模型凭据的机器上，新建一个 DSH 环境（全新的 `DSH_HOME`）并启动
`bizsim` profile，Web 客户端在首屏渲染 DSH 的凭据引导 **「开始使用 / Add API
Key / 添加 API Key」**，要求输入模型 API key。用户环境（`~/.dsh`）里已经有可用的
`DEEPSEEK_API_KEY`。

- 期望：新环境自动继承用户环境已有的模型凭据；已有 key 时不询问。
- 实际：新环境的 `.credentials.yaml` 只有 `records`（一行
  `client-connection/browser-session` grant，161 B），`refs` 为空。DSH 的
  `credentials-local` 只按 home 解析，因此客户端判定「没有任何可达 provider」，
  渲染官方 DeepSeek 凭据步骤。

被违反的既有约定（不是新需求）：

- `docs/guides/63-dev-environment.md` §Contract 2：隔离 home 允许对凭据做一次性
  bootstrap 读取——“bootstrap reads of a credential are a one-way copy into the
  dev home, never a write back”。这条**允许**从来没有对应机制。
- `README.md#install-in-five-minutes`：“A model credential is for a simulation,
  not install (configure it in DSH Settings or the environment)”。凭据来自用户
  环境；新环境也是用户环境的一部分，不应让用户再手工给一次 raw provider key。
- 旧口径的反证：`_dist/安装手册.md` §5.3 把「登录/API Key 提示」写成正常首启，
  这是随本修复要一并纠正的过时说明。

典型用户是业务决策者，不知道、也不该被要求知道 provider key；「新环境弹 key」
对他们就是产品坏了。

## 根因

机制：trigger → mechanism → symptom。

1. **触发**：一个新的 `DSH_HOME`（隔离 dev home、验收/评估 home、probe home、
   `/private/tmp/bizsim-eval-home` 这类临时环境）被创建并启动 `bizsim` profile。
2. **机制**：profile 组合挂载的 `@deepseek-ai/dsh-credentials-local` 只解析四层，
   全部在当前 home 内——`<home>/.credentials.yaml`、启动进程环境、
   `<cwd>/.env`、`<home>/.env`。宿主的受管凭据文档**从不**物化进 `process.env`
   （credentials-local 的明确设计），所以子环境既看不到父环境的 store，也看不到
   父环境进程里的 key。
3. **症状**：客户端以 `credentials.describe` + provider 目录判断「是否已有可达
   provider」；四层皆空 → 渲染凭据引导。

为什么以前「修过」又复发：那次修复是一个**人工动作**，不是代码。
`runtime/harness-home/.credentials.yaml` 与 `~/.dsh/.credentials.yaml` 的
mtime（Nov 11 10:27）和大小（853 B）逐字节相同，是 `cp` 的产物；`63` 只把
「允许一次性拷贝」写成了策略，没有任何入口执行它。任何新 home 都不会有这个
人工拷贝，于是同样的问题在下一个新环境重现。

Owner：pack 的 host 半部（`packages/bizsim-pack/src/index.js` 的 boot 组合）
没有凭据继承这一步；DSH 本身没有跨 home 的回退层（那是 host 侧特性，vendor
只读，见「修复关联」的 gap）。

Boundary（这些必须保持绿，也定义了根因的可证伪性）：

- **同一 home** 的多 profile 之间本来就共享凭据（`68-distribution` §Boundaries），
  当前 home 等于用户 home 时必须无动作；
- 已经配置（来自 store 或启动环境）的 ref 不得被源覆盖；
- `records`（登录 grant / OAuth）不跨环境复制：grant 与签发它的环境绑定；
- 源文件缺失、权限宽于 owner、写入被拒，都不得阻断启动。

换言之，修复的预测是：新 home 启动后 `describe('DEEPSEEK_API_KEY').configured`
从 `false` 变为 `true`，页面不再渲染凭据步骤；而同 home、已配置、records 三类
输入的行为不变。

## 复现

真实入口（2026-11-17 本机跑过；`runtime/tmp` 下的脚本只是便利，命令本身可重跑）：

```sh
ROOT=$PWD; H=runtime/tmp/boot-fresh; rm -rf "$H"; export DSH_HOME="$H"
CLI=vendor/dsh/apps/cli/lib/bin.js
node "$CLI" --profile bizsim --from-default-profile web --dump-config
node "$CLI" plugin --profile bizsim add "link:$ROOT/packages/bizsim-pack"
node "$CLI" --profile bizsim --port 3136 --no-open
#   打开打印的 token URL，点 Continue
```

观测（先红）：

- `$H/.credentials.yaml` → `top-level: version,records`，`refs: (none)`，161 B。
- 客户端（CDP，同一 URL）：`{"onboarding": true, "composer": true, "text": "开始使用"}`。
- 同一形状也出现在 `/private/tmp/bizsim-eval-home`（09:52 启动的新环境，161 B，
  只有 browser-session grant，没有任何 ref）——这是用户看到的那次「一起来就要
  key」。

确定性的永久回归：`tests/lib/host/host-credentials.spec.mjs`。它不 mock 凭据
sink，而是挂真实的 `@deepseek-ai/dsh-credentials-local`，走真实 host 入口
`apply(ctx)`，断言用户可见的事实：新 home 启动后该 ref 能解析出源值。

## 本该红的检查

`none: this is a new face.` 现有检查面没有「新环境启动后模型凭据可解析」这一条：

- `checks/release/profile-smoke.mjs` 声明不读全局 home，只证明 row 组合与激活；
- `probes/e2e/*` 把凭据弹窗当成「预期可关闭的装饰」（`page-replay.mjs`、
  `probes/e2e/README.md` 都这么写），没有任何一处断言它**不该**出现；
- `tests/` 里没有 host 引导层 × 凭据 seam 的用例，`tests/lib/host/*` 只用 fake ctx。

## 修复编组

- 编组: solo
- 共同契约: n/a（solo）
- 同组: n/a
- 不并组: BUG-093（home 边界写入，另一条契约：拒绝写 `~/.dsh`）

## 修好判据

- 永久回归: `tests/lib/host/host-credentials.spec.mjs` :: `a fresh home inherits the default home model credential`
- 新 home 启动后，用户环境已有的模型 ref 在新 home 可解析，页面不再渲染
  凭据引导（真实入口复核）。
- Boundary：同 home 无动作；已配置 ref 不覆盖；`records` 不复制；源缺失 /
  权限过宽 / 写入被拒不阻断启动。
- 显性化：继承发生时在 host 日志留下一行（只含 ref 名与源 home 的符号名，
  永不包含值），可关闭，可换源。

## 红绿证据

- 先红: `node --test --test-name-pattern="a fresh home inherits" tests/lib/host/host-credentials.spec.mjs`
  → `not ok 1`, `the fresh home must resolve the user environment credential: false !== true`。
- 后绿: 同一命令 → pass；真实入口 boot 后 `refs` 含 `DEEPSEEK_API_KEY`，
  CDP 检查 `onboarding: false`。
- 变异: `pnpm backlog:prove-red BUG-095-fresh-home-credential-inheritance`（反向补丁见下）

```diff
<pending: reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<pending>
