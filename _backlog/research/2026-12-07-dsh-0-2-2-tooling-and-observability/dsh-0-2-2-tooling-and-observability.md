---
topic: 2026-12-07-dsh-0-2-2-tooling-and-observability
intent: 全面盘点 ai_dsh_bsimulation 现有测试/探针/检测/端到端/日志手段与盲区，对照 vendor/dsh dsh-v0.2.2-rc.5 的最新工具链与观测原语，给出分级借鉴建议与克制边界（纯研究，不实施改动）。
---

# DSH v0.2.2-rc.5 测试、探针、检测、端到端与日志侦测能力借鉴研究

> 调研基线：`vendor/dsh` 已钉于 `dsh-v0.2.2-rc.5`（`9c2670d3bc`，较此前 `dsh-v0.2.1-rc.5` 跨度含 34 个新增包及 945 个测试/观测/CLI/Web 变更文件）；本仓版本 `dsh-bizsim-pack 0.6.0`（`Node >=24.9.0`）。
> 边界说明：本研究严格停留于 `_backlog/research/`，**不修改任何源码、门禁、测试、文档或 `vendor/dsh`**，仅沉淀面向本仓性质的架构研判与后续立卡依据。

---

## 一、先锚定本仓性质与不可逾越的红线

在评估“DSH 有什么值得借”之前，先明确 `ai_dsh_bsimulation` 的独特形态——不是 DSH 的 200+ 包 monorepo，而是一个**单包分发、零运行时第三方依赖的业务领域插件**：

1. **四层双面产品架构**：
   - **领域 CLI 与确定性门禁（`scripts/bsim/` + `src/lib/`）**：`state.json` 单写者、产物语法门禁 `Gnn`、计算器/情景/专家会/PEV/FINAL/publish 契约。
   - **DSH Host 插件面（`src/index.js` + `src/host/` + `src/hitl/` + `src/cockpit/routes.mjs`）**：`tools/pre-execute` 外发与受保护产物写拦截、`tools/result` 运行态异常观察、`deliverables/presented` 便携回执、`ctx.logger.exporter()` 落盘 `bizsim-host.jsonl`、`/bizsim/*` HTTP 路由、会话/工作区绑定与凭据继承。
   - **DSH Web Client 插件面（`src/client/` → `client/client.js` classic-script）**：左侧栏 `Cases`、右侧栏 `Brief / Decision Studio / Process / Settings`、Composer `QuickstartDock / ImportFolderEntry`、对话内 `CaseProgressDock / DeliverableTurnCard / SessionHeaderChip` 与 `ExpertToolCard`。
   - **多角色编排面（`presets/` + `scaffold/`）**：Lead + 固定深度 1 子 Agent（`analyst` / `critic` / `panelist` / `validator`），外加 L3.5 多轮隔离阶段切片评测（`probes/eval/`）。
2. **决定“能借什么 / 怎么借”的既有红线**：
   - `R-001`：`vendor/dsh/` 绝对只读；**发布包 `packages/bizsim-pack/` 严禁导入 `vendor/dsh` 内部路径**，但**仓库维护侧（`tests/`、`checks/`、`probes/`、`tools/`）可以合法消费 `vendor/dsh` 的 `test-support/*` 与源码契约**。
   - `R-003`：`packages/bizsim-pack/package.json` 保持**零第三方运行时 npm 依赖**（离线单 tarball 安装），仅允许 Node 内置模块与 DSH 宿主 `peerDependencies`。
   - `R-006`：**禁止向 DSH session log 写入自定义 `SessionEvent`**（避免破坏 v4 回放与压缩）；宿主机运行态决策走 `ctx.logger` → `bizsim-host.jsonl`。
   - `R-051` / `R-052` / `R-053` / `R-054` / `R-059`：`checks/`（judge）、`probes/`（show）、`tools/`（operate）三面动词不混；四车道后缀不重叠（`.spec.mjs` / `.e2e.mjs` / `.entry.mjs` / `tests/checks/**/*.test.mjs`）；基线棘轮只严不松；`n=1` 探针与回放永不替代 L3.5/L4 验收；开发与插件保持 polite guest（不写 `~/.dsh`、不占 `3080`、不篡改用户 profile/settings）。

---

## 二、本仓现有手段盘点：已借到位的 vs 真实盲区

### 2.1 本仓现状全景（已经相当扎实）

| 维度 | 本仓现有资产 | 已借用的 `vendor/dsh` 原语 | 成熟度判断 |
|---|---|---|---|
| **单元与合约（`spec` 车道）** | `tests/lib/`、`tests/hitl/`、`tests/contracts/`（~15s） | `cordis`、`cordis-plugin-include`、`ui-renderer`/`ui-slots`、`ui-primitives` + `checks/types/dsh-client-bridge.d.ts` TypeScript 契约桥 | **强**；但 `src/client` 路由与硬编码文案仍有漏网面 |
| **整端 Web 客户端组装** | `tests/contracts/dsh-whole-client.vitest.ts`（2774 行，`pre-push` 强跑） | `@deepseek-ai/dsh-client-test-runtime`（`TestClient` / `webApp` / `ClientRoster` / `remoteDefaultResponses`）+ `@deepseek-ai/dsh-remote-mock`（`RemoteMock` / `ok` / `openStream`） | **强**；但仅测了默认 `allowAllAccess`，未测权限受限/拒绝态 |
| **Host 插件与 AgentLoop** | `tests/lib/host/dsh-agent-loop-host.spec.mjs`、`tests/contracts/dsh-loader-composition.spec.mjs` | `@deepseek-ai/dsh-agent-loop-testkit` + `@deepseek-ai/dsh-loader-smoke`（`runFixtureTurn`） | **中强**；工具拦截测试偏重（每次起完整 Loop） |
| **录制回放与快照（第 5 阶）** | `tests/helpers/snapshot-replay.mjs`、`tests/evidence/{recorded-turn,snapshot-scenarios}.e2e.mjs` | `@deepseek-ai/dsh-session-snapshot`（清单解析、全树工作区对比）+ `@deepseek-ai/dsh-llm-replay`（基础单会话回放） | **中**；缺多角色 `childFiles`、故障覆盖与流控 |
| **真实浏览器 E2E & DOM 探针** | CI 阻断：`probes/e2e/dom-replay.mjs`（脱 DSH 静态 DOM + 390px 几何）；按需：`dsh-page.mjs`、`page-replay.mjs`、`journey.mjs`、`session.mjs` | 仅外挂 `dsh` 二进制 + 手写 WebSocket CDP；尚未借用 DSH `apps/web/tests/` 的反脆化原语 | **中偏弱**（CI 无真实 DSH Web 页验证；手写 CDP 维护成本高） |
| **L3.5 Agent 行为评测** | `probes/eval/`（19 个阶段切片、`Rc/Mb=0`、Minefield、ECG、`pass@k/pass^k`） | `@deepseek-ai/dsh-sdk-client`（`DeepSeekHarness`）+ `dsh-session-snapshot` + `dsh-llm-replay` | **强**；但缺实时运行期遥测与流式故障注入对照 |
| **日志、追踪与离线诊断** | `src/host/trace-log.mjs`（`bizsim-host.jsonl` 轮转脱敏）+ `bsim trace` + `probes/analyze/{trajectory,dev-incident,surface-audit,escape-rate}.mjs` | `ctx.logger.exporter()` + DSH `/export` ZIP 格式 | **离线强、活态弱**（事后读盘强，运行期实时观测弱） |
| **静态门禁、覆盖率与变异测试** | 23 个注册门禁（`pnpm verify`）+ `baseline-guard` + `coverage-baseline.json` + `pnpm test:mutants` + `pack-install` 真 tarball 安装 | `tsc --checkJs`、真实 `dsh --dump-config` | **极强**；但若干 DSH 专属静态盲区尚未封堵 |

### 2.2 本仓当前 7 个真实盲区与开发痛点（源头实证）

1. **痛点 1 — 活运行期“黑盒”观测弱**：`probe:surface-audit` 只做静态字节审计，`probe:trajectory` 只能跑完再读盘；跑真模型或调 UI 时，无法在页面里实时看到每步 **KV-Cache 命中率 / Context Delta / TTFT / Model-vs-Tool 耗时条**、**Host 发给 LLM 的原始 HTTP/SSE 请求体**、**Host+Client 双端 Cordis Context/Fiber 实时树**，也不能在 Chat 里点一个 `ExpertToolCard` 直接定位到对应的原始 session event。
2. **痛点 2 — Host 工具策略测试过重**：`tests/lib/host/dsh-agent-loop-host.spec.mjs` 测试 `tools/pre-execute`（egress 拦截、`ANSWERS.json` 保护、`ask_user_question` 超时钳制）时，每次都要自己搭 `registerSimpleTool` + `makeScriptedAdapter` + 跑完一轮 `AgentLoop`，测试代码冗长且与 `AgentLoop` 耦合。
3. **痛点 3 — 流式/网络故障恢复缺少真传输层对抗验证**：`docs/engineering/testing.md` 第 148 行已点名 `dsh-llm-mock-server`，但全仓 `tests/` 与 `probes/` **实际引用为 0**。目前 `trajectory-interrupted.spec.mjs` 仅用静态合成 JSONL 测读盘逻辑，从未在真实 `dsh` 进程 + 真实 HTTP/SSE 断流（`partial_disconnect`、`stall`、`stream_eof`、`rate_limit`、`malformed_json`、`context_overflow`）下验证 DSH 重试/中止 → `bsim trace` / `probe:trajectory` 归因 → Cockpit 降级呈现。
4. **痛点 4 — 多角色子 Agent 回放与取消/竞态同步存在缺口**：BizSim 核心是 Lead + 4 角色子 Agent 编排，但 `tests/helpers/snapshot-replay.mjs` 只挂载主会话 `file`，未接入 `dsh-llm-replay` 的 `childFiles`（嵌套子会话多脚本回放）、`replay.override.json`（`hang` + `readyFile` 无 sleep 取消同步、`throw` 注入）与 `paceMs`（受控流式吐字节奏）。
5. **痛点 5 — 客户端 17 处根绝对路由硬编码 + 浏览器 E2E 缺少顶层遮挡/反代/时钟/ARIA 稳定化**：
   - 实测 `packages/bizsim-pack/src/client/` 存在 **17 处 `fetch('/bizsim/...')`** 根绝对路径（分布在 `store.mjs`、`studio-store.mjs`、`settings.mjs`、`settings-sync.mjs`、`helpers.mjs`、`primitives.mjs`、`surfaces/{actions,brief,doc-actions,intake-actions,viewer-lock}.mjs`）。DSH `0.2.2` 已正式支持 `dsh web --public-url https://app.example/ui/ --trusted-host app.example` 前缀剥离反代，根绝对路径在此部署下全部 404！
   - `probes/e2e/dom-replay.mjs` 只检查水平溢出与按钮矩形相交，缺少 `document.elementFromPoint` 顶层遮挡检测；`dsh-page.mjs` 未将 `web boot: warning`（可选插件静默未激活）纳入控制台绊线，也没有时钟钉死与 ARIA 语义快照。
6. **痛点 6 — Host 错误码与活会话查询仍靠文本正则 + 扫盘**：Host 钩子拒绝时抛普通 `Error`，上游 UI 与 `trajectory-diagnose.mjs` 只能靠字符串正则识别错误原因；Host/Cockpit 读取会话轨迹时直接扫 `$DSH_HOME/sessions/` 磁盘文件，存在活会话未 flush 的可见性延迟，且自行拼装父子会话谱系。
7. **痛点 7 — 若干静态契约与 CI 并发可靠性隐患**：
   - `tests/helpers/snapshot-replay.mjs` 第 81–90 行采用 `freePort()`（先 `listen(0)` 再 `close()` 再把端口传给子进程），在并发 CI 下存在经典 TOCTOU 端口抢占竞态；
   - `src/client/` 缺少 AST 级双语硬编码文案扫描（只能靠字典对齐和零散单测，难以拦住顺手写死的 `title`/`aria-label`/fallback 文案）与自动对比上游 `SlotMap` 声明的漂移检测；
   - `cordis.patch.yml` 未借助 `dsh --dump-config-schema` 做零挂载 Schema 校验；发布包未做浏览器豁免版 `publint` 校验。

---

## 三、DSH `v0.2.2-rc.5` 可借鉴能力全景拆解

以下按 **5 大能力域** 逐项对照 DSH 真实源码与本仓落点。标记 **`[0.2.2 新增]`** / **`[0.2.2 增强]`** 表示本次升级直接带来的新红利，**`[存量未掘]`** 表示 DSH 已有但本仓尚未真正接通的高价值设施。

---

### 域一：实时探针与开发者观测栈（`inspector-profile` 三件套 + `ui-trajectory`）

| 能力 | 版本态 | DSH 源码位置 | 能力实质 | 本仓如何借鉴 |
|---|---|---|---|---|
| **Developer Tools 开发叠加包** (`inspector-profile`) | `[0.2.2 增强]` | `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` | 一份仅 10 行的 patch 同时启用：`experimental-inspector`（`captureFetch: true`）、`session-inspector`、`client-ui-stats` | **纯 dev-only 叠加层**：在 `tools/dev/gui.sh` 增加 `--inspector` 开关通过 `--patch` 挂载，**绝不写入 `packages/bizsim-pack/cordis.patch.yml`** |
| **内嵌双端 DevTools + Fetch 抓包 + Cordis 树** (`experimental-inspector`) | `[0.2.2 增强]` | `vendor/dsh/packages/experimental/inspector/README.md` | `Ctrl/Cmd+Shift+.` 打开底栏内嵌 Chrome DevTools：Host+Client 双端 Console/Sources、**Host `globalThis.fetch` 完整请求/SSE 响应抓包**、Elements 面板展示 `<host>`/`<clients>` **Cordis Context/Fiber 树**；还提供无 CDP API：`ctx.inspector.publish(topic, json)` 与 `ctx.inspector.cordis.getTree()` | ① 联调真模型时零配置直接看 LLM 原始请求/SSE 帧；② `src/host/trace-log.mjs` 可**可选检测** `ctx.get('inspector')?.publish`（不加硬 inject），把 `bizsim:egress/hitl/cockpit/anomaly` 同步镜像到 Inspector 时间轴；③ 用 `ctx.inspector.cordis.getTree()` 辅助验证插件热重载后的 Fiber 零残留 |
| **原始日志与 Chat 准星拾取器** (`session-inspector`) | `[0.2.2 增强]` | `vendor/dsh/packages/experimental/session-inspector/README.md` | 右侧栏虚拟化 **Raw log / Chat group** 双视图，支持 Turn/Step/Block 折叠、Type 过滤、以及**准星拾取（`elementsFromPoint`）**——点击 Chat 中任意渲染块直接跳转到对应原始事件与惰性对象树 | 调试 BizSim `ExpertToolCard`、`DeliverableTurnCard`、HITL 卡片或子 Agent 折叠异常时，一键从 DOM 定位到精确 JSONL 事件与 Chat Node 数据 |
| **Statistics 实时性能与 KV-Cache 面板** (`client-ui-stats`) | **`[0.2.2 新增]`** | `vendor/dsh/packages/experimental/client-ui-stats/README.md` | 对话视图环新增 Statistics 标签页：逐 Turn/Step 展示 **Context 大小与增量（Context Delta）**、**Token 加权 KV-Cache 命中率**、TTFT、Model vs Tool 耗时条、输出速度，及可切换显示的 **Compaction / Request-Header / System-Prompt / Tool-Set / Retry / Approval / Prune** 行 | 与本仓 `probe:surface-audit` 形成“静态审计 + 实时观测”闭环！跑一个真实 BP case 时能肉眼直接发现哪一步触发了 system-prompt 变更、tool-set 抖动或 KV-Cache 断崖下跌 |
| **活会话工具原始值观察** (`ui-trajectory` Host `ctx.sessionToolResults`) | `[0.2.2 增强]` | `vendor/dsh/packages/client/ui-trajectory/README.md` | Trajectory 已内建 `ctx.sessionToolResults` 与 `toolResults.watch` 远程流，可查看活会话工具的 post-policy 规范值（不仅限于渲染文本）及完整时间轴缩放 | 在 `docs/engineering/dev-environment.md` 排障剧本中补齐与 `client-ui-stats` / `session-inspector` 的联合使用流 |

> **安全边界提醒**：`experimental-inspector` 开启了 `captureFetch: true`（明文捕获请求头与凭据）且本地 CDP 允许任意代码执行（仅绑定 `127.0.0.1`），因此**必须严格限定为本仓本地 dev opt-in**，绝不可进入发布包或默认用户 profile。

---

### 域二：分层测试台架与故障/多角色回放（`packages/test-support/*`）

| 能力 | 版本态 | DSH 源码位置 | 能力实质 | 本仓如何借鉴 |
|---|---|---|---|---|
| **无 Loop 工具执行测试台** (`@deepseek-ai/dsh-tool-testkit`) | **`[0.2.2 新增]`** | `vendor/dsh/packages/test-support/tool-testkit/{README.md,src/index.ts}` | 提供 `defineContentToolFixture`、`executeToolFixture`（直驱 `ToolExecutionPipeline` 的 `prepare → dispatch → complete`）、`executeModelToolFixture`（走真实 `ctx.tools.execute` 与选定 executor），无需起 `AgentLoop` | 将 `dsh-agent-loop-host.spec.mjs` 中纯测 `tools/pre-execute` / `tools/result` 钩子策略的矩阵下沉到 `dsh-tool-testkit`，毫秒级穷举 egress、受保护文件、超时钳制与错误码边界；`dsh-agent-loop-host.spec.mjs` 专注完整多步 Loop + 持久化 |
| **可编程 HTTP/SSE 故障服务器** (`@deepseek-ai/dsh-llm-mock-server`) | `[存量未掘]` | `vendor/dsh/packages/test-support/llm-mock-server/README.md` | `startMockLlmServer` / `pnpm run mock:llm`：提供真实 `/v1/messages` HTTP+SSE 端点，支持 **22+ 种真实传输故障**（`connection_reset`、`stream_disconnect`、`partial_disconnect`、`stall`、`stream_eof`、`malformed_json`、`rate_limit`、`context_overflow`、`tool_call_success` 等）+ 可复现 seeded `random` 压力模式，并记录全部捕获请求 | 补齐本仓 `testing.md` 已提但未落地的空白：新增一组无 Key 故障对抗测试，把真实 `dsh`（headless/web）指向 `startMockLlmServer`，实测断流/重试/卡死 → `bsim trace` / `probe:trajectory` 诊断归因与 `bizsim-host.jsonl` 异常捕获 |
| **`dsh-llm-replay` 高级多角色/覆盖/节流回放** | `[0.2.2 增强]` | `vendor/dsh/packages/test-support/llm-replay/{README.md,src/index.ts}` | ① `childFiles`（`$DSH_SNAPSHOT_CHILD_FILES`）按首次调用序绑定主/子会话多脚本回放；② `replay.override.json` 支持 `patches`、`throw`（pre/post-2xx）、`hang` + **`readyFile` 确定性取消同步**；③ `paceMs` 控流节奏；④ `{{fromRequest:<regex>}}` 从实时请求动态回填占位符；⑤ `providers[].models[].systemPromptUpdate: 'in-history'` | ① 在 `tests/helpers/snapshot-replay.mjs` 接通 `childFiles`，落地首个无 Key **Lead → Subagent（如 `analyst`/`validator`）多角色回放快照**，补齐证据阶梯第 5 阶缺口；② 用 `replay.override.json` (`hang` + `readyFile`) 确定性测中途取消/中断恢复，彻底不用 `sleep`；③ 用 `paceMs` 测流式渲染下 `ExpertToolCard` 与 `CaseProgressDock` |
| **`dsh-client-test-runtime` 权限拒绝、上下文菜单与轻量槽位台架** | `[0.2.2 增强]` | `vendor/dsh/packages/test-support/client-runtime/{README.md,src/access.ts,src/context-menu.ts,src/assembly/}` | ① 新增 `TestClientOptions.access` / `staticAccessPlugin(allows)`（v0.2.2）：精确脚本化远程只读/权限拒绝态；② 新增 `contextMenuHook(open)`；③ `SlotTestRuntime` + 内置 DOM 快照序列化器（折叠 CSS module hash 与 `<svg>` 指纹）；④ `bundleRoster` 支持包目录优先解析与 `disabledContext` | ① 在 `tests/contracts/dsh-whole-client.vitest.ts` 增加 `access` 拒绝态用例，验证远程只读客户端下 BizSim 操作优雅降级而非崩溃；② 评估用 `SlotTestRuntime` 逐步替换历史遗留的假 `client-hooks.mjs`（`accepted-contract consistency` → 真实 DSH SlotRuntime） |
| **`dsh-session-snapshot` 多角色与头/提示词变更守卫** | `[0.2.2 增强]` | `vendor/dsh/packages/test-support/session-snapshot/README.md` | 支持 `expectedHeaderChanges` / `expectedPromptChanges`（含 `<!-- system/message change N -->` sidecar）、子会话独立 `pinsChildSystemPrompts` / `pinsChildToolSchemas`、以及 `workspace.parent: outside-temp`（测工作区写授权本身不被系统 temp 目录授权掩盖） | 当本仓引入多角色快照或测试动态提示词/沙箱写边界时，直接复用这些既有清单字段与守卫，不发明第二套私有 manifest 方言（遵守 `R-054`） |

---

### 域三：真实浏览器 E2E 与反脆化原语（`apps/web/tests/`）

DSH 在 `vendor/dsh/apps/web/tests/` 已经打磨出一套非常成熟、经受过 16-worker CI 并发考验的无 Key 浏览器 E2E 基础设施（`scaffold.ts`、`support.ts`、`prefix-proxy.ts`），对本仓 `probes/e2e/`（`dom-replay.mjs`、`dsh-page.mjs`、`page-replay.mjs`、`journey.mjs`）极具参考价值：

| 可借鉴原语 | DSH 源码位置 | 解决的具体问题 | 本仓落点建议 |
|---|---|---|---|
| **`startPrefixProxy` 前缀剥离反代测试** | `vendor/dsh/apps/web/tests/prefix-proxy.ts` | 模拟 `dsh web --public-url http://127.0.0.1:<p>/ui/` 前缀挂载（剥离前缀、转发 WS、重写 Cookie `Path=/`） | **直接对应本仓 17 处 `/bizsim/...` 根绝对路由缺陷！** 一旦将客户端路由改为文档相对路径 `bizsim/...`，用该模式即可端到端守住前缀反代部署 |
| **`watchConsole` 强化绊线（含 `web boot: warning`）** | `vendor/dsh/apps/web/tests/scaffold.ts#L1789-L1812` | 不仅拦截 `pageerror` 和 `connection lost / gap repair / discontinuous`，还拦截 **`web boot: warning`**（捕捉静默未激活的可选插件），并用 `acknowledgeReloadConnectionLoss` 精准豁免主动刷新断连 | 直接升级本仓 `probes/e2e/{dsh-page,page-replay,journey,session}.mjs` 的控制台绊线，防 BizSim 客户端插件因 inject 缺失静默未激活 |
| **`captureStableAria` + `compareOrRefreshGolden`** | `vendor/dsh/apps/web/tests/scaffold.ts#L1638-L1734` | 等待后台作业空闲后，连续两次采样并归一化路径/年龄/动态 token，直到 ARIA 树完全稳定再比对 `.expected.md` golden（`DSH_SNAPSHOT=refresh` 为唯一写入口） | 比 PNG 像素截图（跨 OS 字体必漂）稳得多，且天然验证可访问性角色/标签！适合为 `dom-replay.mjs` 或真页回归补齐关键视图（Cases / Brief / Decision Studio / Settings）的语义 golden |
| **`expectTooltipOnTop` & `collectWindowSurface`（`elementFromPoint` 遮挡检测）** | `vendor/dsh/apps/web/tests/support.ts#L43-L75,L423-L438` | 用真实 `document.elementFromPoint` 在中心+四角采样，精准指出是哪个覆盖元素挡住了 tooltip/popover/按钮 | 补齐 `probes/e2e/dom-replay.mjs` 的 z-index / 遮挡盲区（目前仅验水平溢出与按钮矩形两两不重叠，查不出透明遮罩或层级盖住 popover/tooltip 的问题） |
| **`pinHostClock()` + `pinBrowserClock(page)`** | `vendor/dsh/apps/web/tests/support.ts#L170-L207` | 钉死 Host 与浏览器日历到固定夹具日同时保持真实时间流逝，且明确避开了 Playwright `page.clock` 与 `Date.now` spy 冲突导致 `setTimeout` 32 位整数溢出卡死数周的坑 | 本仓若引入带日期/相对时间的浏览器 golden 快照，可直接复用该双端时钟钉死模式 |
| **`writeComposerDraft`（真实键入防 Lexical 选区丢失）** | `vendor/dsh/apps/web/tests/support.ts#L393-L403` | 等待 `[contenteditable="true"]`（而非 `isEnabled()`），点击后全选并逐键输入，避免 trigger-menu/chip 后 `fill()` 被 Lexical 静默吞掉 | 加固 `probes/e2e/{session,journey}.mjs` 驱动 DSH composer 的交互稳定性 |
| **同进程 `launchWebScaffold` + `seedSession` 架构思路** | `vendor/dsh/apps/web/tests/scaffold.ts#L467,L1469` | 同进程直接通过 Loader 组装真实 `dsh-base` + `dsh-web-app` + 叠加层，内存直写/注入 `installLlmReplay`（保留 `assertConsumed()` 句柄！）、省去子进程冷启与磁盘竞态 | 中期可将目前只能手动 `workflow_dispatch` 的 `dsh-page.mjs` 升级为更轻、更快、可做 `assertConsumed()` 的真页回归模式（需注意 `requireBuilt` 共享单例约束与不把 Playwright 引入 `pnpm test` 无浏览器车道） |

---

### 域四：日志、遥测、结构化错误与会话查询

| 能力 | 版本态 | DSH 源码位置 | 能力实质 | 本仓如何借鉴 & 关键边界 |
|---|---|---|---|---|
| **`@deepseek-ai/dsh-error` (`HarnessError`)** | **`[0.2.2 新增]`** | `vendor/dsh/packages/util/error/README.md` | 零依赖基类：携带稳定 `UPPER_SNAKE_CASE` `code`、`name`、`message`、`cause`；工具注册表自动写入 `tool/result`，让重试策略、Trajectory UI、回放和诊断**按 `code` 路由而非解析错误文案** | 评估在 BizSim Host 工具拦截（`tools/pre-execute` 拒绝 egress / `ANSWERS.json` 写保护 / 超时钳制）中输出标准 `code`（如 `BIZSIM_EGRESS_RESTRICTED`、`BIZSIM_PROTECTED_ARTIFACT`）。**注意 `R-003`**：需确认 `@deepseek-ai/dsh-error` 是否作为宿主 peer 可用，或通过 duck-typed/可选 peer 兼容，不引入第三方运行时依赖 |
| **`ctx.sessionQuery` (`@deepseek-ai/dsh-session-query`)** | `[0.2.2 增强]` | `vendor/dsh/docs/subsystems/session-query.md` | 统一 live-preferred 逻辑会话查询服务：`listSessions`、`readSession`（含中断平衡与回放校验）、`readSurface`（当前模型上下文面）、**`traceSession`（完整祖先链 + 递归子会话树 `SessionLineageTrace`）**、`filterEvents`、`traceEvent`（compaction 替换链与 `sourceEventSeqs`）、`inspectSession`（不唤醒冷会话只读检查） | **双轨分工**：离线 CLI/探针（`bsim trace`、`probe:trajectory --zip`）保留无 DSH 进程的读盘实现；**Host 插件运行时（`src/host/`、`src/cockpit/routes.mjs`）** 可按需可选注入 `ctx.sessionQuery`，获取 live-preferred（不落盘即可见最新事件）+ 原生父子谱系视图，消除活会话 flush 延迟与手工拼树漂移 |
| **`ctx.sessionTelemetry` (`SessionTelemetrySink` / `session-telemetry/record`)** | `[0.2.2 增强]` | `vendor/dsh/docs/subsystems/session-telemetry.md` | 双通道模型：`ledger`（会话事件全镜像）+ `ops`（`agent-error` / `shutdown` 运行态信号），预映射 `severity: info|warn|error`，并带 fail-closed 脱敏瀑布流 `session-telemetry/record` | **严格区分生产 vs 测试！** ① **生产包绝不可实现/注册 `ctx.sessionTelemetry`**（Cordis 单例服务，重复加载即抛错，会与官方/企业 OTel 后端冲突）；② **隔离的 `probes/eval/` 或故障测试进程**可挂载轻量 `SessionTelemetrySink` 实时捕获 `ops:agent-error` 与 `severity:error`；③ 生产包若需防 BizSim 敏感数据随企业 OTel 外泄，可按需只挂 `session-telemetry/record` 脱敏监听 |
| **`@deepseek-ai/dsh-session-stats` (`sessionStats` 投影) & `dsh-session-turn-outline`** | `[0.2.2 增强]` | `vendor/dsh/packages/session/session-stats/README.md`、`session-turn-outline/README.md` | 全日志（跨分页、跨 compaction 不失真）的 `turns/steps/llmMs/toolMs/ttftMs/decodeMs/decodeTokens` 与完整 Turn 大纲 | `bsim trace`、`probe:trajectory` 与 `probes/eval/stats.mjs` 对齐其统计语义（例如按 `step/end` 计数、区分 TTFT 与 decodeMs、按 `callId` 配对工具耗时），避免 BizSim 报告数字与 DSH Statistics/Chat 条目打架 |
| **`@deepseek-ai/dsh-session-log-export` (`formatSessionMarkdown`)** | `[0.2.2 增强]` | `vendor/dsh/packages/session-query/session-log-export/README.md` | 导出纯函数 `formatSessionMarkdown(events, sourcePath?)`，零 I/O 把逻辑事件流转为折叠工具活动的人类可读 Markdown 转录 | 可用于 `probes/analyze/trajectory.mjs` 或 L4 人工评审包辅助导出可读会话转录，无需重复手写 Markdown 折叠器 |
| **复核 `R-006`（不向 session log 写自定义事件）** | `[已核实]` | `vendor/dsh/docs/upgrade-guide/v0.2.2-rc.1/session-append-overloads/guide.md` | `0.2.2` 仅新增了 `Session.append` 批量数组重载，**仍未提供面向外部插件的 replay-safe 自定义 `SessionEvent` 通道** | **`R-006` 重开条件未触发**，继续维持 `ctx.logger('bizsim:...')` → `bizsim-host.jsonl` + `<run>/logs/present.jsonl` 架构 |

---

### 域五：静态检测、包表面守卫与 CI 可靠性手段（`vendor/dsh/scripts/` + CLI + Skills）

| 能力 | 版本态 | DSH 源码位置 | 能力实质 | 本仓如何借鉴 |
|---|---|---|---|---|
| **`dsh --dump-config-schema`** | `[存量未掘]` | `vendor/dsh/docs/cli-help.md#L44` | 无需挂载插件即可打印组合 profile 与 patch 的完整 JSON Schema | 接入 `pack-install` 或 `dsh-bundle-composition.spec.mjs`，用宿主真实导出的 Schema 校验 `packages/bizsim-pack/cordis.patch.yml` 的全部配置块 |
| **AST 级客户端路由反代检查** | `[存量未掘]` | `vendor/dsh/scripts/verify-client-route-resolution.ts` | 用 TS AST 精准检测 `fetch`/`Request`/`EventSource`/`WebSocket`/`src`/`href` 中的根绝对路径、协议相对路径及错误 `location` 基址拼接 | **极高 ROI**：移植同类轻量规则到本仓 `checks/gates/`，在修完 17 处 `/bizsim/...` 后永久封死根绝对路由回潮 |
| **AST 级客户端硬编码 UI 文案扫描** | `[存量未掘]` | `vendor/dsh/scripts/verify-client-ui-i18n.ts` | 用 TS AST 扫描客户端源码（排除字典文件）中的 JSX 文本与 `COPY_ATTRIBUTES` / `COPY_ATTRIBUTE_SUFFIX`（`aria-label`/`title`/`placeholder`/`label` 等）自然语言字面量 | **极高 ROI**：补强本仓双语防线（`pnpm test:bilingual`），直接封死 `src/client/surfaces/*.mjs` 里顺手写死的单语 fallback 文案或原样 slug 泄漏 |
| **AST 级上游 `SlotMap` 盘点与注册比对** | `[存量未掘]` | `vendor/dsh/scripts/slot-walk.ts` | 解析 `declare module '@deepseek-ai/dsh-client-ui-slots'` 中的全部 `SlotMap` 声明（`key`/`kind`/`scope`/`ownerType`/`injectType`）并与 `slots.register(...)` 调用点比对 | 增强 `tests/contracts/dsh-client-contracts.spec.mjs`：自动校验 BizSim 注册的每个 slot key 与上游最新 `vendor/dsh` `SlotMap` 声明一致，未来再升级 DSH 时毫秒级报出任何 slot 重命名或 scope 变动 |
| **TS Program 语义级插件导出守卫** | **`[0.2.2 新增]`** | `vendor/dsh/scripts/verify-plugin-entry-exports.ts` | 通过 TypeScript Program 区分运行时 value export 与 type-only export，校验函数插件仅导出 `name/inject/Config/apply` 且严禁混入 `default` 导出或越界 `export *` | 参考其精确规则加固本仓 `tests/contracts/host-exports.spec.mjs`（与 `R-008` 呼应），防止未来向 `src/index.js` 误增非 Loader 导出 |
| **浏览器格式豁免版 `publint` 打包校验** | `[存量未掘]` | `vendor/dsh/scripts/publint-all.ts` + `publint-browser-format.ts` | 对发包产物做 `publint` 检查，且精准豁免浏览器 classic-script `client.js` 的 `FILE_INVALID_FORMAT` 假阳性（对 Node 入口保持严格） | 可作为增强项参考用于 `checks/release/artifact.mjs`（或在 devDependencies 评估是否值得引入 `publint` 仅服务 release 校验） |
| **CI 并发可靠性规则与原子端口分配** | `[存量未掘]` | `vendor/dsh/.agents/skills/dsh-ci-test-reliability/SKILL.md` | 系统总结并发 CI 防抖动准则：禁止先 `freePort()` 再 `close()` 再传给子进程（TOCTOU 竞态）；资源谁用谁原子分配（`--port 0`）；`afterEach` 必须等待子进程/server 彻底静默退出；禁凭感觉调大 timeout/加 sleep 掩盖竞态 | **立刻可修已知隐患**：排查并消除 `tests/helpers/snapshot-replay.mjs`（及 `probes/e2e/`）中的 `freePort()` TOCTOU 模式，改用 `dsh --port 0` 原子分配并从启动输出读取实际端口；同时将其中 `coverage-fork-diagnostics.ts` 的异常退出诊断思路留作后续测试排障参考 |
| **Windows Junction 安全清理** | `[存量未掘]` | `vendor/dsh/scripts/test-fixture-cleanup.ts` | 清理夹具目录前先递归 `lstat` + `unlinkSync` 解除符号链接/junction，再带 `50 × 200ms` 重试执行 `rmSync`，防止 Windows `rmSync` 顺 junction 删仓或报 `EPERM` | 与本仓 `openspec/triggers.md` 的 **`T-019`（Windows 支持）** 精准对齐；一旦开启 `T-019`，直接复用该模式保护所有测试临时目录清理 |
| **禁止绕过全局代理 & 禁止宿主入口 Top-Level Await** | `[存量未掘]` | `vendor/dsh/scripts/verify-no-bare-dispatcher.ts`、`verify-no-top-level-await.ts` | ① 禁止自建 `undici.Agent` 绕过 `dsh-http-proxy`；② 禁止宿主模块顶层 `await` 破坏 Node 同步 `require(esm)` 单例图 | 纳入本仓 Host 代码评审清单与轻量静态守卫参考（BizSim 宿主目前体量小，可作为低成本防线） |

---

## 四、分级借鉴优先级路线图（Owner 视角建议）

按 **投入产出比（ROI） × 痛点紧迫度 × 与本仓宪法契合度** 分为三档：

### P0 — 立即可拿、极低成本、立竿见影（开发效率 + 隐藏真缺陷）
1. **Dev-only 一键挂载 DSH `inspector-profile`（`tools/dev/gui.sh --inspector`）**
   - 改动极小（一份 dev overlay + `gui.sh` flag，零触碰生产包），立刻获得 **内嵌双端 DevTools + LLM Fetch 抓包 + Cordis 树 + Session Inspector 准星拾取 + `client-ui-stats` 实时 KV-Cache/TTFT/Context Delta 面板**。
   - 可选配套：`src/host/trace-log.mjs` 弱检测 `ctx.get('inspector')?.publish`，把 Host 拦截决策同步打到 DevTools 时间轴。
2. **修复 17 处客户端根绝对路由 `/bizsim/...` + 借鉴 `verify-client-route-resolution` 守卫（配套 `startPrefixProxy` 验证）**
   - 这是本次对照 DSH `0.2.2` 直接照出的**真实生产部署缺陷**（反代前缀下全线 404），修法干净、收益确定。
3. **升级浏览器探针控制台绊线（吸收 `watchConsole` 的 `web boot: warning`）+ 消除 `snapshot-replay.mjs` `freePort()` TOCTOU 竞态**
   - 极小改动，直接提升 CI/本地端到端可靠性，消灭静默插件未激活漏报和并发端口冲突。

### P1 — 补齐核心测试盲区（下一波高杠杆资产）
4. **引入 `@deepseek-ai/dsh-tool-testkit` 分层下沉 Host 工具钩子测试**
   - 把 `tools/pre-execute` / `tools/result` 的策略矩阵从完整 `AgentLoop` 中解耦到毫秒级真实 `ToolExecutionPipeline`，同时评估采用 `HarnessError` / 稳定错误 `code` 替换文本正则路由。
5. **首次实战接入 `@deepseek-ai/dsh-llm-mock-server` 做真实 HTTP/SSE 故障对抗测试**
   - 补齐 `testing.md` 挂账，用真实断流/超时/限流/畸形 SSE 验证中断恢复、`bsim trace`、`probe:trajectory` 归因与 `bizsim-host.jsonl`。
6. **打通 `dsh-llm-replay` 的 `childFiles` + `replay.override.json`（`hang`/`readyFile`）**
   - 落地首个无 Key **Lead → Subagent 多角色全链路快照**，并实现无 `sleep` 确定性取消/中断测试。
7. **AST 级双语硬编码文案检查（借鉴 `verify-client-ui-i18n`）+ `SlotMap` 自动漂移校验（借鉴 `slot-walk`）+ `elementFromPoint` 顶层遮挡探针（借鉴 `expectTooltipOnTop`）**
   - 精准命中本仓近几轮 UI/UX 逃逸 bug 的高发家族（文案/slug 泄漏、popover/tooltip 遮挡、上游 slot 变更）。
8. **在 `dsh-whole-client.vitest.ts` 接入 `TestClientOptions.access`（`staticAccessPlugin`）**
   - 覆盖只读/远程权限拒绝态下的 BizSim Cockpit 行为。

### P2 — 按需/随触发器渐进吸收
9. **Host 运行时可选接入 `ctx.sessionQuery`（live-preferred + 原生 `traceSession` 谱系）与 `sessionStats` 口径对齐**
   - 当 Cockpit Process 实时性或跨子会话追踪成为瓶颈时引入，离线 CLI 仍保留无宿主读盘能力。
10. **在 `probes/eval/` 隔离进程挂轻量 `SessionTelemetrySink` 实时捕获 `ops:agent-error` / `severity`**
    - 增强 L3.5 Eval 的运行期故障归因（严禁进生产包）。
11. **`dom-replay` / 真页回归引入 `captureStableAria` 语义 golden + 双端时钟钉死（`pinHostClock`/`pinBrowserClock`）+ `dsh --dump-config-schema` 校验 + `publint` 打包校验**。
12. **随 `T-019`（Windows 支持）复用 `test-fixture-cleanup.ts`（junction 安全清理与 `EPERM` 重试）**。

---

## 五、明确不借鉴 / 必须克制的清单

作为项目 Owner，同样重要的是明确**不该做什么**，避免把 DSH 200+ 包 monorepo 的重量级工具盲目搬进来造成治理通胀：

1. **不把 `pnpm test` 全盘从 `node:test` 迁移到 Vitest**
   - 本仓 2400+ 用例在 `node:test` + 自定义 JUnit 归因 + 四车道纪律（`CHARTER §11`、`R-052`）下运行稳定高效；保持现有双轨（仅 `dsh-whole-client.vitest.ts` 为消费 `dsh-client-test-runtime` 使用 Vitest）即可。
2. **绝不在 `packages/bizsim-pack` 生产包中启用 `inspector-profile` 或抢占 `ctx.sessionTelemetry` 单例**
   - `inspector-profile` 开放本地任意代码执行与明文 Fetch 抓包；`ctx.sessionTelemetry` 是 Cordis 单例服务，生产包注册会导致与官方/企业 OTel 后端冲突启动失败。
3. **不照搬 DSH 100% 每文件覆盖率门槛与 monorepo 级文档/翻译/许可证门禁矩阵**
   - 本仓已有贴合体量的 `coverage-baseline.json`（每文件未覆盖行数棘轮 + 85.5%/66% 分支底线）、`baseline-guard`、23 个精兵门禁与 `pnpm test:mutants` 变异基线（`R-053`）；搬入 `coverage-partitions`、`verify-translation-pairing`、`verify-dsh-package-licenses`、`run-memory-pressure-bench` 属于过度工程。
4. **不以 `dsh-llm-replay` / `dsh-llm-mock-server` 替代真模型 L3.5 Eval 或人类 L4 验收**
   - 严守 `R-054` 与 `docs/engineering/evaluation.md` 四不等式（`mounts ≠ behaves ≠ installs ≠ approved`）：回放与故障服务器只证明接线、协议、恢复和 UI 投影，不证明模型推理质量。
5. **不重开 `R-006`**
   - 已核实 `v0.2.2-rc.5` 仍未开放外部插件的 replay-safe `SessionEvent` 通道，继续保持不向 session log 写入自定义事件。
6. **不照搬 `verify-cordis-config.ts` 中针对 DSH 自身 60+ 官方包的耦合逻辑**
   - 仅抽象其通用不变式（如 YAML 元数据字段禁止 JS 表达式、`--dump-config-schema` 校验），绝不复制 DSH 内部包名表。

---

## 六、后续若推进时的参考落卡切法（暂不建卡，待人拍板）

如果后续决定把本研究结论转化为可执行任务，建议按“独立验收面 + 低风险优先”拆成至多 3 张主题 Issue（遵守 `R-049` 控制变更粒度）：

1. **Issue A（开发观测与反代/可靠性快赢 — P0）**：`tools/dev/gui.sh --inspector` 叠加层 + 可选 `ctx.inspector.publish` 镜像 + 客户端 17 处 `/bizsim/...` 改为文档相对路径并配路由守卫 + `watchConsole` 升级与 `snapshot-replay.mjs` 原子端口修复。
2. **Issue B（Host 测试下沉、流式故障注入与多角色回放 — P1）**：接入 `dsh-tool-testkit` + 接入 `dsh-llm-mock-server` 故障对抗套 + `snapshot-replay` 支持 `childFiles` 与 `replay.override.json`（补齐多角色快照与无 sleep 取消测试）。
3. **Issue C（UI/契约静态防线强化 — P1）**：客户端 AST 双语硬编码扫描 + `SlotMap` 漂移校验 + `dom-replay` `elementFromPoint` 遮挡探针 + `dsh-whole-client` 权限拒绝态用例。
