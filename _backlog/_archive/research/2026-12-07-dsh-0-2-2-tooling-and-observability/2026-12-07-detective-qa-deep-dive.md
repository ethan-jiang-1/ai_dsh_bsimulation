---
topic: 2026-12-07-dsh-0-2-2-tooling-and-observability
intent: 从 Agent 质量把控与侦探式 QA（QA Detective）视角，以本仓 608 例历史逃逸缺陷为犯罪现场，深挖 vendor/dsh 中真正能成家族灭杀逃逸缺陷的最优原生武器，给出“少而精”的最佳借鉴组合。
---

# 侦探式 QA 与 Agent 质量把控深度挖掘：从 608 例逃逸缺陷反推 DSH 最优原生武器

> 方法论声明：上一份材料（[dsh-0-2-2-tooling-and-observability.md](dsh-0-2-2-tooling-and-observability.md)）完成了 `vendor/dsh`（`dsh-v0.2.2-rc.5`）的全景盘点；本材料切换为**案件侦破 + Agent 质量把控专家**视角——**不按包名列清单，而是先解剖本仓 608 例真实逃逸缺陷的“作案手法”，再深挖 `vendor/dsh` 藏在 `tests/`、`docs/postmortem/`、`docs/defensive-patterns/`、`packages/guard/` 与 `scripts/` 里的核心侦测武器**，剔除泛泛之谈，只提炼真正能**成家族灭杀逃逸**的最优借鉴手段。

---

## 一、先看本仓“犯罪现场”：608 例逃逸缺陷到底从哪儿漏出去的？

实跑 `pnpm probe:escape-rate -- --families --days 45`（截至 2026-12-07，全历史 608 张已归档 bug，其中 P0=16、P1=249，占 43.6%），逃逸屏障分布与近期高频案发（`BUG-580..BUG-617`）暴露出 **5 大核心病灶**：

| # | 逃逸屏障 / 缺陷家族 | 真实体量与代表案发 | 现有单测为什么抓不住？ |
|---|---|---|---|
| **F1** | **UI 异步竞态 / 状态不同步 / 只读查看器越界** (`client-and-host-ui = 168`, 占 **27.6%**) | `BUG-583`（连点切错案）、`BUG-584`（跨 tab 覆盖）、`BUG-591/592/596/597/611/612/615`（只读态仍可发送/语言陈旧/过滤后 detail 未清/ESC 失效）、`BUG-617`（报错后仍谎称已保存） | 手写单测只测“黄金顺序”；人类/网络会产生任意交错动作 + 乱序回包 + 并发切态，组合数呈指数爆炸 |
| **F2** | **DSH 升级后上游新 Chrome/Slot 悄悄漏出 + 原始 slug/枚举泄漏到 UI** | `BUG-608`（0.2.2 多语设置页漏出 Coding View）、`BUG-609`（0.2.2 composer 漏出 telemetry stats）、`BUG-599/613/614/616`（raw case slug / raw enum 泄漏进 Cockpit 与 hover 提示） | 现有测试只验“BizSim 自己挂上去了”，**没有“闭集占位快照”拦住上游新塞进来的控件**，也缺 AST 级 UI 文案与原样标识符扫描 |
| **F3** | **窄屏 / 悬浮层 / 遮挡 / 反代前缀等真实浏览器布局与传输层失效** | `BUG-610`（390px Hero Options 裁切溢出）、`BUG-615`（弹窗交互）、以及本次实查暴露的 **17 处根绝对路由 `fetch('/bizsim/...')`**（在 `--public-url` 反代下全线 404） | `dom-replay` 只验水平溢出与按钮两两矩形不交，无 `elementFromPoint` 顶层遮挡检测、无极限内容翻转压测、无反代前缀测试 |
| **F4** | **Host/Subagent/Concurrency/Probe 时序脆化与吞错误归因** (`host-state-and-concurrency = 33`, `cli-and-e2e = 69`) | `BUG-582`（Process 详情错误被吞）、`BUG-586`（PEV 篡改误报逼迫重跑）、`BUG-594`（目录选择器超时）、`BUG-600/601/605`（探针自身失真）、`BUG-604`（固定 sleep 锁竞态 flake）、`case-writer-lock=12`、`projection-writer-sync=13` | 靠固定 `sleep` 等状态、靠子串正则猜错误原因、靠静态 JSONL 假装测流中断，缺少“确定性栅栏 + 结构化错误码 + 真实传输断流” |
| **F5** | **Agent 运行期隐性退化（KV-Cache 击穿、工具死循环、多角色工具面漂移、关闭丢尾日志）** | `bounded-session-scan=11`、`hitl-option-binding=6`、动态提示词/升级后工具面静默偏移、长程 run 成本/耗时异常 | 静态字节检查（`probe:surface-audit`）看不到运行时前缀是否真被击穿、工具是否被拦截后仍死循环、以及 Web vs Headless 角色可见工具面是否分叉 |

> **侦探核心判断**：本仓缺的**不是更多普通单测**（我们已有 2400+ 单测和很高的行覆盖率），而是能**覆盖状态组合空间、锁死上游闭集变化、在无 sleep 确定性栅栏上触发真实竞态、以及把 Agent 隐性退化（KV-Cache / 工具面 / 错误吞噬 / 死循环）变成硬红灯**的 **高信噪比侦测武器**。

---

## 二、深挖 DSH 内部后提炼出的“八大最优侦探武器”

下列 8 项全部来自 `vendor/dsh` 真实源码（含 `tests/`、`docs/postmortem/`、`docs/defensive-patterns/`、`packages/guard/` 与 `scripts/`），每一项都经过“是否直接命中 F1–F5 逃逸家族”的残酷筛选。

---

### 武器 1：无浏览器真实组合 RPC + `replay.override.json` (`hang` + `readyFile`) —— 确定性竞态/中断侦探

- **DSH 源码原件**：
  - `vendor/dsh/apps/web/tests/subagent-interrupt.e2e.ts`
  - `vendor/dsh/packages/test-support/llm-replay/src/index.ts`（`hang` + `readyFile` 机制）
  - `vendor/dsh/.agents/notes/implemented/testing/2026-09-27-observation-waits-on-observed-state.md`（“等待被观察状态本身，而非从测试起点数墙钟时间”）
- **DSH 的绝妙打法**：
  - 测“活会话正在跑时用户发并发请求 / 中断 / 排 follow-up”时，**完全不开浏览器**，走真实 Host + API Gateway HTTP RPC；
  - 用 `replay.override.json` 里的 `{ kind: 'hang', readyFile }` 让真实模型回合**精确停在流式半空中**，写下 `readyFile` 作为**零 `sleep` 确定性栅栏**；
  - 栅栏亮起后，测试进程从容发送并发动作（中断、切案、只读抢占、并发改设置），再读持久化事件流与磁盘状态断言，最后放行/清理。
- **专杀本仓病灶**：**F1 + F4**（`BUG-583`、`BUG-584`、`BUG-591/592`、`BUG-604`、`case-writer-lock`）。
- **为什么是最优**：比 Chrome E2E 快 10 倍、零像素/渲染噪音、100% 确定性复现“操作恰好发生在回合执行中”的窗口，彻底消灭 `sleep` 赌时序。

---

### 武器 2：状态机属性模糊测试（Property-Based State-Machine Fuzzing）—— 专杀 UI/生命周期组合爆炸

- **DSH 源码原件**：
  - `vendor/dsh/packages/core/agent-loop/tests/properties.spec.ts`（用 `fast-check` 生成随机消息突发序列，通过 `agent/status` 纯事件信号驱动、零 wall-clock sleep，断言全局状态机不变式：消息零丢失、turn 严格递增、`idle↔running` 合法交替）
- **DSH 的绝妙打法**：
  - 不靠人脑穷举“先点 A 再点 B 再点 C”，而是定义**动作词汇表 + 全局不变式**，由确定性种子随机生成 50–100 条乱序操作轨迹；只要任意一条轨迹违反不变式，自动缩减出最小复现序列。
- **专杀本仓病灶**：**F1（168 例 UI 逃逸的头号根因）+ F4**。
- **本仓最优落地姿势（无需引入重型框架，零风险）**：
  - 针对 BizSim **两个最高危状态机**各写一套确定性种子随机序列测试（纯 Node PRNG 即可，或在 devDependencies 借用已安装链里的 `fast-check`）：
    1. **Cockpit Client Store 乱序状态机**：随机交错 `selectCase`、`setFilter`、`switchLocale`、`openSession(readonly/active)`、`saveSettings(ok/500)`、`pressEscape`、`resolveOutOfOrderFetch(stale/fresh)`，每一步强制断言全局不变式：
       - 只读 viewer 下 composer 锁定态恒成立（杀 `BUG-591/596/597/612`）；
       - 过滤变更后选中 detail 必属于当前可见集合或显式清空（杀 `BUG-615`）；
       - 晚到的旧 fetch 响应绝不覆盖新选中的 case（杀 `BUG-583/584`）；
       - 保存失败时 UI 绝不声称已生效（杀 `BUG-617`）；
       - 切换语言后所有派生视图文案立即同步（杀 `BUG-611`）。
    2. **`bsim` 运行生命周期状态机**：随机交错合法/非法 `init/advance/block/rerun/archive/restore/publish` + 并发锁竞争，断言 `state.json` 单写者与 phase-graph 合法性永不损坏。

---

### 武器 3：KV-Cache 前缀不变性 + 实时成本侦测三连击 —— 专杀 Agent 隐性性能与成本退化

- **DSH 源码原件**：
  1. **无 Key 毫秒级前缀守卫**：`vendor/dsh/packages/core/agent-loop/tests/request-reconstruction.spec.ts#L68-L74`（`expectPrefixExtension`：断言每一步发给模型的 `current.messages.slice(0, prev.length)` 与上一步**逐值完全相等**，且 `tools` 不抖动）+ `request-freeze.spec.ts`（`expectFrozen`：断言无任何插件在 `llm/stream` 热路径偷偷篡改历史请求对象）；
  2. **有 Key 实弹缓存验证**：`vendor/dsh/packages/core/agent-loop/tests/request-cache.e2e.ts`（真实多步工具调用 + 续轮，断言第 2 步起每条 `assistant/message.usage.cacheReadTokens > 0`，`DEEPSEEK_API_KEY` 缺失时显式自跳）；
  3. **开发期实时看盘**：`vendor/dsh/packages/experimental/client-ui-stats/`（**0.2.2 新增** Statistics 标签页：实时展示逐 Step 的 Token 加权 Cache Hit Rate、Context Delta、TTFT、Model vs Tool 耗时条，及 Compaction / Request-Header / System-Prompt / Tool-Set / Retry 事件行）。
- **专杀本仓病灶**：**F5**（补齐 `probe:surface-audit` 只能静态看字节、看不到运行期前缀是否被击穿的致命盲区）。
- **为什么是最优**：在 `dsh-agent-loop-host.spec.mjs` 加 15 行 `expectPrefixExtension` 就能在每次 `pnpm test:spec` 时毫秒级守住“BizSim 宿主插件（含未来 `T-012`）绝不破坏 KV-Cache 前缀”；在 `probes/eval/`（L3.5）接入 `cacheReadTokens > 0` 观测指标；在 `tools/dev/gui.sh --inspector` 实时看盘——**三层打通、几乎零额外维护成本**。

---

### 武器 4：上游升级“闭集占位守卫” + 零侵入模型可见面探针（`slot-walk` + `tool-parity`）—— 专杀 DSH 升级后的“悄悄漏出”

- **DSH 源码原件**：
  - `vendor/dsh/scripts/slot-walk.ts`（AST 扫描全部 `SlotMap` 声明 + 全部 `slots.register(...)` 占位点）
  - `vendor/dsh/apps/cli/tests/profiles/sdk/fixtures/tool-parity.mjs`（**仅 54 行！** 作为外挂测试插件钩住 `system-prompt/assemble`，零入侵记录真实步骤准入的 `ctx.tools.definitions(context.scope, context.toolSet)`）
  - `vendor/dsh/packages/test-support/client-runtime/src/assembly/bundle-roster.ts`（`webApp` 真实浏览器插件清单）
- **为什么这是本次升级最痛的教训（直接对应 `BUG-608` / `BUG-609`）**：
  - 升到 `0.2.2` 后，上游 DSH 默默新增了多个 Web 客户端插件与设置项/composer 控件；本仓现有测试只验证“BizSim 自己注册的东西都在”，**没对“组装后的 Web 表面到底多出了哪些未经审阅的上游占位者”做闭集锁死**，导致 `BUG-608`（Coding View 漏出）和 `BUG-609`（Composer telemetry stats 漏出）逃到人工肉眼才发现！
- **专杀本仓病灶**：**F2 + F5**。
- **最优做法**：
  1. **Web 表面闭集占位快照**：在 `dsh-whole-client.vitest.ts`（已挂载真实 66 插件 `TestClient`！）或基于 `slot-walk.ts` 抽取的静态扫描中，把最终激活的 **关键 UI 槽位（`sidebar.*`、`settings.*`、`conversation.input.*`、`conversation.view`、`header.*`）完整占位者 ID 列表**锁进受审快照——以后每次 DSH 升版哪怕多塞进一个按钮或设置页，立刻红灯点名！
  2. **50 行 `tool-parity` 探针**：在无 Key 组装测试里验证 Lead 与 4 个子角色（`analyst`/`critic`/`panelist`/`validator`）在真实 `system-prompt/assemble` 时拿到的 `toolSet` 闭集与预期精确相等，防上游新增默认工具（如 `tool-office`）悄悄混入专家角色。

---

### 武器 5：面向真实 UI 逃逸的“几何极限矩阵 + `elementFromPoint` 遮挡 + AST 净面守卫”

- **DSH 源码原件**：
  - `vendor/dsh/apps/web/tests/anchored-panels.e2e.ts`（**78 行表格驱动几何压测**：遍历所有悬浮面板 CSS，依次施加 2000px 超长内容、60px 短内容、视口顶/底边缘翻转、**390px 窄屏**四阶段压测，断言对齐误差 `< 1px`、视口安全边距、内部滚动生效，同时跑 Chromium + WebKit）
  - `vendor/dsh/apps/web/tests/support.ts#L423-L438`（`expectTooltipOnTop`：用 `document.elementFromPoint` 实测中心/底边命中，被遮挡时直接报出遮挡元素类名）
  - `vendor/dsh/apps/web/tests/scaffold.ts#L1638-L1812`（`captureStableAria` 语义稳定快照 + `watchConsole` 拦截 `web boot: warning`）
  - `vendor/dsh/scripts/verify-client-ui-i18n.ts`（TS AST 扫描客户端源码中所有非字典的自然语言文本与 `title`/`aria-label`/`placeholder` 等文案属性）
  - `vendor/dsh/scripts/verify-client-route-resolution.ts` + `apps/web/tests/prefix-proxy.ts`（AST 拦截根绝对路由 + 前缀剥离反代实测）
- **专杀本仓病灶**：**F2 + F3**（`BUG-599`、`BUG-610`、`BUG-613`、`BUG-614`、`BUG-615`、`BUG-616` + 17 处 `/bizsim/...` 反代 404）。
- **侦探级组合拳**：
  - **静态层（毫秒级）**：AST 路由守卫（永久灭杀根绝对 `/bizsim/...`）+ AST 双语文案守卫（拦截硬编码单语文案）+ 对所有用户可见渲染输出增加 **raw slug / raw enum 黑名单断言**（例如 `/\bcase-[a-z0-9-]+\b/`、`decision_review`/`quick_review` 绝不可裸露在 ARIA/tooltip/title 中，专杀 `BUG-599/614/616`）；
  - **真实浏览器层（`dom-replay.mjs` 升级）**：吸收 `anchored-panels` 表格驱动极限内容压测 + `expectTooltipOnTop` 顶层遮挡探针 + `watchConsole`（含 `web boot: warning`）+ 关键视图 `captureStableAria` 语义 golden。

---

### 武器 6：三层传输/工具/停机故障对抗矩阵（`dsh-tool-testkit` + `dsh-llm-mock-server` + `shutdown-drain` 双序挂载）

- **DSH 源码原件**：
  - `vendor/dsh/packages/test-support/tool-testkit/src/index.ts`（**0.2.2 新增**：无 `AgentLoop` 直驱 `ToolExecutionPipeline` / `ctx.tools.execute`）
  - `vendor/dsh/packages/test-support/llm-mock-server/README.md`（22+ 种真实 HTTP/SSE 故障 + seeded `random`）
  - `vendor/dsh/packages/core/agent-loop/tests/shutdown-drain.spec.ts`（**`['backend-first', 'loop-first']` 双挂载顺序 + 无显式 flush 直接 `ctx.fiber.dispose()` 强检落盘完整性**）
  - `vendor/dsh/packages/guard/repeat-tool-reminder/README.md`（揭示关键交互：被 `tools/pre-execute` 拒绝的重复调用也会在 `tools/post-execute` 计数并按 `[3, 5, 8]` 注入 append-only 纠偏提示）
- **专杀本仓病灶**：**F4 + F5**。
- **为什么是最优**：
  1. 用 `dsh-tool-testkit` 把 `tools/pre-execute` / `tools/result` 策略矩阵降维到毫秒级纯管道测试，同时验证 **BizSim 拒绝调用 + DSH 原生 `repeat-tool-reminder` 协同**（确保模型连续撞击受保护产物或被禁 `web_search` 时不会被死锁、也不会破坏审计 `tool/result`）；
  2. 用 `dsh-llm-mock-server` 首次把“真实 HTTP/SSE 断流/超时/限流/畸形帧 → DSH 重试/中断 → `bsim trace` / `probe:trajectory` 诊断归因 → `bizsim-host.jsonl` 异常记录”跑通无 Key 端到端闭环；
  3. 借鉴 `shutdown-drain.spec.ts` 的**双挂载顺序 + 突然 teardown** 测试 `bizsim-host`，确保无论 Cordis 挂载顺序如何，停机瞬间 `bizsim-host.jsonl` 与 `logs/present.jsonl` 零丢失。

---

### 武器 7：反吞错与结构化归因铁律（Postmortem 0004 + `HarnessError` + 冷子会话诊断夹具 + `ctx.sessionQuery`）

- **DSH 源码原件**：
  - `vendor/dsh/docs/postmortem/0004-landlock-partial-notice-misclassified-child-failures.md`（四条铁律：① 进程/工具归因必须靠多证据合取，不能靠单一日志前缀；② 信息行豁免必须精确窄匹配，未知致命行保持 fail-closed；③ 上层适配器绝不可把下层结构化错误吞成自己的泛化错误；④ 平台/环境相关分支必须配确定性边界假体 + 组装路径）
  - `vendor/dsh/packages/util/error/README.md`（**0.2.2 新增**：零依赖 `HarnessError`，稳定 `UPPER_SNAKE_CASE` `code` 自动落盘 `tool/result`）
  - `vendor/dsh/apps/cli/tests/profiles/headless/tests/subagent-diagnostic.expected.e2e.ts`（直接构造断尾/冷盘/无 descriptor 子会话夹具，验证父会话准确识别 `[inactive]` 而非误报 `[corrupt]`）
  - `vendor/dsh/docs/subsystems/session-query.md`（`ctx.sessionQuery`：`traceSession` 原生父子谱系、`readSession` 活态优先 + 中断平衡、`traceEvent` compaction 替换链）
- **专杀本仓病灶**：**F4**（`BUG-582` 详情吞错、`BUG-586` PEV 篡改误报、`trace-log.mjs` / `trajectory-diagnose.mjs` 脆弱正则归因）。
- **侦探级改进**：
  - 审查 `src/host/trace-log.mjs` 与 `src/cockpit/routes.mjs` 中所有 `catch` 与正则分类器，按 Postmortem 0004 检查是否存在“共享前缀误归因”或“吞掉下层结构化错误”；
  - Host 拒绝路径逐步对齐稳定错误 `code`（在严守 `R-003` 前提下评估 `HarnessError` 宿主 peer 或 duck-typed `{ name, code }` 契约）；
  - 为 `probe:trajectory` 补充借鉴 `subagent-diagnostic.expected.e2e.ts` 的**病态子会话语料**（断尾子会话、无 descriptor 冷子会话、孤儿中断子会话），证明诊断器不会误报 `[corrupt]` 或漏算子角色成本。

---

### 武器 8：防“Agent 自测自嗨”与活体观测闭环（Postmortem 0003 + `inspector-profile` + `onTestFailed` 现场时间轴）

- **DSH 源码原件**：
  - `vendor/dsh/docs/postmortem/0003-web-agent-gui-feedback-loop.md`（经典翻车复盘：Agent 改完前端后把裸 Vite HTTP 200 当成功——实际缺 `window.__DSH_BOOT__` 白屏；又另起一个端口验证替代服务，压根没验用户正在看的旧页面；回归测试甚至把“进程超时被杀返回非零”当成“fail-fast 通过”！）
  - `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml`（一键启用内嵌 DevTools + Host Fetch 抓包 + Cordis 树 + Session Inspector 准星拾取 + `client-ui-stats`）
  - `vendor/dsh/.agents/notes/implemented/testing/2026-09-27-observation-waits-on-observed-state.md`（失败现场自证：`onTestFailed` 必须打印完整每步状态时间轴，而不是只扔出一句 `Timed out after 10000ms`！）
  - `vendor/dsh/.agents/skills/dsh-trim-cot-leakage/SKILL.md`（任何搜索/诊断探针必须先用**已知正例 + 近失负例**双校准再信任结果——这与本仓 `known-bad` 探针纪律高度共振，但补上了“近失负例防误报”这一半！）
- **专杀本仓病灶**：**F4 + F5**（`BUG-600/601/605` 探针自身失真、排障信息不足、以及维护 Agent 验 Web 改动时的假绿陷阱）。
- **侦探级改进**：
  1. `tools/dev/gui.sh --inspector` 挂载 dev-only `inspector-profile`（可选在 `src/host/trace-log.mjs` 弱挂 `ctx.get('inspector')?.publish` 镜像 `bizsim:*` 事件）；
  2. 为 `probes/e2e/` 与关键 `.e2e.mjs` 增加**失败现场时间轴转储**（`onTestFailed` / catch 时输出已观察的状态跃迁、console warnings、最近 5 条 `/bizsim/*` 请求状态与 session 事件尾），让每次红灯一次就定责；
  3. 探针与故障测试一律校验**自然退出码 vs 信号/超时退出**（严禁把超时被杀的 `exitCode !== 0` 当成“拒绝成功”），并消除 `tests/helpers/snapshot-replay.mjs` 的 `freePort()` TOCTOU 竞态。

---

## 三、深度甄别：DSH 那些看起来很诱人、但专家视角建议“审慎/不照搬”的机制

| DSH 机制 | 表面诱惑 | 侦探专家拆解后的真实判断 |
|---|---|---|
| **`@deepseek-ai/dsh-experimental-auto-review`**（每调用 LLM 风险审查） | 看着像能增强 BizSim 外发/写保护审查 | **生产禁止替代确定性护栏！** 其 README 明确承认会误放危险动作、误杀正常操作且每步多花一次 LLM 调用。BizSim 的 egress / `ANSWERS.json` / `VALIDATE.md` 红线必须保持 100% 确定性 fail-closed；仅其 `dsh headless --permission-mode auto --approval-policy never --json` 无人值守监督协议可作为未来非阻断辅助观测参考 |
| **`@deepseek-ai/dsh-tool-session-query`**（给模型暴露 5 个历史会话搜索工具） | 看着能让 Lead 自查历史 case | **不要挂进 BizSim 生产预设！** 它会给每次请求永久增加固定 prompt 段 + 5 个工具 schema（破坏本仓极简上下文预算），且其 `cwd` 精确匹配边界与 BizSim “1 project workspace 下多 `runs/case-*`” 的隔离语义不同，容易导致跨案串味（违背 `R-020` / 案件边界）；**代码层按需用 `ctx.sessionQuery` 服务即可，绝不暴露给模型** |
| **`ctx.sessionTelemetry` 后端实现** | 看着像能替代 `bizsim-host.jsonl` | **生产包绝对禁止注册！** 它是 Cordis 单例服务，重复注册直接抛错，会炸掉企业/官方 OTel 部署；**只可在隔离的 `probes/eval/` 或故障测试进程里作为轻量 `SessionTelemetrySink` 挂载** |
| **Playwright `page.clock` + `Date.now` spy 混用** | 看着是现成时钟控制 | **DSH 亲踩的巨坑（`support.ts#L182-L189` 明文警告）！** 两者混用会在页面跳转后把负延迟截断成 32 位正整数，导致浏览器所有 `setTimeout` 卡死数周。真要钉时钟必须照搬 `support.ts` 的 `Proxy(Date)` `pinBrowserClock` |
| **全仓 100% 覆盖率 / 全盘迁 Vitest / 整套 `benchmarks/` 内存压力台架** | DSH 大仓的工程威严 | **过度工程、ROI 为负。** 本仓 2400+ `node:test` + 逐文件未覆盖行棘轮 + 变异测试基线已经高度贴合单包插件体量；只需借用 DSH 的**精准侦测模式**，绝不搬运 200+ 包 monorepo 的重型治理开销 |

---

## 四、如果只拿“含金量最高的 6 招”：最优最小借鉴组合（The Optimal Six）

把前面两份材料压缩到极致——作为 Agent QA 侦探，如果只允许我们分两小波引入 **最值钱、ROI 最高、零治理膨胀的 6 招**，就是下面这张表：

| 排序 | 借鉴组合 | 对应逃逸家族 | 成本 | 预期收益 |
|---|---|---|---|---|
| **1** | **Dev-only `inspector-profile` 一键叠加（`gui.sh --inspector`）+ `trace-log` 弱镜像 `ctx.inspector.publish`** | F5 活态黑盒 | 极低（~30 行，零碰生产包） | 立刻拥有内嵌 DevTools、LLM Fetch 抓包、Cordis 树、Chat 准星拾取、`client-ui-stats` 实时 KV-Cache/TTFT 面板 |
| **2** | **客户端 17 处 `/bizsim/...` 改为文档相对路径 + AST 路由/双语/raw-slug 净面守卫 + `startPrefixProxy` 验证** | F2 + F3（现存真缺陷 + 高发泄漏家族） | 低 | 立刻消除前缀反代 404 真缺陷；永久封死硬编码单语文案与 raw slug/enum 泄漏（`BUG-599/613/614/616`） |
| **3** | **Web 表面闭集占位快照（`slot-walk` / `webApp`）+ 50 行 `tool-parity` 模型可见工具面闭集探针** | F2 + F5（升级漏出家族 `BUG-608/609`） | 低 | 下次 DSH 升级哪怕多塞进 1 个按钮、设置页或工具，毫秒级红灯点名，彻底告别肉眼扫 UI |
| **4** | **确定性状态机属性模糊测试（Cockpit Client Store 乱序状态机 + `bsim` 生命周期状态机）** | F1（168 例头号逃逸屏障 `BUG-580..617`） | 中低 | 用 2 套确定性随机轨迹 + 不变式直接围剿异步竞态、只读越界、切语陈旧、错误谎报整类家族 |
| **5** | **无 Key `expectPrefixExtension` KV-Cache 守卫 + `dsh-tool-testkit` / `dsh-llm-mock-server` + `replay.override.json` (`hang` + `readyFile`) + `childFiles`** | F4 + F5（流中断、多角色、竞态、缓存击穿） | 中 | 消灭 `freePort()`/`sleep` 脆化；首次跑通真实 HTTP/SSE 断流对抗与 Lead→Subagent 多角色无 Key 回放；永久锁死 KV-Cache 前缀稳定性 |
| **6** | **浏览器几何与绊线强化（`dom-replay` 引入 `anchored-panels` 极限翻转压测 + `expectTooltipOnTop` `elementFromPoint` 遮挡检测 + `watchConsole` 含 `web boot: warning` + `onTestFailed` 状态时间轴）** | F3 + F4（`BUG-610/615` + 静默未激活） | 低中 | 把窄屏裁切、z-index 遮挡、插件静默未激活和超时无现场四大排障黑洞一次封口 |

---

## 五、本轮深挖带来的额外“免费红利清单”（顺手可排雷）

1. **排查 `tests/helpers/snapshot-replay.mjs#L81-L90` 的 `freePort()` TOCTOU 端口竞态**（改由 `dsh --port 0` 原子分配）；
2. **用 `shutdown-drain.spec.ts` 双挂载顺序思路验一遍 `bizsim-host`**（`backend-first` vs `loop-first` 无显式 flush teardown 不丢 `bizsim-host.jsonl` / `logs/present.jsonl`）；
3. **审查 `src/host/trace-log.mjs` 与 `src/cockpit/routes.mjs` 是否违背 Postmortem 0004**（无共享前缀误归因、无吞掉下层结构化错误）；
4. **在 `dsh-whole-client.vitest.ts` 补 `TestClientOptions.access`（`staticAccessPlugin`）远程只读拒绝态用例**；
5. **在 `probes/eval/`（L3.5）补充 `cacheReadTokens > 0` 缓存命中观察指标，并在隔离评测进程评估轻量 `SessionTelemetrySink` 捕获 `ops:agent-error`**。
