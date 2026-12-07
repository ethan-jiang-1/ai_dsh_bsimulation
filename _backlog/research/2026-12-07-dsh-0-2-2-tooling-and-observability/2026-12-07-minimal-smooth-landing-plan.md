---
topic: 2026-12-07-dsh-0-2-2-tooling-and-observability
intent: 基于 BUG-480..BUG-617（横跨 DSH 0.2.1 与 0.2.2）真实端到端逃逸样本与盘上已构建产物实测，做减法收敛出 4 个“零新依赖、极顺滑、直接落地到 tools/probes/tests/checks”的 DSH 0.2.2 原生借鉴方案。
---

# 做减法后的落地收敛：对照历史 E2E 逃逸 Bug，只留 4 块“特别好用、特别通畅”的 DSH 0.2.2 原生借鉴

> 盘上前置实测（2026-12-07）：
> - `bash tools/dev/vendor-build.sh` 已把 `vendor/dsh` 内全部目标包的 `lib/` 与 `apps/web/dist` 构建就绪：`inspector-profile`、`inspector`、`session-inspector`、`client-ui-stats`、`tool-testkit`、`llm-mock-server`、`llm-replay`、`client-runtime`、`remote-mock`、`session-snapshot`、`loader-smoke`、`agent-loop-testkit`、`util/error`，以及 `vendor/dsh/node_modules/fast-check` 与 `vitest` **全部现成在盘上，零新增 npm 依赖**。
> - 同时实测 `playwright` **不在**本仓根目录与 `vendor/dsh/node_modules` 顶层；因此不强搬 Playwright，浏览器侧继续沿用本仓极轻的原生 Chrome CDP（`ws`），只吸收 DSH 浏览器脚本里的纯 DOM/JS 探针逻辑。

---

## 一、历史 E2E 逃逸实证（横跨 DSH 0.2.1 → 0.2.2，共筛查 `BUG-480..BUG-617` 计 138 例）

真正绕过普通单测、靠实机/浏览器/活会话端到端才抓出来的历史 bug，高度集中在 **5 类高频真现场**：

| 逃逸类型 | 真实历史案发（0.2.1 & 0.2.2） | 为什么之前抓得费劲 / 为什么会漏？ |
|---|---|---|
| **A. DSH 真实客户端协议/升级漏出** | `BUG-546`（调不存在的 `layout.openMain`）、`BUG-551/552/554`（`PartialArguments` / `useSessionStatus` / `block.callTime`）、`BUG-557`（Cordis Proxy 卸载身份不等）、`BUG-602`（0.2.2 short name 漏进 `subagentchat` URI）、`BUG-608`（0.2.2 新增 6 语漏出 Coding View）、`BUG-609`（0.2.2 composer 漏出 telemetry stats） | 只测了“BizSim 自己的槽位挂上了”，**没锁“全 8 语种 + 上游关键槽位闭集占位者”**；排障靠猜字段名而不是在活页上点一下看真实 Chat Node |
| **B. 异步交互竞态 / 只读查看器越界 / 谎报成功** | `BUG-550/617`（输入未保存/报错仍谎报生效）、`BUG-561/563/583/584`（并发点击切错案/跨 tab 覆盖/误归档另一标签会话）、`BUG-549/562/591/592/596/597/611/612/613/615`（只读态仍可发送/语言冻结/过滤后 detail 未清/ESC 关错层） | 手写单测只测线性黄金路径，抓不到乱序回包和跨状态组合；而写满 Chrome E2E 又太重、太慢 |
| **C. 原始标识符泄漏 & 窄屏/嵌套样式/反代缺陷** | `BUG-558`（`DshInput` 双层边框溢出）、`BUG-599/614/616`（raw `case-*` slug / raw HITL enum 漏进 UI 与 hover）、`BUG-610`（390px Hero Options 裁切溢出）、及本次实查的 **17 处根绝对路由 `fetch('/bizsim/...')`**（0.2.2 `--public-url` 反代下全 404） | `dom-replay` 只验水平溢出与按钮矩形相交，缺 `elementFromPoint` 遮挡与极限内容压测；静态层缺根绝对路由与 raw slug/硬编码文案扫描 |
| **D. 活会话流中断 / 多角色协作 / 宿主策略耦合** | `BUG-543/544/545`（技能/模板与 gate 契约偏移）、`BUG-582`（Process 详情吞错）、`BUG-586`（PEV 篡改误报）、`BUG-604`（固定 sleep 锁竞态 flake） | 测宿主 `tools/pre-execute` 每次要起完整 `AgentLoop`；中断恢复全靠手拼静态 JSONL 从未过真 HTTP/SSE 断流；多角色子 Agent 尚无无 Key 回放快照 |
| **E. 手写浏览器 CDP 探针脆弱、排障黑盒** | `BUG-600`（`session.mjs` 因 preset chip 默认隐藏恒挂）、`BUG-601`（`journey.mjs` 15/19 选择器失效）、`BUG-605`（`decision-signedin` 未注册工作区失败） | 探针缺 `web boot: warning` 绊线和失败现场状态时间轴；联调活页面时看不到 LLM 原始 fetch 与实时 KV-Cache 指标 |

---

## 二、只留 4 块“特别好用、特别通畅”的落地拼图

原则：**全部零新 npm 依赖、全部直接落在现有目录（`tools/`、`tests/`、`probes/`、`checks/`）、不换测试框架、绝不污染 `packages/bizsim-pack/` 生产包。**

---

### 落地块 1（`tools/dev/`）：一键开启 DSH 0.2.2 `inspector-profile` 实时开发透视镜

- **落点**：`tools/dev/gui.sh`（新增 `--inspector` 开关，透传 `--patch "$ROOT/vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml"`；约 15 行）。
- **借用的 DSH 0.2.2 原生能力**：
  - `@deepseek-ai/dsh-experimental-client-ui-stats`（**0.2.2 新增**）：对话顶栏直接多出 **Statistics** 标签，跑真模型时实时看每步 Context Delta、Token 加权 KV-Cache 命中率、TTFT、Model vs Tool 耗时、System-Prompt / Tool-Set 变动；
  - `@deepseek-ai/dsh-experimental-session-inspector`：右侧栏 **Session log + 准星 DOM 拾取器**，点一下页面上任意 `ExpertToolCard` / 卡片直接跳到背后的精确 JSONL 事件与 Chat Node 对象（以后再遇 `BUG-551/552/554/602` 这种字段/状态错位，10 秒定位）；
  - `@deepseek-ai/dsh-experimental-inspector`：`Ctrl/Cmd+Shift+.` 打开内嵌双端 DevTools，直接看 Host `fetch` 原始 LLM 请求/SSE 流和 `<host>`/`<clients>` Cordis Fiber 树（排查 `BUG-557` HMR 泄漏、`/bizsim/*` 请求一眼看清）。
- **为什么最顺滑**：零代码侵入、零新依赖、默认关闭不进生产包，开发排查体验直接升维。

---

### 落地块 2（`tests/contracts/`）：把本仓最顺滑的主力 `dsh-whole-client.vitest.ts` 升到 DSH 0.2.2 满血版

> 历史事实已经证明：`BUG-596..BUG-617` 连续 20+ 张 E2E 逃逸 bug 的永久回归几乎全落进了 `tests/contracts/dsh-whole-client.vitest.ts`（真挂载 66 个 DSH 插件 + `RemoteMock`、无 Chrome、秒级跑完）。这是本仓**ROI 最高的投资点**。

- **落点**：`tests/contracts/dsh-whole-client.vitest.ts`（+ `tests/contracts/dsh-client-contracts.spec.mjs`）。
- **直接接入 4 项 DSH 0.2.2 现成能力（零新依赖）**：
  1. **用 0.2.2 原生 `LOCALE_IDS`（8 语：`en/zh/ja/es/fr/de/ru/pt`）循环验净面**：直接从 `@deepseek-ai/dsh-client-locale` 读全量内置语种，逐语种断言不漏 Coding View / 非法控件（彻底封死 `BUG-608`）；
  2. **关键槽位闭集占位快照**：利用已挂载的真实 `TestClient`（`client.ctx.slots.entries(...)`）锁死 `sidebar.*`、`settings.*`、`conversation.input.*`、`conversation.view` 激活占位者 ID 闭集（以后每次 DSH 升级哪怕多冒出一个 `BUG-609` 式 telemetry 控件，毫秒级红灯点名）；
  3. **接 0.2.2 新增 `TestClientOptions.access`（`staticAccessPlugin`）**：10 行测远程/只读权限拒绝态下 BizSim Cockpit 行为（对应 `BUG-553/591/612`）；
  4. **挂一套轻量 `fast-check` 乱序状态机测试**（直接复用盘上现成的 `vendor/dsh/node_modules/fast-check`，参考 DSH `properties.spec.ts`）：在内存里随机交错 `Cases 切案 / 过滤 / 切 8 语 / 只读会话 / Settings 保存成功或 500 / 乱序 fetch 回包 / ESC`，每步断言 5 条全局不变式——用几十行代码围剿 `BUG-583/584/591/596/611/615/617` 整片异步状态竞态！

---

### 落地块 3（`tests/lib/host/` + `tests/helpers/` + `tests/evidence/`）：把 DSH 0.2.2 三个现成“无 Key 真引擎”测试包接通

> 三个包都已在 `vendor/dsh` 编译出 `lib/`，直接跑在现有 `node:test` 里，完全不动测试车道体系（`R-052`）。

- **落点与对应动作**：
  1. **`tests/lib/host/dsh-agent-loop-host.spec.mjs`（或拆 sibling `.spec.mjs`）接入 `@deepseek-ai/dsh-tool-testkit`（0.2.2 新增）**：
     - 用 `defineContentToolFixture` + `executeModelToolFixture` 10 行直驱真实 `ToolExecutionPipeline`，把 `tools/pre-execute` / `tools/result` 策略边界测透；
     - 在现有 Loop 用例补 **10 行 `expectPrefixExtension`（借 DSH `request-reconstruction.spec.ts`）** 永久守住 BizSim 宿主钩子绝不击穿 KV-Cache 前缀；
     - 补一条 **双挂载顺序 + 无 flush 停机（借 DSH `shutdown-drain.spec.ts`）**，证明 `bizsim-host.jsonl` 与 `logs/present.jsonl` 停机零丢失。
  2. **`tests/evidence/` 首次接通 `@deepseek-ai/dsh-llm-mock-server`**：
     - 用 `startMockLlmServer({ sequence: ['partial_disconnect', 'rate_limit', 'stall', 'malformed_json', 'success'] })` 给真实 `dsh` 喂真 HTTP/SSE 断流、限流与卡死，端到端校验 `bsim trace` + `probe:trajectory` + `bizsim-host.jsonl` 准确归因、不吞错、不误报（对应 `BUG-582/586` 与现有纯静态断流测试盲区）。
  3. **`tests/helpers/snapshot-replay.mjs` 顺手三连升级**：
     - 把 `freePort()`（先 listen 再 close 的 TOCTOU 竞态）改为 `dsh --port 0` 原子分配；
     - 接通 `dsh-llm-replay` 的 **`childFiles`**，落地首个无 Key **Lead → Subagent 多角色回放快照**；
     - 接通 **`replay.override.json`（`{ kind: 'hang', readyFile }`）**，不开 Chrome、不用 `sleep`，把真实回合精确钉在半空中测试中途取消/并发操作（对应 `BUG-604`、`BUG-583`、`BUG-592`）。

---

### 落地块 4（`probes/e2e/` + `checks/gates/`）：把现有 Chrome CDP 探针和静态门禁“轻量补口”

> 不引 Playwright，在现有零重依赖 Chrome CDP（`dom-replay.mjs` / `dsh-page.mjs`）和 `checks/gates/` 里用几十行代码补齐最后三块高发盲区：

- **落点与对应动作**：
  1. **`probes/e2e/dom-replay.mjs`（CI 唯一浏览器门禁）**：
     - 加 20 行 **`document.elementFromPoint` 顶层遮挡探针**（借 DSH `expectTooltipOnTop`），抓 z-index / 遮罩盖住 popover 与按钮；
     - 加 **390px 窄屏 + 极端长短内容压测表**（借 DSH `anchored-panels.e2e.ts` 思路），把 `BUG-610` / `BUG-558` / `BUG-615` 这类真实渲染溢出和双边框提前拦在 CI。
  2. **`probes/e2e/{dsh-page,page-replay,journey,session}.mjs`**：
     - 控制台绊线补入 DSH `watchConsole` 的 **`web boot: warning`**（防插件静默未激活）+ 失败时输出最近 `/bizsim/*` 与状态时间轴，不再只甩一句超时。
  3. **`checks/gates/`（或 `tests/contracts/`）三条超轻静态防线**：
     - **客户端路由反代守卫**（借 DSH `verify-client-route-resolution.ts`）+ 把 `src/client/` 现有 **17 处根绝对 `fetch('/bizsim/...')`** 改为文档相对路径 `bizsim/...`，彻底打通 DSH 0.2.2 `--public-url` 前缀反代部署；
     - **UI 渲染净面断言**：拦截 `src/client/` 中硬编码单语文案（借 `verify-client-ui-i18n.ts` 思路）与用户可见文本/hover 里的 raw `case-*` slug / raw enum（封死 `BUG-599/614/616`）；
     - **50 行 `tool-parity` 模型可见工具面闭集检查**（借 DSH `tool-parity.mjs`）：确保 Lead 与 4 子角色在真实 `system-prompt/assemble` 拿到的工具清单不会因 DSH 升级悄悄混入多余工具。

---

## 三、一页总览：落地坐标对照表

| 落地目录 | 具体文件 | 借用 DSH 0.2.2 原生件 | 灭杀的历史逃逸 |
|---|---|---|---|
| **`tools/dev/`** | `tools/dev/gui.sh` | `inspector-profile`（`inspector` + `session-inspector` + `client-ui-stats`） | 活页黑盒、字段错位（`BUG-551/552/554/602`）、KV-Cache 盲调 |
| **`tests/contracts/`** | `dsh-whole-client.vitest.ts` | `LOCALE_IDS`（8 语）+ `slots` 闭集快照 + `TestClientOptions.access` + 盘上现成 `fast-check` | 升级新 chrome 漏出（`BUG-608/609`）、只读/异步竞态家族（`BUG-583/584/591..617`） |
| **`tests/lib/host/` & `tests/helpers/` & `tests/evidence/`** | `dsh-agent-loop-host.spec.mjs`、`snapshot-replay.mjs`、故障对抗套 | `dsh-tool-testkit`（0.2.2 新增）+ `dsh-llm-mock-server` + `dsh-llm-replay`（`childFiles` / `hang+readyFile`）+ `expectPrefixExtension` + `shutdown-drain` | 真实流断流/吞错（`BUG-582/586`）、`sleep`/`freePort` 竞态（`BUG-604`）、多角色回放缺口、KV-Cache 击穿 |
| **`probes/e2e/` & `checks/gates/`** | `dom-replay.mjs`、`dsh-page.mjs`、轻量静态守卫 | `elementFromPoint` 遮挡 + `anchored-panels` 压测 + `watchConsole(web boot: warning)` + `verify-client-route-resolution` / `verify-client-ui-i18n` / `tool-parity` 思路 | 390px 裁切与遮挡（`BUG-558/610/615`）、17 处反代 404、raw slug 泄漏（`BUG-599/614/616`）、探针失真（`BUG-600/601/605`） |
