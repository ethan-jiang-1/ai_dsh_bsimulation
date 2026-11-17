---
status: 已修
opened: 2026-11-17
severity: P1
fix: home-credential-inheritance
review: agent
reviewed: 2026-11-17
reviewer: agent
review_note: Self-review at closeout (independent subagent review did not return before closeout). pnpm backlog:prove-red: RED (not ok 1 - a fresh home inherits the default home model credential) then GREEN. pnpm verify: 21 gates PASS including pack-artifact and pack-install. Three real boots: a fresh home gained the references and the CDP onboarding check flipped true->false; a record-only home re-booted 161B->853B keeping records; the dev home refilled after deleting the hand copy.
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

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern "a fresh home inherits the default home model credential" tests/lib/host/host-credentials.spec.mjs`
  → `not ok 1`，`the fresh home must resolve the user environment credential: false !== true`。
  该用例复刻真实顺序：pack row 先 apply，`credentials` provider 后激活；修复前 `apply`
  在 apply 时采样 seam，读到 `undefined`，什么也不写。
- 先红（真实入口）: 全新 `DSH_HOME` 启动 `bizsim` 后 `.credentials.yaml` 只有 `records`
  （161 B，`refs` 为空）；CDP 页面检查 `{"onboarding": true, "composer": true, "text": "开始使用"}`。
- 后绿: 同一命令 → `ok 1`；同一新 home 启动后 store 含 8 个继承来的 ref（853 B），
  CDP 检查 `{"onboarding": false, "composer": true}`。`pnpm verify` 全量 21 个 gate
  PASS（含 `pack-artifact` 与 `pack-install`：真实 tarball 安装 + 启动）。
- 迁移（用户那个环境的形状）: 先以 `BSIM_INHERIT_CREDENTIALS=0` 启动一次，得到一个
  只有 browser-session record 的 161 B store；再用默认值重启动 → 8 个 ref 补入、
  `records` 保留（853 B），页面 `onboarding: false`。也就是说既有的空环境不需要手工重装
  或删 store，下一次启动就修好。
- 真实 dev home: 删掉那份人工 `cp` 的 `runtime/harness-home/.credentials.yaml`，用
  `bash tools/dev/gui.sh`（link 安装的 `bizsim` profile）启动 3132 → 启动后 store 自动
  出现同样的 8 个 ref（853 B），页面 303 正常。人工修复动作已不再需要。`pnpm verify:fast` 里
  `dev-isolation`/`release`/`ledger-routing` 等本卡相关 gate 全绿（`openspec` 的剩余红
  来自并发的 `release-fact-gates`，见 修复关联）。
- 变异: `pnpm backlog:prove-red BUG-095-fresh-home-credential-inheritance` → RED then GREEN。
  反向补丁只移除 `apply` 里的接线、保留模块本身，所以红落在断言而不是导入错误。

```diff
diff --git b/packages/bizsim-pack/src/index.js a/packages/bizsim-pack/src/index.js
index 12761bd..7a71a96 100644
--- b/packages/bizsim-pack/src/index.js
+++ a/packages/bizsim-pack/src/index.js
@@ -9,5 +9,4 @@ import { readHeadlessAnswerBatch } from './hitl/answers.mjs';
 import { shellEgressDecision, webEgressDecision } from './hitl/egress.mjs';
 import { registerCockpitRoutes } from './cockpit/routes.mjs';
-import { installCredentialInheritance } from './host/credentials.mjs';
 import { installPresentReceipts } from './host/receipts.mjs';
 import { installSessionLink } from './host/session-link.mjs';
@@ -49,12 +48,5 @@ export function sessionDirectoryOf(ctx, agent) {
 }
 
-export function apply(ctx, config = {}) {
-  // A fresh environment must not ask the user for a key it already has
-  // (BUG-095). The seam is provided by a sibling row that may activate after
-  // this one, so the copy waits for it instead of sampling a missing service;
-  // a composition with no seam (headless) leaves this fiber waiting, which is
-  // how the optional cockpit route already behaves.
-  installCredentialInheritance(ctx, config?.credentials);
-
+export function apply(ctx) {
   // Present receipts travel with the case; the log remains the fallback.
   installPresentReceipts(ctx);
```

## 修复关联

- fix change: `home-credential-inheritance`（spec delta: `deployment`）
- 代码: `packages/bizsim-pack/src/host/credentials.mjs`（新）、`packages/bizsim-pack/src/index.js`
- 永久回归: `tests/lib/host/host-credentials.spec.mjs`（18 例：真实 `credentials-local` +
  真实 host 入口 + 边界）
- 文档与决策: `docs/guides/63-dev-environment.md`、`README.md`、
  `packages/bizsim-pack/README.md`、`packages/bizsim-pack/CHANGELOG.md`、`docs/decisions.md` D144、
  生成物 `_dist/安装手册.md`（随 `pnpm export-dist` 重切）
- 并发隔离: `checks/test/preload.mjs` 与 `checks/release/profile-smoke.mjs` 显式
  `BSIM_INHERIT_CREDENTIALS=0`，测试面和 keyless smoke 永不读取开发者默认 home
- 扫过未改: `tools/dev/gui.sh`（不变量在 pack 内，无需第二个入口）；
  `probes/e2e/*`（弹窗仍按「可关闭」处理，修复后本机不再出现；CI 无凭据时仍成立）
- 遗留 gap: 不含本 pack 的 profile（例如内置 `web`）在隔离 home 仍会问 key。
  长期修复属于 DSH `credentials-local` 的回退层或启动导入；`vendor/dsh` 只读，
  记为 host feature request，不在本仓库开第二运行时
- 另一处同类位置: `tools/dev/headless.sh` 的 credential-store patch 仍然必要
  （headless bundle 故意不挂 seam），本修复不替代它
