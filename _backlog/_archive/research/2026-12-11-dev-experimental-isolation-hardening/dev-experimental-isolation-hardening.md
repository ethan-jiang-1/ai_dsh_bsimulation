---
topic: dev-experimental-isolation-hardening
intent: 逐项对照 ai_dsh_assitant 的开发态实验插件隔离加固方案与 BizSim 现行代码/门禁/脚本/文档，给出「必须借鉴 / 建议纠偏 / 明确不照搬」的事实依据与建议拆卡边界
---

# 对照评估：开发态实验插件隔离加固与发布零依赖闭环

> 对照蓝本：同源兄弟仓 `ai_dsh_assitant` 的已结收口卡 `ai_dsh_assitant/_backlog/_archive/settled_issues/261211-dev-only-experimental-isolation-hardening.md` 及其研究底座 `ai_dsh_assitant/_backlog/_archive/research/261211-dev-only-experimental-plugins/261211-dev-only-experimental-plugins.md`。
> 本仓核对基线：`dsh-bizsim-pack@0.6.2`、`vendor/dsh` 钉位 `dsh-v0.2.2-rc.5`（`vendor/MANIFEST.json`）。

---

## 0. 一句话结论

**值得借鉴，且有 2 处实锤缺口 / Bug 值得立卡收口，1 处文档漂移应顺手纠偏；但架构形态不可照搬，需按 BizSim 现行单包门禁与 `gui.sh` 机制原生落位。**

| 维度 | 结论 | 本仓实测现状 | 建议去向 |
|---|---|---|---|
| **1. 动态扫描上游实验包并封堵发行包泄漏口** | **高价值 · 必借鉴** | `vendor/dsh/packages/experimental/` 共 **63 个**实验包，其中 **21 个包名不含 `experimental`**；本仓 `checks/gates/pack.ts` 仅拦截 `dsh-experimental-.*agent-team`，`checks/gates/host-boundary.ts` 仅拦截 `vendor/dsh` 相对路径，**6 条发行口中 5 条无通用实验包封堵** | 收口为 1 张工程加固 issue（增强 `pack` + `host-boundary` 门禁，复用 `vendor/dsh` 动态目录作为唯一事实源） |
| **2. `tools/dev/gui.sh` 开发实例状态串用 Bug** | **高价值 · 必修复** | **实锤同款 Bug 且暴露面更大**：`tools/dev/gui.sh` 仅单向检查「无 `--inspector` → 要 `--inspector`」，**反向「有 `--inspector`（带 `captureFetch: true` 明文抓包）→ 普通 `pnpm dev:gui`」直接静默复用**；且 `--overlays` 根本未写入 `runtime/gui.state`（双向静默串用），`read_state()` 也漏重置 `GUI_INSPECTOR` | 立 1 张 `bug` 卡（或纳入同一加固卡片中的独立缺陷修复），走 `backlog:prove-red` 先红后绿 |
| **3. 排障文档与 P6 口径漂移** | **中价值 · 顺手纠偏** | `docs/engineering/dev-environment.md`（L326）仍指导在 Web 输入 `/export`，但 `packages/bizsim-pack/cordis.patch.yml`（L100-101）已默认禁用 `session-log-download`（即 `/export` 的宿主插件）；`tools/dev/README.md` 的 P6 表漏提 `--inspector` 及其明文抓包边界 | 随上述加固同轮对齐文档，不另开重卡 |
| **4. `debug.overlay.yml` 拆包、`headless.patch.yml`、JSON 账本重写、`notes/` 层** | **明确不照搬** | BizSim 直接引用上游 `inspector-profile/cordis.patch.yml`、无 `headless.patch.yml`、`runtime/gui.state` 已接入 `tools/dev/lib/dev-instance.ts` 与 `probe:dev-incident`、且 `CHARTER.md` §7 禁止 `notes/` 第二决策台账 | 保持本仓原生形态，避免过度改造 |

---

## 1. 现状盘点：BizSim 与 `ai_dsh_assitant` 的同源性与差异

两仓同属基于只读 `vendor/dsh` 子模块的 DSH 发行插件仓，且本仓**已经具备**开发态按需挂载 DSH 开发者工具的能力：
- `tools/dev/gui.sh` 已支持 `--inspector`（L72/L90/L696-698），通过 `--patch vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` 在 dev GUI 按需挂载 `experimental-inspector` + `session-inspector` + `client-ui-stats`；
- `probes/e2e/inspector-dump.ts`（`pnpm probe:inspector`）已消费其只读诊断面；
- `packages/bizsim-pack/src/host/trace-log.ts`（L233-243）仅通过 `hostService(ctx, 'inspector')` 做运行时可选鸭子类型镜像，**零静态/动态模块导入、零 `peerDependencies` 依赖**。

但两仓的打包与运行形态有四个关键差异，决定了「借思路与门禁口径，不抄实现」：
1. **发行 patch 列表**：`ai_dsh_assitant` 是 `cordis.patch.yml` + `headless.patch.yml`；BizSim 是 `packages/bizsim-pack/package.json#dsh.bundle.patch` 声明的 **6 份 patch**（`cordis.patch.yml` + 5 份 `presets/*/preset.patch.yml`）。
2. **客户端外部依赖面**：BizSim 还有 `dsh.client.inject` 与可选 `dsh.client.external`（`packages/bizsim-pack/package.json` L63-74）。
3. **开发态 overlay 入口**：`ai_dsh_assitant` 用自建 `debug.overlay.yml` 拆写 3 个实验包；BizSim 直接挂载上游 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml`，此外还有 `--overlays`（`tools/dev/overlays/dev-fullaccess.yml` + `tools/dev/overlays/dev-openrouter.yml`）与 `--permission-mode`。
4. **治理与决策载体**：BizSim 由 `openspec/` 四象限统一承载规范与否决路线（`CHARTER.md` §7），不设 `notes/` 层。

---

## 2. 必借鉴项一：动态唯一事实源封堵实验包全部发行泄漏口

### 2.1 上游事实：为何不能写前缀正则或手工黑名单

核查本仓钉住的 `vendor/dsh/packages/experimental/*/package.json`（`dsh-v0.2.2-rc.5`）：
- 实验包总数：**63 个**；
- 其中 **21 个包（占比 1/3）名称不含 `experimental`**，例如：
  - `@deepseek-ai/dsh-cua`、`@deepseek-ai/dsh-cua-bundle`
  - `@deepseek-ai/dsh-action-cards`、`@deepseek-ai/dsh-client-ui-action-cards`
  - `@deepseek-ai/dsh-client-ui-creation-recommendations`、`@deepseek-ai/dsh-client-ui-plugin-recommendations`
  - `@deepseek-ai/dsh-tool-ralph`、`@deepseek-ai/dsh-tool-session-query`、`@deepseek-ai/dsh-tool-terminal`、`@deepseek-ai/dsh-terminal-panel`
  - `@deepseek-ai/dsh-webhook`、`@deepseek-ai/dsh-webhook-github`、`@deepseek-ai/dsh-hook-protocol`、`@deepseek-ai/dsh-hooks-claude-code`、`@deepseek-ai/dsh-hooks-codex`

因此，任何 `/dsh-experimental-/` 前缀正则或手工维护的影子名单都会漏掉这 21 个实验包，且随上游版本升级必漂移。唯一诚实的事实源是**动态读取 `vendor/dsh/packages/experimental/*/package.json` 的 `name` 字段**，并按 `CHARTER.md` §3 加空集守卫（目录缺失或扫描结果为 0 时 fail closed，杜绝假绿）。

### 2.2 本仓 6 条发行泄漏口逐项审计

| 泄漏口 | 现行门禁代码 | 当前盲区 | 建议加固方式 |
|---|---|---|---|
| **① `dsh.bundle.patch` 全部 6 份 YAML**（`cordis.patch.yml` + 5 份 `presets/*/preset.patch.yml`） | `checks/gates/pack.ts`（L95-112）与 `tests/checks/dev/gui-permission-mode.test.ts`（L191-193） | `pack.ts` 仅用逐行正则提取 `mountedHostPkgs`，**完全不拦实验包**；单测仅对 `cordis.patch.yml` 查了 3 个写死词（`experimental-inspector\|session-inspector\|client-ui-stats`），且不覆盖 5 份 preset patch | 在 `pack.ts` 对 `dsh.bundle.patch` 遍历解析（建议校验 YAML 结构或排除注释与多行块文本，避免 `prefix: \|-` 提示词散文误报），只要行 `name`（含子路径归一化根包名）命中动态实验包集合即报红 |
| **② `packages/bizsim-pack/package.json` 全部依赖段**（`dependencies`、`optionalDependencies`、`peerDependencies`、`devDependencies`） | `checks/gates/pack.ts`（L180-187） | 只拦 `agent-team` 一种实验包；**未扫 `optionalDependencies`**；若在 patch 与 `peerDependencies` 同时加入任意非 `agent-team` 实验包（如 `dsh-cua`、`dsh-experimental-inspector`），`pack` 门禁全绿 | 将 `optionalDependencies` 纳入扫描，四段依赖全部禁止出现动态实验包集合中的任意包 |
| **③ `packages/bizsim-pack/package.json#dsh.client.inject` 与 `dsh.client.external`** | `checks/gates/pack.ts`（L211-242） | 仅检查非空字符串与不重复 `PLATFORM_MODULES`，**未拦截实验客户端包**（如 `dsh-experimental-client-ui-stats`、`dsh-client-ui-action-cards`） | 对 `clientInject`、`clientExternal` 归一化根包名后校验，禁止命中动态实验包集合 |
| **④ 根 `package.json` 依赖段** | `checks/gates/pack.ts`（L296-303） | 仅拦 `agent-team`；若误把实验包加入根 `devDependencies`（或 `dependencies`/`optionalDependencies`/`peerDependencies`）不会报错 | 同步检查根 `package.json` 是否误引入实验包（如未来测试明确需要某个实验包，须走显性登记白名单而非静默放行；当前根 `package.json` 为零实验包） |
| **⑤ `packages/bizsim-pack/src/**` 与 `packages/bizsim-pack/scripts/**` 模块导入** | `checks/gates/host-boundary.ts`（L1-28） | 仅用正则拦 `vendor/dsh` 相对路径导入；**完全未拦截导入实验包名**（静态 `import`/`export ... from`、动态 `import()`、`require()` 及子路径 `${pkg}/...`） | 复用本仓现成的 `checks/gates/ts-ast.ts`（`parseTsSourceFile`）做 TS AST 模块说明符扫描，阻断全部实验包及子路径导入 |
| **⑥ 安全防误杀核对** | `packages/bizsim-pack/src/host/trace-log.ts`（L235）与 `packages/bizsim-pack/scripts/bsim/env.ts`（L347） | `trace-log.ts` 是运行时 `hostService(ctx, 'inspector')` 鸭子类型调用（无包导入）；`env.ts` 的 `AGENT_TEAM_PROFILE_BUNDLE` 是字符串常量（用于 `R-004` 拒绝共存，非 `import`） | **AST 仅检查真实模块导入/重导出语句与 `import()`/`require()` 调用参数**，对上述两处天然零误报，优于正则扫描 |

> **Fresh-clone 约束提醒**：`checks/gates/pack.ts` 属于 `pnpm verify:fast`，必须在未跑 `pnpm vendor:build` 的 fresh clone 上通过。`vendor/dsh/packages/experimental/*/package.json` 是子模块源码文件，只要 `git submodule update --init --recursive` 完成即存在；但若 `pack.ts` 要做 YAML 解析，不能强依赖需构建后才存在的 `vendor/dsh/vendor/include/lib/index.js`（可在未构建时直接使用 `js-yaml` 自定义 `!!js` tag，或保持不依赖构建产物的安全解析）。

---

## 3. 必借鉴项二：实锤 Bug —— `tools/dev/gui.sh` 实例状态串用与明文抓包泄漏

逐行核查 `tools/dev/gui.sh`（L345-363、L613-654、L740-752）与 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` 后，确认本仓存在与 `ai_dsh_assitant` **同源且范围更广的实锤缺陷**：

### 3.1 缺陷 A：`--inspector` → 普通 `pnpm dev:gui` 静默反向串用（含明文抓包残留）

1. `tools/dev/gui.sh` L631-633 只写了**单向**切换判断：
   ```bash
   elif [ "$inspector" = "1" ] && [ "${GUI_INSPECTOR:-0}" != "1" ]; then
     say "recorded GUI lacks --inspector; starting a new server with inspector-profile"
     replaced_reason=1
   ```
2. 当开发者先跑 `bash tools/dev/gui.sh --inspector`（`runtime/gui.state` 记为 `GUI_INSPECTOR=1`），之后执行普通 `bash tools/dev/gui.sh`（`inspector=0`，期望回到干净产品默认组合）时，**不触发重启，直接 `emit reused` 复用带 `inspector-profile` 的旧进程**。
3. **安全与证据后果**：
   - 核查本仓钉住的 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml`（L5-6），它显式启用了 `captureFetch: true`；
   - 核查本仓钉住的 `vendor/dsh/packages/experimental/inspector/src/host/inspection/network.ts`（L74、L229-230），`headerEntries()` 直接以 `[...headers.entries()]` **全明文零脱敏**发布所有请求头（含 `Authorization` 等凭据）；
   - 同时违反 `tools/dev/README.md` 表格 `P6`（带 dev overlay 的实例不构成产品证据）：开发者以为切回默认态做验收，实际仍在复用带实验插件与明文抓包的 dev 实例。

### 3.2 缺陷 B：`--overlays` 完全未入账本（双向静默串用）

- `tools/dev/gui.sh` 支持 `--overlays`（同时挂载 `tools/dev/overlays/dev-fullaccess.yml` 与 `tools/dev/overlays/dev-openrouter.yml`），但 `runtime/gui.state`（L740-751）**没有记录 `GUI_OVERLAYS`**，L627-642 也没有任何比对逻辑。
- 结果：
  - 先跑 `gui.sh --overlays` → 再跑普通 `gui.sh`：**静默复用带 `dev-fullaccess` + `dev-openrouter` 的实例**；
  - 先跑普通 `gui.sh` → 再跑 `gui.sh --overlays`：**静默复用未挂载 overlays 的实例**，调用方以为 overlay 已生效。

### 3.3 缺陷 C：`read_state()` 漏重置 `GUI_INSPECTOR` 与其他启动参数不对称

- `tools/dev/gui.sh` L345-356 的 `read_state()` 清空了 `GUI_PID`、`GUI_PORT`、`GUI_URL`、`GUI_WORKSPACE`、`GUI_MODE`、`GUI_PERMISSION`、`GUI_PERMISSION_EFFECTIVE`、`GUI_STARTED`、`GUI_GROUP`，唯独漏清 `GUI_INSPECTOR=""`（若环境变量或同一进程二次读取旧 state 时存在脏值风险）；
- 若用户显式传入 `--permission-mode <m>`（与记录的 `GUI_PERMISSION` 不同）或 `--dsh-bin <path>`（与记录的 `GUI_MODE` 不同），L627-642 当前同样直接复用旧实例而未重启或告警。

### 3.4 建议修法（保持 `runtime/gui.state` 轻量形态）

无需重写为 JSON 账本，只需在 `tools/dev/gui.sh` 补齐最小状态字段与对称复用判定：
1. `read_state()` 补全清空 `GUI_INSPECTOR=""` 与 `GUI_OVERLAYS=""`；写 `runtime/gui.state` 时补充 `GUI_OVERLAYS=%s`（`0|1`），并保持对无该字段的旧 `gui.state` 向后兼容（缺省按 `0` 处理）；
2. 复用校验（L627-642）改为**双向对称**：
   - `inspector` 与 `${GUI_INSPECTOR:-0}` 不等 → 拒绝复用并重启（覆盖 `0→1` 与 `1→0`）；
   - `overlays` 与 `${GUI_OVERLAYS:-0}` 不等 → 拒绝复用并重启（覆盖 `0→1` 与 `1→0`）；
   - 若显式传入 `--permission-mode` 且与 `${GUI_PERMISSION:-}` 不等，或显式传入 `--dsh-bin` 且 `${GUI_MODE:-}` 非 `external` → 拒绝复用并重启；
3. `--json` 输出在 `GUI_OVERLAYS=1` 时一并透出 `overlays: true`（与已有 `inspector: true` 一致）；
4. 在 `tests/checks/dev/gui-permission-mode.test.ts`（或拆分到独立复现单测）补齐互补态先红后绿回归用例：
   - `--inspector` 记录后，普通启动拒绝复用；
   - `--overlays` 记录后，普通启动拒绝复用；普通记录后，`--overlays` 启动拒绝复用；
   - 两次普通启动继续命中热复用快路径（零退化）。

---

## 4. 顺手纠偏项：实锤文档漂移（与 `ai_dsh_assitant` 高度一致）

核查现有文档与代码，发现 2 处真实漂移：

1. **`docs/engineering/dev-environment.md`（L326）的 `/export` 口径矛盾**：
   - 当前文档写着：`Type /export in the Web chat to download dsh-session-<id>.zip`；
   - 但 `packages/bizsim-pack/cordis.patch.yml`（L100-101）已默认禁用 `- id: session-log-download`（`disabled: true`），而经核实 `vendor/dsh/packages/session-query/session-log-export/src/index.ts`（L42、L80-88），正是 `session-log-download` 注册了 `/export` 命令与 ZIP 下载路由；
   - 应与上一行 L325 的 `ui-trajectory` 口径对齐，明确注明：默认包已隐藏 `session-log-download`，工程排障如需 `/export` 须在 profile patch 中设 `- id: session-log-download` + `disabled: false`（或直接使用本地 `DSH_HOME="$PWD/runtime/harness-home" pnpm probe:trajectory -- --run <runDir>`）。
2. **`tools/dev/README.md`（L73）的 `P6` 表格口径不完整**：
   - `P6 overlays` 当前只列了 `tools/dev/overlays/*.yml`，未把 `gui.sh --inspector`（挂 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml`）纳入 P6「dev-only、非产品证据」的显性清单，也未在 `docs/engineering/dev-environment.md` 说明 `--inspector` 会开启 `captureFetch: true` 明文抓包、因此不得在常规 dev 会话中常驻复用。

（注：`packages/bizsim-pack/README.md` L73 提到 DSH 原生插件页的 "custom plugin market (experimental bundle)" 是终端用户在 DSH 客户端启用第三方安装渠道的操作步骤，并非发行包依赖，属正常说明，无需修改。）

---

## 5. 明确不照搬的部分（边界与取舍）

1. **不自建拆包式 `debug.overlay.yml`**：BizSim 直接引用上游 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` 反而比手工拆写 3 个子包名更耐上游重构（若未来确有「只看 Cordis 树、关闭明文 `captureFetch`」需求，再单独权衡是否新增自定义 overlay 覆盖 `captureFetch: false`）。
2. **不照搬 `headless.patch.yml` 专项检查**：BizSim 无该文件，按 `packages/bizsim-pack/package.json#dsh.bundle.patch` 动态遍历所有声明的 patch 文件即可自动覆盖 `cordis.patch.yml` 与全部 `presets/*/preset.patch.yml`。
3. **不把 `runtime/gui.state` 重写成 JSON 账本**：`tools/dev/lib/dev-instance.ts` 与 `probes/analyze/dev-incident.ts` 已稳定解析 `runtime/gui.state`，仅补字段与对称校验即可根治串用，零迁移成本。
4. **不引入 `notes/` 层或新增独立门禁文件**：遵循 `CHARTER.md` §7 与 `openspec/rejected/platform.md`，把「发行包零实验包依赖」写入 `openspec/specs/platform/host-boundary/spec.md` 与 `openspec/specs/platform/distribution/spec.md`（如需要可补 1 条 `R-NNN` 记入 `openspec/rejected/platform.md`），门禁直接加固在 `checks/gates/pack.ts` 与 `checks/gates/host-boundary.ts`。
5. **不误伤 `trace-log.ts` 的可选运行时镜像**：`packages/bizsim-pack/src/host/trace-log.ts` 的 `hostService(ctx, 'inspector')` 无静态/动态包导入，属于合法 fail-soft 宿主特征探测，继续保留。

---

## 6. 若决定落地：建议拆卡与成本估算

改动面干净、零触碰 `vendor/dsh`、零改动产品运行态行为（仅加固门禁、修 `gui.sh` 复用与对齐文档），建议拆为 **1 张 `bug` 卡 + 1 张 `issue` 卡**（或合并为 1 张治理加固 `issue` 卡 + 单独 `bug` 走 `prove-red`）：

1. **Bug 卡（高优先，建议立）**：`gui.sh` 实例复用反向串用 `--inspector`（含明文 `captureFetch: true`）及 `--overlays` 未入账本导致双向串用
   - 改动面：`tools/dev/gui.sh`、`tests/checks/dev/gui-permission-mode.test.ts`（+ `docs/engineering/dev-environment.md`、`tools/dev/README.md`）
   - 流程：`backlog:prove-red` 先红后绿（触及 `tools/dev/`，不触及 `packages/bizsim-pack/src/`，变更可 `skip_specs: true` 或独立小修）。
2. **Issue 卡（高优先，建议立）**：发行包对 `vendor/dsh/packages/experimental/` 全量实验包的动态零依赖机械封堵
   - 改动面：`checks/gates/pack.ts`、`checks/gates/host-boundary.ts`、对应负例门禁测试（`tests/checks/gates/`）、以及 `openspec/specs/platform/host-boundary/spec.md`（+ 可选 `openspec/rejected/platform.md`）
   - 审查注意：按 `_backlog/AGENTS.md`，触及 `checks/gates/` 属于 guarded seam，结案须由人类或独立子代理复核（`review: user` 或 `reviewer: subagent:<id>`）。
