---
topic: 2026-12-07-dsh-0-2-2-tooling-round2
intent: 基于第一轮落地实况、后继 24 例 DSH 0.2.2 逃逸缺陷（BUG-618..BUG-641）及全史 632 例（0.2.1 & 0.2.2）端到端逃逸样本，查漏补缺盘点 vendor/dsh dsh-v0.2.2-rc.5 尚未接通或仅半接通的高顺滑度原生能力，给出第二轮克制落地坐标（仅研究，不改仓）。
---

# DSH v0.2.2-rc.5 第二轮查漏补缺：从全史 632 例与 0.2.2 后继 24 例逃逸看还有哪些“好用又通畅”的原生手段

> 调研基线：`vendor/dsh` 钉于 `dsh-v0.2.2-rc.5`（`9c2670d3bc`）；本仓现状基于 `HEAD`（`upgrade/dsh-0.2.2` 分支，已完成第一轮 DSH 0.2.2 侦测工具落地与 Round 1–3 Cockpit 缺陷收敛）。
> 数据口径：`pnpm probe:escape-rate` 截至 2026-12-07 统计全史 **632** 张已归档缺陷（0.2.1 及以前 594 张、0.2.2 38 张；`P0=17 / P1=272 / P2=343`；逃逸屏障：`client-and-host-ui=188`、`test-blindspot-other=111`、`gates-and-contracts=105`、`containment-and-fs=100`、`cli-and-e2e=69`、`host-state-and-concurrency=34`）。
> 边界声明：本研究严格停留在 `_backlog/research/`，**不对任何源码、门禁、测试、探针、工具、文档或 `vendor/dsh` 做任何修改**，仅供项目 Owner 拍板下一轮立卡优先级。

---

## 一、先盘清家底：第一轮 + 探索式 QA 已经拿到了什么（本轮绝不重复造轮）

上一轮研究（`_backlog/_archive/research/2026-12-07-dsh-0-2-2-tooling-and-observability/`）的 4 块落地拼图与随后补齐的探索式 QA 工具链已经真实落入仓库，先把“已入账”的 10 项能力盘清，避免第二轮炒冷饭：

| 已有资产 | 所在位置 | 已接通的 DSH / 侦测能力 | 实际成效判断 |
|---|---|---|---|
| **1. Dev-only 透视镜** | `tools/dev/gui.sh`（`--inspector`）、`probes/e2e/inspector-dump.mjs` | 一键挂载 `inspector-profile`（`inspector` + `session-inspector` + `client-ui-stats`）；通过 `/api/experimental-inspector/bootstrap` + `/inspector/devtools/cdp` 抓取 `DSHInspector.getSources` / `getCordisTree` | 活页观测已打通；但 `trace-log` 与 `dev-incident` 尚未与 Inspector 联动，也尚未消费同一条 CDP 上的 `Network.*` Host Fetch 抓包 |
| **2. 探索式 CDP 4 合 1 驱动** | `probes/e2e/cdp-harness.mjs` | 孤立启动 `dsh --port 0`（可选 `--inspector`）、自动点掉 Preview 弹窗、Cookie 鉴权、同步收集 DOM 几何 + 磁盘文件 + Inspector 树 + 控制台诊断 | **很好用**，但实查自身留有 2 处小隐患（`allocateFreePort()` TOCTOU 与 `failedRequests` 只拦 `>=500`） |
| **3. 66 插件整端客户端组装** | `tests/contracts/dsh-whole-client.vitest.ts`（4490 行） | 接入 `SHIPPED_LOCALE_IDS`（8 语）清查、关键槽位闭集占用锁、DSH 0.2.2 `TestClientOptions.access` 拒权态、首版 Cases `fast-check` 状态机模糊测试 | **全仓 ROI 最高主力**；但文件已达 4490 行，用静态假 `makeBizSimFetchStub` 代替真实 Host 路由，且 `fast-check` 仅测了孤立 `<Cases>` |
| **4. Host 无 Loop 工具/前缀/停机守卫** | `tests/lib/host/dsh-agent-loop-host.spec.mjs` | 接入 DSH 0.2.2 `@deepseek-ai/dsh-tool-testkit` 直驱 `ToolExecutionPipeline`、补齐 `expectPrefixExtension` KV-Cache 前缀守卫与双序挂载 `shutdown-drain` | **非常扎实**；但 Host 侧消费 DSH 服务的 TS 类型仍无 `.d.ts` 编译校验，`egress.mjs` 拒绝仍缺结构化错误码 |
| **5. 真实 HTTP/SSE 断流测试** | `tests/evidence/llm-fault-recovery.e2e.mjs` | 用 `@deepseek-ai/dsh-llm-mock-server` 验证 `partial_disconnect` / `rate_limit` / `server_error` / `empty` 重试与 `auth_error` 立即失败 | 验证了 DSH `llm/retry` 与落盘答案，但**尚未把产出日志再喂给本仓 `diagnoseRun`（`probe:trajectory`）与 `bizsim-host.jsonl` 做闭环验收** |
| **6. 无 sleep 确定性取消中断** | `tests/evidence/replay-hang-interrupt.e2e.mjs`、`tests/helpers/snapshot-replay.mjs` | 消除 `freePort()` 改用 `--port 0`；接入 `overrideFile`（`hang` + `readyFile`）配合 `session/cancel`；`snapshot-replay.mjs` 已预留 `childFiles` 参数 | 取消栅栏已跑通；但全仓对 `childFiles` 的真实调用仍为 **0** |
| **7. 客户端文档相对路由与反代守卫** | `tests/contracts/client-route-resolution.spec.mjs` | 17 处客户端 `/bizsim/...` 改为文档相对路径 `bizsim/...`，AST 永久守卫根绝对路径，并以镜像 `startPrefixProxy` 验证前缀剥离反代 | 彻底封死反代 404 家族 |
| **8. 5 角色模型可见工具面闭集守卫** | `tests/contracts/tool-parity.spec.mjs` | 守住 Lead 及子角色在 `system-prompt/assemble` 看到的工具清单闭集 | 封死 DSH 升级悄悄混入默认工具 |
| **9. 真实 Chrome DOM 几何烟测** | `probes/e2e/dom-replay.mjs` | 已补入 `evaluateOcclusionChecks`（`elementFromPoint` 遮挡）、`evaluateDockAlignment`（`--dsh-composer-side-clearance`）、`evaluatePopoverBounds` 与 390px 用例 | CI 唯一浏览器门禁已升级；但缺极限翻转压测、暗黑/触控态与通用 A11y 嵌套/错误可见性 Oracle |
| **10. 控制台启动警告绊线** | `probes/e2e/report.mjs` | 将 `web boot: warning`（`isBootWarning`）纳入诊断与失败阈值 | 防止客户端插件因 `inject` 缺失静默未激活 |

---

## 二、核心复盘：第一轮刚落完，为什么仍有 24 例 0.2.2 缺陷（`BUG-618..BUG-641`）逃逸？

第一轮完成后，Round 2 / Round 3 紧接着又抓出了 **24 张 DSH 0.2.2 真实缺陷（`BUG-618`–`BUG-641`，清一色 P1）**。把这 24 张卡的根因和 0.2.1 时代的高频 E2E 逃逸（`BUG-542`–`BUG-607`）放在同一张解剖台上，**问题根本不在“人不够仔细”，而是下面 6 个系统性侦测盲区还没有接通**：

| 残余盲区 | 0.2.2 刚发生的真实逃逸（`BUG-618..641`） | 0.2.1 历史同类 E2E 逃逸对照 | 为什么现有检测体系没拦住？ |
|---|---|---|---|
| **盲区 1：Host 侧 DSH API 契约裸奔 + 缺 `SlotMap`/`--dump-config-schema` 校验** | **`BUG-631`**：`packages/bizsim-pack/src/host/workspace.mjs` 的 `findPersistedBinding` 读已移除的 `observed.projectionValues.workingDirectory`，而 DSH 0.2.2 在 `vendor/dsh/packages/session-query/session-query/src/observation.ts` 已改为 `observed.projections.values.workingDirectory` | `BUG-546` / `BUG-551` / `BUG-552` / `BUG-554`（Client 侧字段/方法漂移，后被 `dsh-client-contracts.spec.mjs` 彻底封死） | Client 侧已经建了 `checks/types/dsh-client-bridge.d.ts` + TS 编译探针，但 **Host 侧消费的 `sessionQuery`、`workingDirectory`、`workspaceRegistry`、`agents`、`sessions`、`webServer`、`deliverables`、`credentials`、`tools/pre-execute` 零类型桥**！`tests/lib/host/host-workspace.spec.mjs` 手写旧 0.2.1 夹具，编译时根本看不见上游改名。同时第一轮点名的 `vendor/dsh/scripts/slot-walk.ts` 与 `dsh --dump-config-schema` 也尚未接入 |
| **盲区 2：Host ↔ Client 跨端联调断层 + 静态假路由 + `fast-check` 仅测单组件** | **`BUG-630`**（`enterSession(mode:'view')` 与 `installSessionLink` 联动误写/误告警）、**`BUG-621`**（`unlinked` 误走 `bind` 跳过回收）、**`BUG-632`**（`openCase` 失败/覆盖漏回收孤儿空白会话）、**`BUG-634`**（损坏案误发 HTTP 400 `/bizsim/projection`）、**`BUG-618/619/620`**（冷缓存设置与 `no-workspace` 状态形状）、**`BUG-622`**（`useCases` 种入漏 `question`）、**`BUG-625/626`**（挂载后延迟水合未刷新）、**`BUG-636`**（`Cases` 主面板误调未挂载的 `sidebarRight.openResource`）、**`BUG-638`**（组件卸载未清草稿）、**`BUG-641`**（模块全局计数跨会话串扰） | `BUG-548` / `BUG-549` / `BUG-563` / `BUG-574` / `BUG-583` / `BUG-584` / `BUG-591` / `BUG-592` / `BUG-593`（整整一串“客户端动作 × 宿主持久化/会话状态”耦合 bug） | `tests/contracts/dsh-whole-client.vitest.ts` 虽然挂载了真 DSH 客户端，但用手写静态 `makeBizSimFetchStub` 伪造 `/bizsim/*`，**从未在内存里直连过真实 `packages/bizsim-pack/src/cockpit/routes.mjs` + `src/host/workspace.mjs` + `src/host/session-link.mjs`**；且 `fast-check` 用例（第 3565–3730 行）只单挂载了 `<Cases>`，没有多会话并发、卸载重挂与乱序水合动作 |
| **盲区 3：`PreToolDecision.info` 错误码、Inspector `Network.*` 与遥测口径差“临门一脚”** | `packages/bizsim-pack/src/hitl/egress.mjs` 22 处拒绝与 `packages/bizsim-pack/src/index.js` 1 处失败关闭拒绝（共 23 处）仍只返回 `{ kind: 'deny', reason }`，未带 `info: { name, code }` | `BUG-582`（详情错误吞噬）、`BUG-586`（PEV 篡改误判）、日志/诊断器靠正则猜拒绝原因 | `vendor/dsh/packages/core/tools/src/contracts.ts`（第 377 行）支持纯对象 `info?: ToolErrorInfo`（零 npm 依赖，严守 `R-003`），写入标准 `tool/result`；同时 `src/host/trace-log.mjs` 尚未弱镜像 `ctx.inspector.publish`，`probes/e2e/inspector-dump.mjs` 连上 CDP 却没读同一通道上的 `Network.*` Host Fetch 记录，`probes/eval/run.mjs` 统计与 `dsh-session-stats` 口径尚未完全对齐 |
| **盲区 4：浏览器几何/A11y/错误可见性缺通用 Oracle + `cdp-harness.mjs` 自身留有 2 处隐患** | **`BUG-628`**（`dock` 撞边）、**`BUG-629`**（`aria-expanded` / active dot / 左翻转）、**`BUG-633`**（390px `openError` 藏进 `display: none` 列表列）、**`BUG-637`**（390px `CaseDocActions` 菜单与 `role="status"` 裁切）、**`BUG-639`**（`WhatIfLab` `<label>` 嵌套交互式 `<button>`） | `BUG-558` / `BUG-570` / `BUG-577` / `BUG-578` / `BUG-595`（窄屏溢出、ID/ARIA 冲突、键盘焦点丢失） | ① `probes/e2e/cdp-harness.mjs` 第 219 行仍在用 `allocateFreePort()`（Chrome 原生支持 `--remote-debugging-port=0`）；② `cdp-harness.mjs` 第 295 行只记 `status >= 500`，漏抓 `BUG-634` 类 HTTP 400 和 404；③ `probes/e2e/dom-replay.mjs` 与 `tests/contracts/cockpit-surface-parity.spec.mjs` 还没有通用“`<label>` 内禁嵌交互控件 / 报错后必须可见 / 暗黑与触控交互 / 极限长短内容翻转”的跨组件 Oracle；也未吸纳 DSH 0.2.2 的 CSS Anchor Positioning 与 `captureStableAria` |
| **盲区 5：第 5 阶多角色回放与故障归因闭环“管铺好了、车没开上去”** | `tests/helpers/snapshot-replay.mjs` 已接好 `childFiles` 参数，但全仓调用为 **0**；`snapshots/session/lead-bsim-init/` 虽已落地单会话 `authored` 工具调用快照（`bash`→`bsim init`），但多角色 `Lead → Subagent` 回放及真模型 `T-027` 仍缺（且 `docs/engineering/testing.md` 第 112 行仍写旧挂账） | `BUG-542..545`（技能/门禁契约偏移）、`BUG-551/552/554/602`（子 Agent 工具卡片与短名 URI）、`BUG-582/586`（过程/轨迹诊断失真） | `snapshots/session/` 目前只有 2 个单会话快照（`lead-short` 与 `lead-bsim-init`），尚无“委派子 Agent（`childFiles`）”的多角色回放场景，`tests/evidence/snapshot-scenarios.e2e.mjs` 也未接入 `childFiles`；`tests/evidence/llm-fault-recovery.e2e.mjs` 测完了 DSH 重试却没继续调用本仓 `diagnoseRun`（`probe:trajectory`）验归因；`tests/lib/evidence/trajectory-diagnose.spec.mjs` 也没有类似 DSH `subagent-diagnostic.expected.e2e.ts` 的冷/断尾子会话夹具 |
| **盲区 6：静态双语防线的“动态枚举前缀 + 英文硬编码”双漏斗** | **`BUG-622`**（`dictionaries-*.mjs` 缺 `hitl.human_review` 词条导致枚举裸露）、**`BUG-635/640`**（硬编码业务术语与“右侧栏”设备方位文案） | `BUG-599` / `BUG-613` / `BUG-614` / `BUG-616`（raw slug / raw enum / 硬编码文案泄漏） | `tests/contracts/cockpit-client.spec.mjs`（第 580–605 行）只检查静态 `tr(t, 'key')`、动态前缀“至少有 1 个键”、以及非 zh 文件禁 CJK——**完全放过已知枚举集里漏掉某个枚举值（`hitl.*`），也完全放过英文硬编码字符串**；第一轮提到的 `vendor/dsh/scripts/verify-client-ui-i18n.ts` AST 扫描尚未落地 |

---

## 三、第二轮收敛：5 块“特别好用、特别通畅、零新依赖”的 DSH 0.2.2 原生借鉴拼图

继续严守铁律：**零新 npm 依赖、零改动 `vendor/dsh`、零污染 `packages/bizsim-pack/` 运行时边界（`R-001` / `R-003`）、保持现有 4 条测试车道不动（`R-052`）**。

只挑下面 5 块“改动小、接入顺滑、每块直接打掉一整串历史逃逸”的能力：

---

### 拼图 1（`checks/types/` + `tests/contracts/`）：对称补齐 Host `.d.ts` 契约桥 + `SlotMap` 漂移扫描 + `--dump-config-schema`

- **解决哪个痛点**：把 Client 侧已经验证极成功的“TypeScript 真编译契约桥”（`checks/types/dsh-client-bridge.d.ts` + `tests/contracts/dsh-client-contracts.spec.mjs`）对称复制到 Host 侧，顺手把第一轮留下的 `SlotMap` 与 `--dump-config-schema` 补齐。
- **直接借用的 DSH 0.2.2 原生件**：
  1. **`vendor/dsh` 已编译 Host `.d.ts` 契约**：`SessionObservation`（`vendor/dsh/packages/session-query/session-query/src/observation.ts`）、`WorkingDirectoryService`、`WorkspaceRegistry`、`AgentRegistry`、`PreToolDecision`（`vendor/dsh/packages/core/tools/src/contracts.ts`）、`WebServer`、`Deliverables`、`Credentials`——直接建一份只读的 Host 契约桥与虚拟编译探针，在 `pnpm test:spec` 里毫秒级编译比对 `packages/bizsim-pack/src/host/` 与 `src/cockpit/` 调用的所有 DSH Host 字段（以后 `observed.projectionValues` 变成 `observed.projections.values` 这种破坏性升级，**改名当天即红灯**，直接灭杀 `BUG-631`）。
  2. **`vendor/dsh/scripts/slot-walk.ts` 思路**：在 `tests/contracts/dsh-client-contracts.spec.mjs` 增加 ~40 行扫描，从 `vendor/dsh/packages/client/**` 读取全部 `declare module '@deepseek-ai/dsh-client-ui-slots'` 的 `SlotMap` 键与 `kind`/`scope`，比对 `packages/bizsim-pack/src/client/registration.mjs` 实际注册的所有 slot，防 DSH 升级改 slot 名或改 scope。
  3. **`dsh --dump-config-schema`（`vendor/dsh/apps/cli/tests/dump-config-schema.expected.e2e.ts`）**：在插件配置安装门禁中对组合好的 profile 跑一次无挂载 `--dump-config-schema`，确认 BizSim 的 `Config` Standard-Schema 与 `cordis.patch.yml` 全部声明块可被上游宿主完整解析，无隐式未知字段或 `!!js` 表达残留。
- **顺滑度**：极高。TypeScript、`vendor/dsh` `.d.ts` 产物全部现成在盘上，只加测试与类型桥文件，生产代码零改动。

---

### 拼图 2（`tests/contracts/` + `tests/helpers/`）：内存直连真实 BizSim Host + `assembled-remote` 有状态 Mock + `SlotTestRuntime` 分流 + 多会话/卸载重挂 `fast-check`

- **解决哪个痛点**：这直接打在 **24 例 0.2.2 逃逸中占了 15 例的头号病灶（盲区 2）**。与其再写几百行各自为政的假 fetch stub，不如在 `tests/contracts/dsh-whole-client.vitest.ts`（及其旁支分拆文件）建立一个**内存直连真实 BizSim Host 的测试桥梁**。
- **直接借用的 DSH 0.2.2 原生件**：
  1. **内存直连真实 `registerCockpitRoutes`（零 TCP、零 Chrome）**：
     - 参考 `vendor/dsh/apps/web/tests/assembled-remote.ts` 的“有状态内存控制器 + `RemoteMock` 联动”模式，在 `tests/helpers/` 写一个约 80 行的内存路由适配器：把真实 `packages/bizsim-pack/src/cockpit/routes.mjs` 注册到桩 `webServer`，把真实 `enterSession`、`installSessionLink` 与临时盘 `runs/case-*` 接进来，再挂给 `TestClient` 期间的 `globalThis.fetch`。
     - **一次跑通全链路**：Client 点 `Cases` → 真实 `/bizsim/cases` 扫盘 → 真实 `/bizsim/session/enter` 调 `enterSession(mode:'view')` → 真实 `installSessionLink` 不误告警、不写 `state.json` → 真实 `/bizsim/projection` 返回投影（损坏案也真实返回错误与归因）。以后再不会出现 `BUG-618/619/620/621/622/630/632/634` 这类“客户端以为宿主这样返回、宿主其实那样返回”的联调脱节。
  2. **用 `SlotTestRuntime.create()` 给 4490 行的 `dsh-whole-client.vitest.ts` 减负分流**：
     - `vendor/dsh/packages/test-support/client-runtime/README.md` 专门区分了 `SlotTestRuntime`（单组件/槽位生命周期、store、卸载清理、10 毫秒级）和 `TestClient.start`（66 插件整端组装）。单组件卸载清草稿（`BUG-638`）、延迟水合刷新（`BUG-625/626`）、按 `sessionId` 隔离（`BUG-641`）放在独立的 `SlotTestRuntime` Vitest 套件里，既真实跑 DSH `SlotRegistry`/`SlotCore`，又防止 `dsh-whole-client.vitest.ts` 继续膨胀成五六千行巨石文件。
  3. **升级 `fast-check` 状态机动作词表（对齐 `vendor/dsh/docs/defensive-patterns/client-components.md` 多实例铁律）**：
     - 在现有 Cases `fast-check` 之外，补一套面向 **Viewer / Settings / Decision 多会话状态机** 的确定性模糊测试：随机交错 `openCase(linked/unlinked/corrupt/并发连点覆盖)`、`switchSession(A ↔ B)`、`unmount & remount(SettingsTab/DecisionView)`、`resolveStaleFetch`、`setLocale(8语)`、`hover`；每步强制断言：跨会话计数零串扰（`BUG-641`）、卸载后重开无残留错误草稿（`BUG-638`）、并发覆盖或进入失败时新空白会话零泄漏（`BUG-632`）、只读查看器永不亮写入口（`BUG-591/612/640`）。
- **顺滑度**：极高。`TestClient`、`SlotTestRuntime`、`RemoteMock`、`fast-check` 全在盘上，且跑在内存中毫秒/秒级完成，不需要启动任何外部进程。

---

### 拼图 3（`packages/bizsim-pack/src/{hitl,host}/` + `probes/e2e/inspector-dump.mjs` + `probes/analyze/dev-incident.mjs`）：结构化错误码 `PreToolDecision.info` + Inspector `Network.*` 与 `dev-incident` 一体排障

- **解决哪个痛点**：打通“Host 拒绝原因结构化 + 活页面现场一站取证”。
- **直接借用的 DSH 0.2.2 原生件**：
  1. **`PreToolDecision.info` 零依赖结构化错误码**（`vendor/dsh/packages/core/tools/src/contracts.ts` 第 377 行 & `vendor/dsh/.agents/skills/dsh-error-handling/SKILL.md`）：
     - 在 `packages/bizsim-pack/src/hitl/egress.mjs`（22 处拒绝）和 `packages/bizsim-pack/src/index.js`（1 处 fail-closed 拒绝）返回 `{ kind: 'deny', reason, info: { name: 'BizSimEgressError', code: '...' } }`（例如 `BIZSIM_ASK_TIMEOUT_UNBOUNDED`、`BIZSIM_PROTECTED_ARTIFACT_WRITE`、`BIZSIM_RESTRICTED_SHELL`、`BIZSIM_WEB_RESEARCH_UNAPPROVED` 等稳定 `UPPER_SNAKE_CASE` 码）。
     - **零依赖合规（`R-003`）**：`ToolExecutionPipeline` 直接识别纯 `{ name, code }` 对象并持久化进 `tool/result`，不需要在生产 `dependencies` 引入 `@deepseek-ai/dsh-error`；同时 `src/host/trace-log.mjs` 和 `src/lib/trajectory-diagnose.mjs` 从此按稳定 `error.code` 归因，彻底摆脱脆弱英文文案正则（也便于在 `dsh-agent-loop-host.spec.mjs` 现有 `dsh-tool-testkit` 用例直接断言 `toolResult.error.code`）。
  2. **`src/host/trace-log.mjs` 4 行弱镜像 `ctx.inspector.publish`**：
     - 在 `emitHostTrace` 末尾安全调用 `ctx?.get?.('inspector')?.publish?.(`bizsim/${topic}`, safe)`（不声明 `inject` 依赖，仅在 `--inspector` dev 模式开启时生效），把 `bizsim:egress` / `bizsim:hitl` / `bizsim:cockpit` / `bizsim:runtime` 决策实时推入 DSH DevTools 时间轴。
  3. **`probes/e2e/inspector-dump.mjs` + `probes/analyze/dev-incident.mjs` 联动增加 `Network.*` Host Fetch 摘要**：
     - 实查 `vendor/dsh/packages/experimental/inspector/src/worker/cdp/session.ts`（第 76 行）和 `network/session.ts`，当前 `inspector-dump.mjs` 打开的那条 `/inspector/devtools/cdp` WebSocket **本来就完整实现了 `Network.enable` / `Network.requestWillBeSent` / `Network.responseReceived` / `Network.loadingFailed` / `Network.getResponseBody`**！
     - 加一个可选开关（如 `--with-network`），用已有 `cdpSessionQuery` 发 `Network.enable` 收拢最近 Host Fetch（脱敏 URL/Header、状态码、耗时、是否被取消/报错，尤其捕捉对 LLM 上游与本地的失败请求），并让 `probes/analyze/dev-incident.mjs` 在检测到 `runtime/gui.state` 且 `--inspector` 开启时可选附带这段只读摘要——以后开发排查活页面卡死或错报，一条命令同时出“锁冲突 + `bizsim-host.jsonl` + Cordis Fiber 树 + Host Fetch 状态”。
- **顺滑度**：极高。全部在已有模块补 20–50 行，零新基础设施。

---

### 拼图 4（`probes/e2e/{dom-replay,cdp-harness}.mjs` + `tests/contracts/cockpit-surface-parity.spec.mjs`）：通用 DOM A11y/可见性 Oracle + 4 阶段面板压测 + 暗黑/触控 + 修复 `cdp-harness` 两处隐患

- **解决哪个痛点**：把 Round 3 连续撞出来的 5 类界面/浏览器逃逸（`BUG-628/629/633/637/639`）与 `cdp-harness.mjs` 自身隐患一次收口，让同类缺陷**建一个新组件之前就被通用规则拦下**。
- **直接借用的 DSH 0.2.2 原生件**：
  1. **两处 `cdp-harness.mjs` 立即排雷**：
     - `probes/e2e/cdp-harness.mjs` 第 219 行把 `allocateFreePort()` 换成 Chrome 原生 `--remote-debugging-port=0`（等待其 stderr 输出 `DevTools listening on ws://127.0.0.1:<port>/...` 或 `DevToolsActivePort`），消灭与 `snapshot-replay.mjs` 同款的端口 TOCTOU（遵循 `vendor/dsh/.agents/skills/dsh-ci-test-reliability/SKILL.md`）；
     - 第 295 行把 `failedRequests` 从 `status >= 500` 扩为抓全部 `status >= 400`（带可控白名单），让探索式探针立刻抓住 `BUG-634` 那类 `/bizsim/projection` 400 与静态资源 404。
  2. **跨组件通用 A11y & 移动端错误可见性 Oracle（`cockpit-surface-parity.spec.mjs` + `dom-replay.mjs`）**：
     - 在 `tests/contracts/cockpit-surface-parity.spec.mjs` 对所有真实夹具 SSR 输出追加两条通用不变量：① **零嵌套交互控件**：`<label>`、`<button>`、`<a>` 内不得嵌套第二个交互要素（`button`/`a`/`input`/`select`/`textarea`），直接灭杀 `BUG-639` 整类；② **ARIA 完整性**：展开/折叠按钮必须带布尔 `aria-expanded`、`role="status"` / `role="alert"` 区域不与按钮文本同位裁切。
     - 在 `probes/e2e/dom-replay.mjs` 增加通用 **`evaluateErrorVisibility`**：凡注入了 error 态（如 `Cases` 的 `openError`、`Settings` 保存失败、`Brief` 读取错误）在 `390x820` 与 `1280x800` 下，错误文本元素必须实际可测高宽且不被 `display: none` 祖先隐藏（灭杀 `BUG-633` 整类）；吸收 `vendor/dsh/apps/web/tests/anchored-panels.e2e.ts` 的 **4 阶段面板压测**（超长内容 / 超短内容 / 贴边翻转 / 390px 约束）与 `vendor/dsh/apps/web/tests/client-plugin-live.e2e.ts` 的 **暗黑主题（`prefers-color-scheme: dark`）+ 触控设备（`hover: none` + `pointer: coarse`，对齐 `vendor/dsh/.agents/skills/dsh-responsive-ui/SKILL.md`）**；并评估复用 `vendor/dsh/apps/web/tests/scaffold.ts` 的 `captureStableAria` 逻辑为关键视图生成语义黄金树。
  3. **用 CSS Anchor Positioning 替代脆弱 JS 弹层坐标计算（中期减法推荐）**：
     - 参照 `vendor/dsh/docs/upgrade-guide/v0.2.2-alpha.2/css-anchored-menus/guide.md`，对 `CaseDocActions` 菜单与 `SessionHeaderChip` 弹层评估迁用 DSH 0.2.2 原生 CSS `anchor-name` / `position-anchor` / `@position-try`，从机制上删掉 `shouldAlignMenuStart` 一类手算宽度估算（直接消除 `BUG-629` / `BUG-637` 产生的根本副本）。
- **顺滑度**：高。不引 Playwright，全部复用已有 Chrome CDP 管道和 React SSR 套件。

---

### 拼图 5（`snapshots/session/` + `tests/evidence/` + `tests/lib/evidence/` + `tests/contracts/`）：打通第 5 阶多角色回放与故障归因闭环 + AST 英文硬编码/枚举闭集守卫

- **解决哪个痛点**：把第一轮“铺好管道但未进真实样本”的第 5 阶回放和故障诊断跑成真闭环，同时堵死 `BUG-622 / 635 / 640` 的双语漏斗。
- **直接借用的 DSH 0.2.2 原生件**：
  1. **补齐第 5 阶多角色回放缺口（`childFiles` + `paceMs` + 子会话契约锁定）**：
     - 现有 `snapshots/session/lead-bsim-init/` 已覆盖单会话 `authored` 工具调用（`bsim init`），真正空缺的是**无 Key Lead → Subagent 多角色协同快照**。补充 1 份 Lead 委派子角色（含子会话 `childFiles`）的回放场景放进 `snapshots/session/`，在 `tests/evidence/` 首次接通 `bootAndReplay` 已建好的 `childFiles` 参数，结合 DSH 0.2.2 `dsh-session-snapshot` 检查子会话 system prompt 与工具 schema 锁定，并用 `paceMs` 覆盖流式状态下进程投影与 `ExpertToolCard` 状态流转（同时后续可顺手刷新 `docs/engineering/testing.md` 第 112 行对 `lead-bsim-init` 的过时“无工具调用”描述，真模型重录仍归 `T-027`）。
  2. **故障重试 → 轨迹诊断端到端闭环 + 冷子会话语料**：
     - 在 `tests/evidence/llm-fault-recovery.e2e.mjs` 结尾顺手调一次本仓 `diagnoseRun`（`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`），验证真实断流重试产生的文件落盘后，诊断器不误报、不漏算、且能把恢复链路和 `bizsim-host.jsonl` 对上号；
     - 在 `tests/lib/evidence/trajectory-diagnose.spec.mjs` 借鉴 `vendor/dsh/apps/cli/tests/profiles/headless/tests/subagent-diagnostic.expected.e2e.ts` 构造“无 descriptor 冷子会话 + 中断断尾子会话”夹具，验证 `diagnoseRun` 正确识别而非误判损坏或漏计子代理成本。
  3. **把静态双语守卫从“只抓中文”升级为“抓英文硬编码 + 枚举闭集”**：
     - 借鉴 `vendor/dsh/scripts/verify-client-ui-i18n.ts` 的 TS AST 遍历器，扩展 `tests/contracts/cockpit-client.spec.mjs`（约 70 行，保持仅用仓内已有 `typescript` 包）：
       - 拦截 `packages/bizsim-pack/src/client/`（排除字典文件）内传递给 `aria-label`、`title`、`placeholder`、`label` 等文本属性及可见文案变量的自然语言英文字符串（带精准白名单，永久拦截 `BUG-635/640` 类硬编码英语文案）；
       - 把动态 `tr(t, 'hitl.' + ...)`、`tr(t, 'phase.' + ...)`、`tr(t, 'recommendation.' + ...)` 与已知后端枚举闭集做全覆盖比对（不是只查“至少有一个键”），以后再多出 `human_review` 这种新枚举（`BUG-622`）毫秒级红灯点名！
     - 顺便在 `probes/eval/run.mjs`（与 `probes/eval/stats.mjs`）核对 `vendor/dsh/packages/session/session-stats/README.md` 的 `step/end` / `ttftMs` / `decodeMs` 口径对齐，让 L3.5 评测指标与 DSH 0.2.2 Statistics 面板口径完全一致。

---

## 四、一页总览：第二轮落地坐标对照表（按 ROI 排序）

| 优先级 | 落地目录 | 动作核心 | 借用 DSH 0.2.2 原生件 | 灭杀的历史逃逸 | 预计增量成本 |
|---|---|---|---|---|---|
| **P0** | `checks/types/` + `tests/contracts/` | Host 侧 `.d.ts` 契约桥 + `SlotMap` 漂移扫描 + `--dump-config-schema` | `SessionObservation` / `PreToolDecision` 等编译 `.d.ts`、`slot-walk.ts`、`dsh --dump-config-schema` | `BUG-631` 及一切 DSH 升级 Host/Slot 签名漂移 | 极低（~150 行类型/测试，零改业务代码） |
| **P0** | `tests/contracts/` + `tests/helpers/` | 内存直连真实 `registerCockpitRoutes` + `SlotTestRuntime` 分流 + 多会话/卸载 `fast-check` | `assembled-remote.ts` 模式、`TestClient`、`SlotTestRuntime.create()`、`fast-check` | `BUG-618..626 / 630 / 632 / 634 / 636 / 638 / 641` 及 0.2.1 `BUG-548..593` | 中低（~300 行，跑在内存毫秒级） |
| **P0** | `probes/e2e/cdp-harness.mjs` + `dom-replay.mjs` + `tests/contracts/cockpit-surface-parity.spec.mjs` | 修 `allocateFreePort()` 与 `>=400`；通用 `<label>` 禁嵌/错误可见性 Oracle + 4 阶段翻转 + 暗黑/触控 | `anchored-panels.e2e.ts`、`client-plugin-live.e2e.ts`、`dsh-responsive-ui`、`--remote-debugging-port=0` | `BUG-628/629/633/637/639` + `BUG-558/570/577/578/595` | 低（~180 行） |
| **P1** | `packages/bizsim-pack/src/{hitl,host}/` + `probes/e2e/inspector-dump.mjs` + `probes/analyze/dev-incident.mjs` | `egress.mjs`/`index.js` 23 处拒权附带 `info: { name, code }` + `ctx.inspector.publish` 镜像 + `Network.*` 摘要联动 | `PreToolDecision.info`、`dsh-error-handling`、Inspector `Network.*` CDP 域 | `BUG-582/586` 文本正则脆弱归因 + 活页排障最后一公里 | 低（~150 行） |
| **P1** | `snapshots/session/` + `tests/evidence/` + `tests/lib/evidence/` + `tests/contracts/cockpit-client.spec.mjs` | 第 5 阶 Lead→Subagent 多角色 `childFiles` + `paceMs` 快照；断流→`diagnoseRun` 闭环；AST 英文硬编码 & 枚举闭集守卫 | `dsh-llm-replay`（`childFiles`/`paceMs`）、`subagent-diagnostic.expected.e2e.ts`、`verify-client-ui-i18n.ts` | 第 5 阶多角色回放空白、`BUG-622/635/640`、`BUG-542..545/551/552/554/602` | 中（~250 行） |
| **P2** | `packages/bizsim-pack/src/client/` + `probes/eval/` | 用 CSS Anchor Positioning 替代手算菜单偏移；L3.5 `probes/eval/` 指标对齐 `sessionStats` 与隔离态 `SessionTelemetrySink` 评估 | `css-anchored-menus` 指南、`dsh-session-stats`、`SessionTelemetrySink` | 根除弹层位置估算副本（`BUG-629/637`）、评测口径零分叉 | 按需渐进 |

---

## 五、第二轮克制边界（明确不借 / 严禁引入）

1. **绝不引入 Playwright**：盘上无 Playwright 依赖，继续保持零重依赖原生 Chrome CDP（`ws`），只吸收 DSH E2E 用例里的纯 DOM / CSS / 语义断言与时钟钉死思路。
2. **不搬运 DSH `apps/web/tests/scaffold.ts`（1800 行）进 `pnpm test`**：无浏览器的“66 插件客户端 × 真实 BizSim 宿主”联调直接走**拼图 2 的内存路由直连**，跑一次只需不到 1 秒，性价比远胜在 CI 里拉起全套 Web 服务器 + Chrome。
3. **生产包继续严守 `R-003` 与 `R-006`**：不引入 `@deepseek-ai/dsh-error` 运行时包（用纯 `{ name, code }` 对象完美对接 `ToolExecutionPipeline`）；绝不向 DSH session log 写自定义 `SessionEvent`；绝不在生产包注册 `ctx.sessionTelemetry`（Cordis 单例）；绝不向模型暴露 `dsh-tool-session-query`。
4. **不将 `dsh-whole-client.vitest.ts` 无限堆肥**：凡属单组件、单槽位行为（卸载清理、订阅水合、受控交互），优先用 `SlotTestRuntime.create()` 独立成小套件，让 `dsh-whole-client.vitest.ts` 专注跨插件整端接线与全局不变量。
5. **不搬 DSH 200+ 包 monorepo 治理套件**：继续不迁 `node:test` 主跑器、不搬 `benchmarks/`、不搬 100% 覆盖率全量门禁，一切只对症灭杀本仓真实逃逸家族。

---

## 六、待人拍板后的参考落卡切法（当前仅停留研究区，不建卡、不改代码）

若 Owner 批准推进第二轮，建议按低风险高收益原则拆为 **3 张小粒度 Issue（遵守 `R-049`）**：

1. **Issue 1（契约桥与内存全链路防线 — P0）**：落地拼图 1（Host `.d.ts` 契约桥 + `SlotMap` 校验 + `--dump-config-schema`）与拼图 2（内存直连真实 `registerCockpitRoutes` + `SlotTestRuntime` 分流 + 多会话/卸载 `fast-check`），集中灭杀 `BUG-618..626 / 630 / 631 / 632 / 634 / 636 / 638 / 641` 整片家族。
2. **Issue 2（错误码、Inspector Fetch 联动与浏览器几何/A11y 升级 — P0/P1）**：落地拼图 3（`PreToolDecision.info` 23 处错误码 + `ctx.inspector.publish` + `inspector-dump`/`dev-incident` 联动 `Network.*`）与拼图 4（`cdp-harness` 原子端口与 4xx 拦截 + `dom-replay` / `cockpit-surface-parity` 通用交互嵌套、错误可见性、4 阶段翻转与暗黑/触控）。
3. **Issue 3（第 5 阶多角色回放闭环与 AST 英文/枚举闭集守卫 — P1）**：落地拼图 5（首个 Lead→Subagent 多角色委派快照 + `childFiles`/`paceMs` + 断流→`diagnoseRun` 闭环 + 冷子会话语料 + AST 英文硬编码/动态枚举全覆盖）。
