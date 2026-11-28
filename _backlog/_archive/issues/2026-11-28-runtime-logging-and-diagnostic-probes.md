---
status: 已结
opened: 2026-11-28
type: Task
review: agent
reviewed: 2026-11-28
reviewer: subagent:1e670898-d956-4b5e-a08b-7f2c08c5f542
review_note: AC1: tests/lib/host/host-trace-log.spec.mjs (egress/HITL/Cockpit/receipt/session-link/tools-result PASS); AC2: tests/lib/host/host-trace-log.spec.mjs (redaction/rotation/fail-soft PASS); AC3: tests/lib/evidence/trajectory-diagnose.spec.mjs (single-bucket/ZIP/smells/projection-drift/host-window PASS) + probes/analyze/trajectory.mjs live sighting; AC4: docs/engineering/dev-environment.md + probes/README.md + full verify/test PASS
---

# Issue: 继承 DSH 原生能力补齐运行态留痕、多角色推演诊断探针与排障手册

## 问题与期望结果

2026-11-28 对一场真实多代理商业推演（`case-overseas-expansion`，1 个 Lead 会话含 1489 个事件 / 229 steps + 9 个子代理会话：`analyst`×3、`critic`×1、`panelist`×3、`validator`×2）做全轨迹复盘时，一次性挖出 10 个系统缺陷（已归档 [BUG-311](../bugs/BUG-311-cockpit-closed-phase-blocked-by-past-check-fail.md)–[BUG-320](../bugs/BUG-320-scaffold-missing-schemas-and-panel-zh-gate-friction.md)）。复盘过程暴露出三类问题：

1. **不知如何高效利用 DSH 原生排障栈**：`vendor/dsh` 已经默认挂载了 `ctx.sessionQuery`（多代理谱系与精确事件读）、`/export`（整棵会话树 ZIP 导出）、`sessionStats` / `ctx.sessionProjections`（分步耗时/TTFT/Decode 统计与持久化缓存）、`ui-trajectory`（时间轴视图）、`ctx.logger`（内置 1000 条环形缓冲与 `exporter`）、`repeat-tool-reminder`（循环提醒），以及可选的 `session-inspector` / `inspector`，但本仓缺少面向开发者与代理的**统一排障利用路径**，遇到问题时容易退回临时写解压脚本。
2. **运行状态中关键决策与异常轨迹留痕不足**：[src/index.js](../../packages/bizsim-pack/src/index.js) 中的 `tools/pre-execute`（[egress.mjs](../../packages/bizsim-pack/src/hitl/egress.mjs) 拦截）、`user-questions/request`（[answers.mjs](../../packages/bizsim-pack/src/hitl/answers.mjs)）、[receipts.mjs](../../packages/bizsim-pack/src/host/receipts.mjs) 回执降级，以及 [routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs) 的 `/bizsim/*` 4xx/5xx 拒绝几乎零持久化留痕，未统一接入 Cordis `ctx.logger` 与 `ctx.logger.exporter()` 滚动落盘。
3. **缺少跨多代理树的 BizSim 专属诊断探针与运行期提早观测**：DSH 原生 `ui-trajectory` 和 `sessionStats` 均为单会话视角，不懂 BizSim 的角色写边界（如 Lead 不得改写 `VALIDATE.md` / `panel/verdicts/independent.json`）、`logs/checks.md` 闸门打转、`state.json` 与 Cockpit 投影（`buildProcessDetail` / `buildStudioDetail`）撕裂。

**期望结果**：坚持 **DSH-first、不重复造轮子且严格遵守 DSH 插件实践契约**（不在外部插件向 Session 写入自定义事件类型、用最弱观察钩子 `tools/result`），补齐运行过程中“该留的痕迹都留”的原生留痕能力、跨多代理树只读诊断探针，以及「**遇到问题如何利用**」排障手册：
- **运行过程中完整留痕**：所有宿主关键决策（egress 拦截、HITL 路由、receipt 跳过、`/bizsim/*` 4xx/5xx、会话绑定、工作区/凭据初始化）与 `tools/result` 运行期反模式观测统一经 Cordis `ctx.logger('bizsim:...')` 输出，并通过薄 `ctx.logger.exporter()` 脱敏滚动落盘到 `$DSH_HOME/logs/bizsim-host.jsonl`（同时留存宿主 `warn`/`error`），零污染 Session 日志、零 token / KV cache 影响；
- **事后 10 秒定位现场**：按排障手册优先使用 DSH 原生工具（Trajectory Tab、`/export` ZIP、`ctx.sessionQuery`、`session-inspector`），再用 BizSim 多角色只读探针（支持 `--run` 与 `/export` `--zip`）一键输出整树总账、BizSim 反模式告警、闸门连败链、投影一致性比对与关联宿主日志。

## 当前情况

### 1. DSH 原生已具备且直接继承的能力（已核实 `vendor/dsh` 源码）

- **会话谱系与精确检索（`dsh-base` 默认已挂载）**：[session-query.md](../../vendor/dsh/docs/subsystems/session-query.md) 的 `ctx.sessionQuery` 提供 `traceSession(sessionId)`（完整 `ancestors` + 递归 `descendants` 树）、`readSession`、`filterEvents`、`readEvent`、`traceEvent`。
- **现场整树导出（`dsh-web-app` 默认已挂载）**：[session-log-export](../../vendor/dsh/packages/session-query/session-log-export/README.md) 提供 Web `/export` 命令与 `GET /api/session.export?sessionId=<id>&includeDescendants=true`，一键导出 Lead + 全部子代理 + 附件 ZIP。
- **步数/耗时/TTFT/Decode 统计与自定义投影（默认已挂载）**：[session-stats](../../vendor/dsh/packages/session/session-stats/src/projection.ts) 已折叠全量统计并缓存到 `storages/session_projcache/`；[session-projection.md](../../vendor/dsh/docs/subsystems/session-projection.md) 的 `ctx.sessionProjections` 支持插件注册自定义纯函数 `ProjectionDefinition`。
- **单会话轨迹视图与开发者检视器**：[ui-trajectory](../../vendor/dsh/packages/client/ui-trajectory/README.md) 默认已挂载；官方可选 Developer Tools bundle 提供 [session-inspector](../../vendor/dsh/packages/experimental/session-inspector/README.md)（Raw Log 虚拟表）与 [inspector](../../vendor/dsh/packages/experimental/inspector/README.md)（Host/Client DevTools、`ctx.inspector.publish`、Host fetch 抓包）。
- **原生日志与观察钩子契约（[practices.md](../../vendor/dsh/packages/preset/agent-preset/skills/cordis-plugin-development/references/practices.md)）**：
  - 外部插件**不得**向 Session 追加自定义事件类型（`Session.append()` 不设 `ignorable: true` 会导致会话恢复失败，而 `appendPluginRecord()` 仅限 DSH 内置 `packages/experimental/`）；
  - 观察工具最终结果应使用最弱非瀑布钩子 **`tools/result`**（而非用于改写结果的 `tools/post-execute`）；
  - 进程级日志：[cordis/src/logger.ts](../../vendor/dsh/vendor/cordis/src/logger.ts#L194-L238) 的 `ctx.logger` 内置 1000 条内存环形缓冲（`ctx.logger.buffer`）并支持可插拔 `ctx.logger.exporter(sink)`；[startup-diagnostics.ts](../../vendor/dsh/apps/cli/src/startup-diagnostics.ts) 在启动失败时写 `$DSH_HOME/logs/startup-*.log`（运行期默认无文件滚动 exporter）。
- **运行期循环提醒模式（`dsh-base` 默认已挂载）**：[repeat-tool-reminder](../../vendor/dsh/packages/guard/repeat-tool-reminder/README.md) 已覆盖连续精确重复工具调用。
- **远端遥测与脱敏通道**：[otel.md](../../vendor/dsh/docs/subsystems/otel.md) 与 [session-telemetry.md](../../vendor/dsh/docs/subsystems/session-telemetry.md)。

### 2. 本仓当前真实缺口

- `packages/bizsim-pack/src/host/` 仅 4 个文件在启动或 skip 时调 `ctx.logger?.warn`（[credentials.mjs](../../packages/bizsim-pack/src/host/credentials.mjs)、[default-workspace.mjs](../../packages/bizsim-pack/src/host/default-workspace.mjs)、[session-link.mjs](../../packages/bizsim-pack/src/host/session-link.mjs)、[receipts.mjs](../../packages/bizsim-pack/src/host/receipts.mjs)）；`egress` 拦截、HITL 路由、`/bizsim/*` 4xx/5xx 均无持久化留痕；
- 现有 [session-trace-probe.mjs](../../probes/session/session-trace-probe.mjs)、[bsim trace](../../packages/bizsim-pack/scripts/bsim/commands/ledger.mjs#L95-L186)、[runs.mjs](../../probes/analyze/runs.mjs) 只看单会话浅层计数，不穿透多代理树、无 BizSim 反模式扫描、也不核对 Cockpit 投影一致性；且 [findWorkspaceSessions](../../packages/bizsim-pack/src/lib/trace.mjs#L302-L375) / [listChildSubagents](../../packages/bizsim-pack/src/lib/session-log.mjs#L506-L519) 仍会遍历 `$DSH_HOME/sessions/`；
- [dev-environment.md](../../docs/engineering/dev-environment.md) 与 [probes/README.md](../../probes/README.md) 尚无“遇到运行问题时如何组合使用 DSH 原生工具 + BizSim 探针”的排障手册。

## 未决问题

无（2026-11-28 用户已确认全部决策，采用严格符合 DSH 官方插件契约的原生方案）：

1. **宿主与运行期留痕载体**：遵守 DSH [practices.md](../../vendor/dsh/packages/preset/agent-preset/skills/cordis-plugin-development/references/practices.md)（不向 Session 写自定义事件类型），所有宿主决策与运行期观测统一走 Cordis 原生 `ctx.logger('bizsim:...')`（自动进入 1000 条 `ctx.logger.buffer`），并挂极薄 `ctx.logger.exporter()` 脱敏滚动落盘到 `$DSH_HOME/logs/bizsim-host.jsonl`（同时留存宿主 `warn`/`error`）。
2. **多角色诊断探针载体**：纯分析函数放 `packages/bizsim-pack/src/lib/`，维护面在 `probes/analyze/` 提供只读探针（`show` 面），同时支持 `--run <runDir>` 与消费 DSH 原生 `/export` ZIP 的 `--zip <export.zip>`。
3. **运行期痕迹与提早观测**：挂接最弱观察钩子 `tools/result`（冻结只读快照，不篡改 `tool/result`、不阻断执行、零 KV cache 影响），对典型领域反模式（Lead 写受保护校验/评审产物、变参 `bash sleep` 轮询、翻 `node_modules/`、写 `/tmp/`）实时写入结构化 `bizsim:runtime` 痕迹。

## 下一步

1. 通过 `pnpm openspec:new runtime-native-trace-and-logging --issue 2026-11-28-runtime-logging-and-diagnostic-probes --count 2 --this-change 1/2` 启动变更 1（宿主原生留痕与 `tools/result` 运行期观测）；
2. 变更 1 落地并归档后，启动变更 2（`trajectory-diagnostic-probe-and-playbook`：跨多代理树只读诊断探针 + 场景化排障利用手册），随变更 2 归档统一结卡。

## 方案与取舍

### 架构原则：继承 DSH 原生，只补最小差集

- **绝对不做**：
  - 不修改 `vendor/dsh/` 任何受版本控制字节；
  - 不向 DSH `Session` 追加自定义事件类型、不调用 DSH 内部实验接口 `appendPluginRecord()`（严格遵守 DSH [practices.md](../../vendor/dsh/packages/preset/agent-preset/skills/cordis-plugin-development/references/practices.md) 第 21 条）；
  - 不自造私有 logger 框架（统一走 `ctx.logger` + 薄 `exporter`）；
  - 不自造前端轨迹/日志查看器 UI（复用原生 `ui-trajectory` + 官方 `session-inspector` / `inspector`）；
  - 不重复记录已有案件内 `logs/checks.md` / `journal.md` 的 `bsim` 命令行结果，不改变 `state.json` 唯一写手规则；
  - 不引入外部 APM / Prometheus 等重基础设施，不把 `probes/`（`show` 面）升格为阻断门禁。

### 变更 1：`runtime-native-trace-and-logging`（归属 `host-boundary`）

补齐运行状态中“该留的痕迹都留”的 DSH 原生留痕与运行期观测：

1. **统一原生事件发射（Cordis `ctx.logger('bizsim:...')`）**：
   - `bizsim:egress`：[egress.mjs](../../packages/bizsim-pack/src/hitl/egress.mjs) / [src/index.js](../../packages/bizsim-pack/src/index.js) 拦截 `bash`/`web_fetch`/`web_search` 时记录 `tool`、`reason`、`run`、`sessionId`；
   - `bizsim:hitl`：[answers.mjs](../../packages/bizsim-pack/src/hitl/answers.mjs) / [src/index.js](../../packages/bizsim-pack/src/index.js) 命中 headless 应答时记录 `run`、`sessionId`、`questionCount`；
   - `bizsim:runtime`：通过最弱只读观察钩子 **`tools/result`** 记录运行期异常信号（Lead 写 `pev/*/VALIDATE.md` / `panel/verdicts/independent.json`、变参 `bash sleep` 轮询、读/写 `node_modules/` / `packages/` / `vendor/dsh/`、写 `/tmp/`，以及 tool error），零干预、零篡改、零 KV cache 影响；
   - `bizsim:cockpit`：[routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs) 记录 4xx/5xx 拒绝（路由、`status`、`code`、精简错误，绝不记录 BP 正文或密钥）；
   - `bizsim:host`：[session-link.mjs](../../packages/bizsim-pack/src/host/session-link.mjs) / [workspace.mjs](../../packages/bizsim-pack/src/host/workspace.mjs) / [receipts.mjs](../../packages/bizsim-pack/src/host/receipts.mjs) / [default-workspace.mjs](../../packages/bizsim-pack/src/host/default-workspace.mjs) / [credentials.mjs](../../packages/bizsim-pack/src/host/credentials.mjs) 统一记录绑定/跳过/启动决策。
2. **薄原生 `ctx.logger.exporter()` 滚动落盘**：
   - 注册到 `ctx.logger.exporter(...)`（随 fiber 释放自动注销），将 `bizsim:*` 命名日志以及任意来源的 `warn`/`error` 记录（屏蔽 token、API key、Bearer、cookie 等敏感串）以单行 JSONL 写入隔离 `$DSH_HOME/logs/bizsim-host.jsonl`；
   - 单文件字节上限（默认 1 MiB）自动滚动为 `.1.jsonl` 单份备份，写入失败静默降级、绝不阻断启动或推演。

### 变更 2：`trajectory-diagnostic-probe-and-playbook`（归属 `run-protocol` + `probes/analyze/` + `docs/engineering/`）

1. **跨多代理树的 BizSim 只读诊断探针**（纯分析收口在 `packages/bizsim-pack/src/lib/`，`probes/analyze/` 提供 `show` 面只读入口）：
   - 支持 `--run <runDir>`（按目标 workspace bucket 精准寻址 Lead + 子会话，不遍历全盘 `$DSH_HOME/sessions`）与 `--zip <dsh-session-*.zip>`（直接消费 DSH 原生 `/export` 导出包），输出可读摘要与 `--json`；
   - **整树总账**：Lead + `analyst` / `critic` / `panelist` / `validator` 的 turns、steps、llm/tool 耗时、toolErrors、retries、aborted 及 token/cache（若有 usage）；
   - **BizSim 专属反模式侦测**：静态扫描整棵会话树（角色写越界、变参 `bash sleep`、翻源码、子代理工具契约失配、`logs/checks.md` 单闸门连败 ≥ 3 次、`FS_NOT_OBSERVED` 重写浪费、重复通知膨胀）并汇总时间窗内 `bizsim:runtime` / `bizsim:egress` / `bizsim:cockpit` 宿主日志事件；
   - **轨迹 ↔ 快照 ↔ Cockpit 投影一致性核对**：交叉比对 raw log、`logs/session-summary.json`、`state.json` 与只读调用 [buildProcessDetail](../../packages/bizsim-pack/src/cockpit/process.mjs) / [buildStudioDetail](../../packages/bizsim-pack/src/cockpit/studio.mjs)；
   - **时间窗关联**：按 Lead `[firstEventAt, lastEventAt]` 拼入 `logs/checks.md` 与 `$DSH_HOME/logs/bizsim-host.jsonl` 切片（历史案件无 host 日志时优雅降级）。
2. **「遇到问题如何利用」场景化排障手册**（落地到 [dev-environment.md](../../docs/engineering/dev-environment.md) 与 [probes/README.md](../../probes/README.md)）：

| 遇到的问题场景 | 第一步（DSH 原生工具） | 第二步（BizSim 补充工具） |
|---|---|---|
| **单轮卡慢、某次工具报错、想看 TTFT/参数/原文** | 切 Web 会话的 **Trajectory Tab**（`ui-trajectory`）定位 Step 与时间轴 | 开发态叠加 DSH `inspector-profile` 开 **Session Log** 虚拟表看原始事件流 |
| **用户/测试现场跑完推演出了怪问题，要把现场发给开发者** | 在 Web 对话输入 **`/export`** 下载整棵会话树 ZIP（含全部子代理与附件） | 开发者把 `--zip` 或 `--run` 喂给 BizSim 多角色诊断探针，10 秒拿反模式 + 一致性报告 |
| **怀疑多代理分工越权、空转浪费、闸门打转或 Cockpit 面板不对** | 先看 `bsim trace <run>` 与原生 `sessionStats` | 跑 BizSim 多角色诊断探针（`--json` / 摘要），核对角色写边界、`logs/checks.md` 连败链与投影一致性 |
| **Web 启动失败或插件加载报错** | 读 DSH 自动生成的 `$DSH_HOME/logs/startup-*.log` | 跑 `bsim doctor` 核对 profile / pack / workspace 环境 |
| **怀疑 `/bizsim/*` 接口拒答、egress 误拦或前端请求异常** | 开发态用 DSH `inspector-profile` 的 DevTools / Network 抓包 + `ctx.logger.buffer` | 查 `$DSH_HOME/logs/bizsim-host.jsonl` 时间窗切片（含 `bizsim:cockpit` / `bizsim:egress` / `bizsim:runtime` 与宿主告警） |

## 验收标准

- `AC1`（原生 `ctx.logger` 与 `tools/result` 留痕零污染）：触发 `egress` 拦截、HITL 路由、`receipt` 跳过、`/bizsim/*` 4xx/5xx、`session.link` 拒绝及 `tools/result` 运行期反模式观测（Lead 写 `pev/*/VALIDATE.md`、`bash sleep`、翻 `node_modules/`、写 `/tmp/`）时，全部经 `ctx.logger('bizsim:...')` 产出结构化记录；验证零自定义 Session 事件写入、零 `tool/result` 篡改、零阻断（由 `tests/lib/host/` keyless `.spec.mjs` 断言；去掉留痕钩子测试变红）。
- `AC2`（薄 `ctx.logger.exporter()` 脱敏与滚动落盘）：通过 Cordis 原生 `ctx.logger.exporter()` 将 `bizsim:*` 与宿主 `warn`/`error` 写入隔离 `$DSH_HOME/logs/bizsim-host.jsonl`；验证 token/API key/Bearer 字段脱敏、超字节上限自动旋转为 `.1.jsonl`、只读目录/写入失败时静默降级不阻断宿主启动与请求，且绝不触碰 `~/.dsh`（由 `tests/lib/host/` keyless `.spec.mjs` 断言）。
- `AC3`（跨多代理树只读诊断探针）：对含 Lead + 多子代理的合成/录制 fixture 目录（`--run`）以及模拟 DSH `/export` ZIP（`--zip`）运行 `probes/analyze/` 诊断探针（`--json` 与文本模式），验证：（1）精准定位目标 bucket，不扫描无关 workspace 会话目录；（2）输出分角色与汇总账本；（3）准确检出越权写产物、`bash sleep`、翻 `node_modules/`、子代理工具契约失配、单闸门连续 FAIL ≥ 3 次；（4）准确检出 raw log ↔ `session-summary.json` ↔ Cockpit `buildProcessDetail`/`buildStudioDetail` 不一致；并按时间窗关联 `logs/checks.md` 与 `bizsim-host.jsonl`（缺失时优雅降级）（由 `tests/lib/` keyless `.spec.mjs` 断言）。
- `AC4`（排障手册与全仓门禁）：在 [dev-environment.md](../../docs/engineering/dev-environment.md) 与 [probes/README.md](../../probes/README.md) 补齐按场景索引的“DSH 原生 + BizSim 探针”排障速查表及 `/export` / `inspector-profile` 使用指引；`pnpm verify` 与 `pnpm test` 全绿，且 `vendor/dsh/` 零变更。

## Change map
- change_count: 2
- changes: runtime-native-trace-and-logging, trajectory-diagnostic-probe-and-playbook
- why_this_many: 跨越两个独立能力契约且形成清晰的前置/依赖落地边界——变更 1 归属 `host-boundary`（严格遵守 DSH 插件契约，通过 `ctx.logger` + 薄 `ctx.logger.exporter()` 与 `tools/result` 补齐运行态留痕与反模式观测），可独立验收落地；变更 2 归属 `run-protocol` + 维护面 `probes/analyze/` + `docs/engineering/`（消费原生轨迹、`/export` ZIP、Host 日志与 Cockpit 投影的跨树诊断探针及排障手册），在变更 1 之后独立验收并收口结卡。
- not_split_because: 变更 1 内的 `ctx.logger` 留痕、薄 `ctx.logger.exporter()` 与 `tools/result` 观测共享同一 `host-boundary` 留痕契约；变更 2 内的离线/ZIP 探针分析库与场景化排障手册共同构成“如何使用”的一体化交付，均不再细拆。
- landing_order: runtime-native-trace-and-logging -> trajectory-diagnostic-probe-and-playbook

## 落地关联

- change: `runtime-native-trace-and-logging` (archived 2026-11-28)
- change: `trajectory-diagnostic-probe-and-playbook` (archived 2026-11-28)
