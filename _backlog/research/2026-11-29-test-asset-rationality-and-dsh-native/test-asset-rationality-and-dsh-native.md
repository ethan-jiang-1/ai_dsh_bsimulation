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
3. **客户端真运行时的真正岔路口（二选一待拍板）**：
   - **路线 A（继续单 runner `node --test`）**：沿用已落地的 DSH 预构建 `SlotRegistry` + `SlotCore` + `cordis-plugin-include` + React 18 + `jsdom`（零 Vitest、零第二套 runner），冻结 12 个旧 `hooksRuntime` 假 React 套件增量。
   - **路线 B（增设极薄的 Vitest `whole-client` 轨道）**：复用 `vendor/dsh` 现成的 `vitest` + `dsh-client-test-runtime` (`TestClient.start`) + `dsh-remote-mock`，直接把 `dsh-base` + `dsh-web-app` + `bizsim-pack/cordis.patch.yml` + `client/client.js` 整机在 jsdom 里秒级拉起，真测试 `ui-workspace` + `ui-sidebar-right` + `locale` + BizSim 跨插件协作，彻底替代手写假 `ctx`。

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

## 3. 核心架构抉择：客户端真运行时选「路线 A」还是「路线 B」？

| 维度 | 路线 A：单 Runner (`node --test`) + DSH 预构建运行时 | 路线 B：双 Runner（主干 `node --test` + 独立窄轨 Vitest `whole-client`） |
|---|---|---|
| **能覆盖的真实 DSH 接缝** | 真 `SlotRegistry`、真 `SlotCore` 折叠恢复、真 Cordis HMR `dispose()`、真 `cordis-plugin-include` 组合、真 React 18 + `jsdom` | 路线 A 全部能力 **+ 整机真 `ui-workspace` + 真 `ui-sidebar-right` + 真 `ui-session` + 真 `locale` + BizSim 联合装配**（用 `TestClient.start` + `RemoteMock` 彻底替代手写假 `ctx`） |
| **工程复杂度与维护成本** | **极低**：零新配置文件，零 `devDependencies` 膨胀，沿用统一 `checks/test/run.mjs` 与 `coverage.mjs` | **中等**：需新增一份 `vitest.client.config.ts`（复刻 `vendor/dsh` 的 `vite-tsconfig-paths`），根 `devDependencies` 需加 `@deepseek-ai/dsh-client-test-runtime` / `dsh-web-app` / `dsh-base` / `vitest`，且需在 `lanes.mjs` 注册或独立门禁 |
| **抓错增量** | 抓槽位契约、HMR 泄漏、bundle patch 漂移、图表/样式逻辑；但 `sidebarRight.openTab` / `uiWorkspace.openSession` / `locale` 协作仍靠轻量桩 | 能零浏览器秒级抓到「DSH 升级改动 `sidebarRight` 生命周期或 `uiWorkspace` 行为导致 BizSim 侧栏/案件页断链」的跨插件真回归（类似此前 `sidebarRight` adopt 竞态） |
| **推荐时机** | **当下主干默认（保持简洁）** | **值得做一个有界 1 文件试点（spike）验证真实成本**：如果 1 份极简 `vitest.client.config.ts` + 1 个 `whole-client.client.spec.ts` 能在 ~3s 内跑通整机装配且不污染 `node --test` 覆盖率链，就非常值得保留为客户端集成层！ |

---

## 4. 建议落地顺序（定性后拆成 3 张有界 Issue 卡）

1. **Card 1（立即修红 + CI 提速）**：
   - 将 `checks/test/run.mjs` 改为**单次全量覆盖率采集 + 双作用域（host/client）门禁**，省 ~97s CI 时间；
   - 补齐本分支高风险未覆盖分支并刷新 `checks/quality/coverage-baseline.json`；
   - 消灭 `cockpit-settings-client.spec.mjs` 等 6+ 处裸 `setTimeout`（改用 `t.mock.timers` / 事件 Promise）。
2. **Card 2（E2E 降级瘦身 + 宿主 DSH 原生武装）**：
   - `command-arity` / `commands-errors` 的 110+ 矩阵通过 `cli.mjs` 导出的 `main(raw)` 降级到 `.spec.mjs`（保留 2–3 条子进程入口冒烟）；
   - `candidate-plan` / `iteration-binding` / `research` / `failure-rerun` / `human-control` 接入 `advance.mjs` 模板克隆，`grammar-corpus.spec.mjs` 缓存 `baseline(gate)`；
   - 引入 **`dsh-agent-loop-testkit` + `dsh-llm-replay`** 进程内测试台与 **`dsh-session-snapshot`**，并补齐 `src/hitl/`、`src/host/`、`src/cockpit/projection+studio`、`scripts/bsim/`、`trajectory-diagnose` 的 6–8 个高价值变异体。
3. **Card 3（客户端整机真运行时试点 + 探针收敛）**：
   - 做一次有界 Spike：实测路线 B（1 份 `vitest.client.config.ts` + 1 个基于 `TestClient.start` + `RemoteMock` 的 BizSim 整机装配测试）的启动速度与维护代价，再决定留路线 A 还是纳入路线 B；
   - 将 `dom-replay.mjs` 3 次 Chrome 合并为单次启动以消除 macOS teardown 抖动；给 `dsh-page.mjs` 补齐 `pageerror`/SSE 绊线并收敛重叠的 `probes/e2e/` 脚本。

---

## 5. 待 Owner 拍板的开放问题

1. **路线 A vs 路线 B（客户端整机测试）**：是否愿意给 `TestClient.start` + `dsh-remote-mock` 批一个有界 Spike（只加 1 个独立配置 + 1 个试点用例验证收益与 CI 成本），还是明确坚持全仓单 Runner（`node --test`）？
2. **Card 1–3 的立项与优先级**：本研究是否现在定性（`已定性`）并直接派生上述 3 张（或合并为 2 张）`_backlog/issues/` 卡进入落地，还是先针对某一项继续深挖试探？
