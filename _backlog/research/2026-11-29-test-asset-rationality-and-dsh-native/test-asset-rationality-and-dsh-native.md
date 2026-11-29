---
topic: test-asset-rationality-and-dsh-native
intent: 主分析（活文档）：以 owner 视角逐项质疑全仓测试资产的合理性，基于实证试探给出 vendor/dsh 7 件原生测试工具箱的取舍矩阵、对初版审计的 4 项纠偏，以及供拍板的架构选项与落地路线。
---

# 测试资产合理性审计与 DSH 原生测试工具复用研究

> **基准**：`HEAD b3ade2c0`（`vendor/dsh` `0.2.1-rc.5`）· 上游历史研究：[2026-11-13-dsh-test-strategy](../../_archive/research/2026-11-13-dsh-test-strategy/README.md)、[2026-11-13-test-asset-fence](../../_archive/research/2026-11-13-test-asset-fence/README.md)、[2026-11-23-preventive-coding-and-detection](../../_archive/research/2026-11-23-preventive-coding-and-detection/README.md)。
> **实证底座**：所有耗时、导入结果、报错栈与代码定位见同期时点记录 [2026-11-29-dsh-toolkit-and-asset-probes.md](2026-11-29-dsh-toolkit-and-asset-probes.md)。

---

## 0. 核心判断（Owner 视角先给结论）

1. **不能拿「E2E 慢」一刀切**：经实证拆解，仓库里「重但完全合理、绝不该砍」的资产（如 `recorded-turn-replay.e2e.mjs` 19.9s 真 host 回放、`pack-install.entry.mjs` 3.6s 真 tarball 安装、`dom-replay.mjs` 6.2s 无模型真 DOM 几何）与「真不合理的算力浪费」（拿 110+ 次子进程跑纯 flag schema、每次测试拉 6 次子进程只为测进程内 `runGate`、CI 对全量 206 套件跑两遍 c8）必须严格区分。
2. **DSH 原生测试工具箱远比我们此前以为的更易复用**：`vendor/dsh/packages/test-support/` 7 件套中，**6 件可在纯 Node 22（零 Vitest）下直接 `import` 并毫秒级运行**（其中 `dsh-agent-loop-testkit` 108ms 拉起真 `AgentLoop` + `Session` + `SystemPromptRegistry`，零外部依赖）；唯有 `dsh-client-test-runtime` 因同时混用预构建 `vendor/dsh/packages/client/ui-renderer/lib/client.js` 与源码 `vendor/dsh/packages/client/ui-renderer/src/client/scoped-slots.tsx` 造成双 `SlotRendererContext` 单例，需要 Vite/Vitest 的 `vite-tsconfig-paths` 统一解析。
3. **两项核心 Spike 全部实测跑通，架构路径已彻底明朗（详见 [2026-11-29-dsh-spikes-and-owner-plan.md](2026-11-29-dsh-spikes-and-owner-plan.md)）**：
   - **客户端整机真运行时（Spike 1 已证真）**：直接复用 `vendor/dsh/node_modules/.bin/vitest` + `TestClient.start` + `RemoteMock`（零修改 `vendor/dsh`、零装新包），**4.42 秒**即可在 jsdom 中整机拉起 **66 个真实 DSH Web 插件 + BizSim 客户端**，真实渲染 `BizSim`/`Cases`、`mock.assertNoUnmatched()` 零未声明调用、`dispose()` 零泄漏。应作为**独立的极窄整机集成轨道**纳入工程闭环，不再靠手写假 `ctx` 硬撑。
   - **宿主真实 `AgentLoop` 联调（Spike 2 已证真）**：纯 Node 22 下 `dsh-agent-loop-testkit` + `dsh-loader-smoke` (`runFixtureTurn`) + BizSim 真实 `src/index.js` 仅 **197 毫秒**跑通完整 2 步轮次（`web_search` 命中真实 `tools/pre-execute` → 被 `webEgressDecision` 拦截 → 拒绝消息回流第 2 步 → 真实 `bizsim-host.jsonl` 落盘 `egress.deny`，比 TCP 整机回放快 **100 倍**），直接放进现有 `spec` lane 即可补齐 `src/hitl/`、`src/host/` 零变异盲区。

---

## 1. 全仓测试资产合理性逐项质询（保留 vs 改造）

### 1.1 四条 Lane 现状与算力倒挂

| Lane | 文件数 | 代码行 | 用例数 | 累计 CPU 耗时 | 占比 | 合理性判定 |
|---|---:|---:|---:|---:|---:|---|
| `spec` | 95 | 22,493 | 860 | 94.85s | 17.4% | 主体健康；3 个热点需治（2 个 10s 语料库反复建夹具、6 处裸 `setTimeout` 共 3.51s、12 个假 React 套件） |
| `e2e` | 55 | 11,512 | 537 | **408.88s** | **75.2%** | **明显失衡**：大量纯参数表校验与库函数 `runGate` 被套了反复 spawn 的壳 |
| `checks` | 55 | 8,637 | 472 | 36.60s | 6.7% | 健康；仅 `static-shapes.test.mjs` 单文件占 13.69s（重复起 tsc） |
| `entry` | 1 | 48 | 1 | 3.59s | 0.7% | **典范**：1 个真 tarball 安装入口，精炼克制 |

### 1.2 反问初版审计：4 项重要自我纠偏

| 初版直觉判断 | 实证试探后的纠偏结论 | 证据锚点 |
|---|---|---|
| 「把 `test:coverage:client` 缩成 `--lane spec` 以省 75s」 | **原方案有坑，存在更优解**。`checks/test/run.mjs` 明确禁止 `--lane spec --coverage`（覆盖率必须评判全量语料）。真实根因是 `COVERAGE` 把 `--test-coverage-branches=85.5` 写死在 Node CLI 参数里才被迫把 206 套件跑两遍；改为**单次全量采集 `lcov.info` + `checks/verify/coverage.mjs` 分别验 host（85.5%）与 client（66%）**，零覆盖损失且同样省 ~97s！ | [run.mjs](../../../checks/test/run.mjs#L36-L55)、[coverage.mjs](../../../checks/verify/coverage.mjs#L23-L27) |
| 「`commands-errors.e2e.mjs`（31.1s）和 `command-arity.e2e.mjs`（8.8s）不该测」 | **测的东西极有价值（含 `M15`、越权 symlink、destructive 隔离），错的是执行方式**。`cli.mjs` 早已导出 `export async function main(raw)`，只有 L74–80（`isDirectEntry()` 转 `exitCode=2` + `stderr`）需要真实子进程；110+ 个 flag/arity 矩阵格通过进程内 `await main(argv)` 跑只需 ~30ms，保留 2–3 条子进程冒烟即可保住全部真实入口信号。 | [cli.mjs](../../../packages/bizsim-pack/scripts/bsim/cli.mjs#L36-L81)、[commands-errors.e2e.mjs](../../../tests/cli/commands-errors.e2e.mjs#L310-L381) |
| 「`recorded-turn-replay.e2e.mjs`（19.9s）太慢应该砍掉」 | **不能砍——这是全仓极少数跑通真实 DSH Web host + live pack + `dsh-llm-replay` + 负控（`mountReplay: false` 必红）的不可替代入口**。正确做法是保留这 1 条（可用 `dsh-loader-smoke` 替换 120 行手写进程管理），未来新增多轮/HITL/trace/preset 行为测试一律降级到进程内 `dsh-agent-loop-testkit` + `dsh-llm-replay`（~150ms）。 | [recorded-turn-replay.e2e.mjs](../../../tests/evidence/recorded-turn-replay.e2e.mjs#L76-L120) |
| 「8,484 行 `hooksRuntime` 假 React 套件都该重写」 | **重写 ROI 极低**。它们目前全绿、跑得快、仍兜住大量数据流回归。应**冻结增量**（新 UI 测试一律走真实 React 18 + DSH 真运行时），仅拆分 3,160 行巨型单文件 `cockpit-client.spec.mjs`，并先拍板路线 A vs 路线 B。 | [client-hooks.mjs](../../../tests/helpers/client-hooks.mjs)、[cockpit-client.spec.mjs](../../../tests/contracts/cockpit-client.spec.mjs) |

### 1.3 确认站得住脚的 5 类真实不合理资产

1. **覆盖率账本已断链（P0）**：[coverage-baseline.json](../../../checks/quality/coverage-baseline.json) 自 `d733fe82` 起滞后 75 个提交，当前 `pnpm test:coverage`（host 9 错）与 `pnpm test:coverage:client`（client 8 错）在 CI 必红（尽管主机分支覆盖 86.31% > 85.5%、客户端 78.51% > 66%）。
2. **库级 `runGate` 套壳重复 6 次 spawn（P0）**：`candidate-plan.e2e.mjs`（13.05s）、`iteration-binding.e2e.mjs`（12.68s）、`failure-rerun.e2e.mjs`（10.94s）、`research.e2e.mjs`（10.84s）、`human-control.e2e.mjs`（8.72s）每条用例重复 `initViaCli` + `advanceViaCli` 6 个子进程，却只测进程内 `runGate()`；复用 `advance.mjs` 的模板克隆可直接省掉 ~60s CPU 时间。
3. **14 处裸 `setTimeout` 竞态地雷（P1）**：尤其 [cockpit-settings-client.spec.mjs](../../../tests/contracts/cockpit-settings-client.spec.mjs#L354-L697) 含 6 处 `320–650ms` 裸 sleep（累计 3.51s 纯空等），同类代码已在并发全跑时实锤触发过 1869/1870 偶发失败（已在 `b3ade2c0` 修复 1 处）。应改用 Node 22 原生 `t.mock.timers.enable()` 或事件 Promise。
4. **变异体分布严重偏科（P1）**：47 个变异体中 29 个（61.7%）扎堆 `src/lib/`，而 `src/hitl/`（0 个）、`src/host/`（1 个 / 1,391 行）、`scripts/bsim/`（1 个 / 2,959 行）、`src/cockpit/projection.mjs + studio.mjs`（0 个 / 711 行）、`src/lib/trajectory-diagnose.mjs`（0 个 / 758 行，分支覆盖仅 62.75%）几乎裸奔。
5. **`probes/` 8 个 Chrome 探针重叠 + `dom-replay.mjs` 串行起 3 次 Chrome（P2）**：4/8 浏览器探针缺少 `pageerror`/SSE 绊线，3/8 含 800–4000ms 裸 sleep；CI 必跑的 [dom-replay.mjs](../../../probes/e2e/dom-replay.mjs) 串行拉 3 次 Chrome，在 macOS 已有一次 `Teardown watchdog expired` 偶发抖动记录。

---

## 2. `vendor/dsh` 全部 7 件原生测试工具箱的实证取舍矩阵

所有结论均基于 2026-11-29 在本仓真实 Node 22 下的直接导入与启动试探（详单见 [2026-11-29-dsh-toolkit-and-asset-probes.md](2026-11-29-dsh-toolkit-and-asset-probes.md)）：

| # | DSH 原生工具包 | 纯 Node 22 可直跑？ | 核心能力与真实接缝 | BizSim 契合度 | 建议策略 |
|---|---|---|---|---|---|
| 1 | **`@deepseek-ai/dsh-agent-loop-testkit`** | ✅ 直接 `import`（0 外部依赖，**108ms** 拉起真 `AgentLoop` + `Session` + `SystemPromptRegistry`） | 挂载生产 `AgentLoop`、持久化 `Session`、工具/提示词注册表与可控 `Inbox` | **极高** | **优先引入**：用于进程内毫秒级测试 `src/hitl/egress.mjs`、`src/host/trace-log.mjs`、preset/skill 工具面装配，补齐 0-mutant 盲区 |
| 2 | **`@deepseek-ai/dsh-llm-replay`** | ✅ 直接 `import`（无 Vitest） | 回放已记录 `session.v4.jsonl` 模型流，`assertConsumed()` 防脚本未耗尽 | **极高** | **已用 + 深化**：保留 1 条全栈回放，新增进程内组合（`agent-loop-testkit` + `installLlmReplay`），把多轮协议测试从 20s 压到 ~150ms |
| 3 | **`@deepseek-ai/dsh-session-snapshot`** | ✅ 直接 `import` | DSH 官方 `v4` session 快照断言、`formatSystemPromptSnapshot`、`formatToolSchemasSnapshot`、`headerChangeCount` | **高** | **按需引入**：对齐 `recorded-turn` 与模型可见面快照断言，减少手写 session 解析与宿主格式漂移 |
| 4 | **`@deepseek-ai/dsh-loader-smoke`** | ✅ 直接 `import`（依赖 `execa`、`tsx`） | 隔离 temp home/cwd 子进程启动真实 Loader 组合（`runLoaderSmoke`）或进程内驱动根 agent（`runFixtureTurn`） | **中高** | **重构复用**：逐步替换 `recorded-turn-replay.e2e.mjs` 里 120 行手写 `spawn`/`waitForToken`/`SIGTERM` 样板 |
| 5 | **`@deepseek-ai/dsh-llm-mock-server`** | ✅ 直接 `import`（0 外部依赖，~50ms 启动） | 脚本化 Messages/SSE 提供方故障（`partial_disconnect`/`stall`/`rate_limit`/带种子 `random`） | **低（边界外）** | **克制勿滥用**：LLM 流重试是 DSH 宿主职责，BizSim 不应重复测宿主适配器；**仅**在测试 `trajectory-diagnose.mjs` / `trace-log.mjs` 如何诊断中断轮次时选用 |
| 6 | **`@deepseek-ai/dsh-remote-mock`** | ✅ 直接 `import`（仅依赖 `@vitest/spy`，无 Vitest runner 也能跑） | 具名端点 Typert Remote mock + 受控流（`openStream`/`drained`）+ 收尾 `assertNoUnmatched()` | **条件依赖** | 实测 `packages/bizsim-pack/src/client/` **调用 `ctx.remote` 为 0 次**（全走 `/bizsim/*` HTTP）。仅当采用路线 B 启动整机 `TestClient.start`（供 DSH 自身 `ui-workspace`/`ui-session` 消费）时才需要 |
| 7 | **`@deepseek-ai/dsh-client-test-runtime`**（`SlotTestRuntime` / `TestClient`） | ⚠️ 需 Vite/Vitest（实测纯 Node+tsx 因混用预构建 `lib/client.js` 与未构建 `.tsx` 源码导致双 `SlotRendererContext` 单例，渲染出空 root） | `SlotTestRuntime` 局部槽位测试台；`TestClient.start` + `bundleRoster` + `webApp` 零浏览器跑完整 Web 客户端 roster | **高但有架构门槛** | **核心拍板项（路线 A vs 路线 B）**，见 §3 |

> **附：已跑通的「第 8 件武器」——直接消费 DSH 预构建生产包**：
> [dsh-plugin-lifecycle.spec.mjs](../../../tests/contracts/dsh-plugin-lifecycle.spec.mjs)（675ms 真 `SlotRegistry` + `SlotCore` 折叠恢复 + HMR `dispose()`）与 [dsh-bundle-composition.spec.mjs](../../../tests/contracts/dsh-bundle-composition.spec.mjs)（97ms 真 `cordis-plugin-include` + `entryListSchema`）已经证明：无需 Vitest 也能消费 DSH 核心生产运行时。

---

## 3. Owner 最终架构拍板：三层 DSH 原生证据金字塔

经过 4 项实证 Spike 后，不再存在「要不要二选一」的模糊地带——最优解是**主干保持单 Runner（`node --test`），外加 1 条极窄的整机客户端集成轨（复用 `vendor/dsh` 现成 Vitest）**：

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ L3 极薄真浏览器几何 & 真入口（CI 2 条，共 ~6s）                            │
│  • dom-replay.mjs（合并单次 Chrome ~2.5s：真实像素溢出 + pageerror 绊线）  │
│  • pack-install.entry.mjs（3.6s：真实 tarball 安装）+ 1 条 full-host 回放 │
├─────────────────────────────────────────────────────────────────────────┤
│ L2 DSH 原生整机/宿主真运行时层（零浏览器、零后端、毫秒~4秒级）               │
│  • 客户端整机：Vitest + TestClient.start + RemoteMock（4.4s 跑 66 真插件） │
│  • 宿主 AgentLoop：node --test + agent-loop-testkit + runFixtureTurn     │
│    （~200ms 跑真实 tools/pre-execute、HITL、receipts、bizsim-host.jsonl） │
│  • 包组合/生命周期：dsh-bundle-composition + dsh-plugin-lifecycle (0.8s) │
├─────────────────────────────────────────────────────────────────────────┤
│ L1 极速确定性契约与变异基线（node --test spec + 精简 CLI e2e + 55+ 变异体） │
│  • 纯逻辑/文法/路由对抗/cli main() 矩阵；旧 12 个 hooksRuntime 冻结增量    │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Owner 分期落地路线图（4 张高内聚 Issue 卡，按 ROI 严格排序）

| 顺位 | 建议立项卡（slug） | 范围与核心交付 | 实测预期收益 |
|---|---|---|---|
| **1** | `test-coverage-single-pass-and-timer-hygiene` | ① `checks/test/run.mjs` 改为**单次全量覆盖率采集 + 双作用域（host 85.5% / client 66%）门禁**；② 补齐本分支高风险未覆盖分支并刷新 `coverage-baseline.json` 让 CI 转绿；③ 清除 `cockpit-settings-client.spec.mjs` 等 6+ 处裸 `setTimeout` | **立即修红 CI**；单次 CI 省 **~97s**；消灭全部已知裸 sleep 抖动源 |
| **2** | `dsh-agent-loop-host-harness-and-mutant-blindspots` | ① 用 `dsh-agent-loop-testkit` + `runFixtureTurn` 在 `tests/lib/host/` 建 `dsh-agent-loop-host.spec.mjs`（~200ms 覆盖真实 `src/index.js` 全钩子）；② 补齐 `src/hitl/`、`src/host/`、`src/cockpit/projection+studio`、`scripts/bsim/doctor`、`trajectory-diagnose` 的 6–8 个定向变异体 | **封堵全仓 5 大零变异盲区**；宿主层测试速度较全栈回放快 **100×** |
| **3** | `dsh-whole-client-test-harness` | ① 在 `checks/test/` 落 1 份极简 `whole-client.vitest.mjs`（复用 `vendor/dsh` 现成 Vitest，零新依赖）+ 1 个整机测试套件（`TestClient.start` + `RemoteMock` 验证 66 插件挂载、`Cases` 交互、真实 `sidebarRight`/`uiWorkspace`/`locale` 联动、4 项禁用 Chrome 缺席、HMR `dispose()` 零泄漏）；② 接入 CI 与 `dom-replay.mjs` 单次 Chrome 合并 + `dsh-page.mjs` `pageerror` 绊线 | **4.4s 零浏览器真整机回归防线**；macOS Chrome 抖动面降为 1/3；客户端跨插件集成不再靠手写假 `ctx` |
| **4** | `e2e-demotion-and-fixture-cloning` | ① `command-arity` + `commands-errors` 的 110+ 矩阵通过 `cli.mjs` `main(raw)` 降级到 `.spec.mjs`（留 2–3 条子进程入口冒烟）；② `candidate-plan` / `iteration-binding` / `research` / `failure-rerun` / `human-control` 接入 `advance.mjs` 模板克隆；③ `grammar-corpus.spec.mjs` 缓存 `baseline(gate)` | 全量 `pnpm test` CPU 再降 **~95s**（wall 从 67.5s 压至 **~40s**），`pnpm test:spec` 压至 **~10s** |

---

## 5. 定性状态与下一步

所有技术假设已通过 4 项实证 Spike 闭环（零未验证猜测）。待你确认上述 4 张卡的排序与边界后，即可将本研究题标记为 `已定性`（`pnpm backlog:move 2026-11-29-test-asset-rationality-and-dsh-native --status 已定性`），并按 **Card 1 → Card 2 → Card 3 → Card 4** 逐卡立项推进落地。
