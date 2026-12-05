---
status: 已结
opened: 2026-12-05
type: Task
review: skipped
reviewed: 2026-12-05
review_note: skip_specs dev-probe change (Layer A only); AC1: tests/checks/analyze/dev-incident.test.mjs (recorded vs ghost + isolation); AC2: tests/checks/analyze/dev-incident.test.mjs (session.lock conflict + log window + lsof degradation); AC3: tests/checks/analyze/dev-incident.test.mjs (read-only empty-home + token redaction + zero pack diff) + pnpm verify:fast
---

# Issue: 借鉴：开发态运行实例/锁现场一键探针与可选 dev-only 浏览器黑匣子

## 问题与期望结果

借鉴兄弟 DSH 插件仓（`ai_dsh_assitant` 归档卡 `261205-generic-dev-tab-incident-probe`）的定位实践：开发者在「编码对话窗口」与 `pnpm dev:gui` 启动的「运行态插件浏览器 Tab」之间来回测试时，若浏览器侧突然弹出 DSH 原生报错 Toast（例如「当前会话已被占用」）、非 2xx 请求或未捕获前端异常，切回对话窗口只问「刚才那边报错了什么」时，Agent 目前往往需要手工拼凑多条命令去翻 `runtime/gui.state`、`lsof`、`startup-*.log`、`bizsim-host.jsonl` 才能还原现场；而纯粹发生在浏览器 UI / DSH 原生路由上的报错（未经过 `/bizsim/*`）甚至在服务端日志里无迹可寻。

期望分两层借鉴、按本仓架构落地：
1. **层 A（纯只读 `probes/` 现场一键快照探针）**：提供一条跨界面只读命令，1 秒汇总当前隔离 `DSH_HOME`（`runtime/harness-home`）下的：① `runtime/gui.state` 账本 vs 真实活进程（标出账本外幽灵进程）；② 全部 `sessions/**/session.lock` 持锁 PID 与冲突标记；③ 最近活跃会话、`runtime/gui.log`、`startup-*.log` 与 `bizsim-host.jsonl` 尾窗告警。
2. **层 B（可选、纯开发态浏览器↔宿主黑匣子 overlay，是否采用待定）**：仅在显式开启 dev overlay 时挂载，捕获前端 `role="alert"` / Toast、非 2xx fetch、`window.error`/`unhandledrejection` 与 Cordis 全局 `WARN`/`ERROR`（不止 `bizsim:*`），写入隔离 home 下的旋转 JSONL 与只读快照端点，供层 A 探针一并回读。

## 当前情况

本仓已有较强的**事后离线/BizSim 域**可观测能力，但缺少**活态 dev GUI + 浏览器即时现场**的一键对齐工具（见 [`docs/engineering/dev-environment.md`](../../docs/engineering/dev-environment.md#troubleshooting-with-dsh-native-tools-and-bizsim-probes) 与 [`probes/README.md`](../../probes/README.md)）：
- **已有**：
  - [`packages/bizsim-pack/src/host/trace-log.mjs`](../../packages/bizsim-pack/src/host/trace-log.mjs) 通过 `ctx.logger` exporter 写脱敏旋转日志 `bizsim-host.jsonl`（已记录 `bizsim:*` 与宿主全局 Cordis `warn`/`error` 事件，此前仅缺少与实时进程/锁现场的聚合探针）。
  - [`probes/analyze/trajectory.mjs`](../../probes/analyze/trajectory.mjs)（`pnpm probe:trajectory`）支持 `--run` 与 `/export` `--zip` 的离线多角色轨迹、smells 与 Cockpit 一致性诊断。
  - [`probes/e2e/`](../../probes/e2e/README.md) 包含 `dsh-page.mjs`、`session.mjs`、`dom-replay.mjs` 等自动化浏览器测试脚本，用于主动驱动或离线回放，并非用于读回人类开发者当前手开 Tab 刚刚发生的现场。
- **缺口**：
  - 缺少一个**零侵入、1 秒执行**的活态现场探针（对照 `runtime/gui.state` + 真实监听进程 + `session.lock` 争抢 + 最近 host/startup 日志窗口）。
  - 浏览器侧 DSH 原生提示（如 `error.sessionInUse` 弹窗）与非 `/bizsim/*` 的前端请求失败目前无 dev-only 黑匣子落盘，人工切换 Tab 提问时只能靠截图或打开 DevTools 复述。

## 未决问题（已定案）

1. **仅落地层 A（纯只读现场快照探针）**：先立项并落地纯只读 `probes/analyze/` 一键现场探针，暂不引入层 B（浏览器侧黑匣子 overlay）；结合 `packages/bizsim-pack/src/host/trace-log.mjs` 已落盘的全局 `warn`/`error`，后续若仍存在层 A 无法还原的纯浏览器端事故再单独立卡。
2. **层 B 边界结论**：本卡不实施层 B，严格遵守 `R-040`、`R-002`、`R-003` 与 `P6`，零触碰 `packages/bizsim-pack/` 与前端 DOM。
3. **入口与面归属**：探针作为 `show` 面只读分析工具置于 `probes/analyze/`，复用 `tools/dev/lib/dev-instance.mjs`，在 `package.json` 暴露 `pnpm probe:dev-incident`。

## Change map

- change_count: 1
- changes: `dev-live-incident-probe`
- why_this_many: single cohesive Layer-A read-only diagnostic probe reusing `tools/dev/lib/dev-instance.mjs`, plus docs and policy tests.
- not_split_because: one self-contained `probes/analyze/` entry with its CLI contract, docs, and policy tests.
- landing_order: 1/1 (depends on archived `2026-12-05-dev-single-instance-and-lock-contention` for `tools/dev/lib/dev-instance.mjs`)

## 下一步

- 已定性为仅落地层 A，按 `dev-live-incident-probe` 变更推进实施、验证与归档。

## 方案与取舍

- **已排查禁区与挂起条件**（[`openspec/rejected/platform.md`](../../openspec/rejected/platform.md)、[`openspec/rejected/cockpit.md`](../../openspec/rejected/cockpit.md)、[`openspec/rejected/repo.md`](../../openspec/rejected/repo.md)、[`openspec/triggers.md`](../../openspec/triggers.md)）：
  - **R-001（`vendor/dsh` 只读）**：严禁修改 `vendor/dsh` 增加上报接口。
  - **R-002 / R-003（`packages/bizsim-pack` 单包与零第三方依赖）**：不得把 dev 黑匣子塞进 `packages/bizsim-pack/` 或 `cordis.patch.yml`，也不引入外部 npm 依赖；任何 dev-only 侧挂模块必须留在 `tools/dev/` 并仅通过 `--patch` opt-in 挂载。
  - **R-005（隔离 dev home）**：探针默认且仅读取 `runtime/harness-home` 与 `runtime/gui.state`，严禁扫描 `~/.dsh` 或连接 `:3080`。
  - **R-040（Cockpit 客户端禁 `MutationObserver` 与改 `document.title`）**：产品客户端绝不引入；若未来采用层 B，须严格限制在默认关闭的 `tools/dev/` dev-only overlay 内（遵守 `P6`），且优先评估无 `MutationObserver` 方案。
  - **R-051（judge / show / operate 分面）**：只读快照探针归 `probes/`（`show`），dev-only overlay 与启动挂载归 `tools/dev/`（`operate`），不混入 `checks/`。
  - **R-055（禁止迁移 `runtime/` 稳定根槽位）**：对端仓库使用 `runtime/state/start/instance-*.json`，**本仓 `R-055` 明确否决新增/迁移到 `runtime/state/`**；本仓探针直接读取既有稳定槽位 `runtime/gui.state` 与 `runtime/harness-home`（见 [`docs/engineering/repo-hygiene.md`](../../docs/engineering/repo-hygiene.md) 槽位表，不新增未注册顶级 `runtime/<slot>`）。
- **与 `openspec/triggers.md` 关系**：独立于当前产品触发器，属于研发运维可观测性工具改进。

## 验收标准

- **AC1（层 A：工作区实例与幽灵进程识别）**：在包含 `runtime/gui.state` 与隔离 temp `DSH_HOME` 的测试夹具中，探针 `--json` 能准确对比账本实例与该 `DSH_HOME` 下真实活进程，标出幽灵进程，且绝不抓入 `~/.dsh` 或 `:3080`。
- **AC2（层 A：`session.lock` 冲突定位与脱敏日志聚合）**：当隔离 home 内存在 `sessions/<id>/session.lock` 被异源 PID 持有时，探针输出明确标红/标记锁冲突及持锁 PID、对应端口与最近日志时间窗；当 `lsof` 不可用时显式降级说明原因而非谎报无锁。
- **AC3（只读零污染与脱敏降级）**：探针纯只读不写入 `DSH_HOME` / `runtime/gui.state`，不修改 `packages/bizsim-pack/` 任何文件；输出中对 `GUI_URL` token、`Bearer`、`sk-*`、`API_KEY` 等敏感凭据全量脱敏；空 home / 缺日志 / 缺 `gui.state` 时平滑返回不崩溃，`pnpm verify:fast` 与新增策略单测全绿。

## 落地关联

- change: `dev-live-incident-probe` (archived 2026-12-05)
