---
topic: test-asset-rationality-and-dsh-native
intent: 时点实证记录（2026-11-29 第二轮）：记录 4 项隔离 Spike 的完整实测数据——路线 B 整机 66 插件 TestClient.start（4.42s）、宿主 AgentLoop+runFixtureTurn+BizSim egress/trace（197ms）、session-snapshot 对照、以及单跑双算覆盖率与不可压缩大户分拣。
---

# 四项实证 Spike 结果与 Owner 分期推进方案（2026-11-29）

> **隔离原则**：所有 Spike 均在仓库外临时目录或内存脚本执行，未修改 `vendor/dsh/` 或生产代码。

---

## Spike 1：路线 B — `TestClient.start` + `RemoteMock` 整机拉起 66 个 DSH Web 插件 + BizSim 客户端

### 实测配置
- **执行器**：直接复用工作区已安装的 `vendor/dsh/node_modules/.bin/vitest`（零额外 npm 依赖、零修改 `vendor/dsh`）。
- **配置**：最小 `vitest.config.ts`（`root: vendor/dsh` + `standardDecoratorPlugin()` + `tsconfigPaths(tsconfig.base.json)` + `environment: 'jsdom'`）。
- **装配**：以 DSH 真 `webApp`（`dsh-base` + `dsh-web-app`）为基底，剔除 BizSim `cordis.patch.yml` 禁用的 4 行非 BizSim Chrome（`ui-plugin-manager`、`ui-schedule`、`entry-customization`、`ui-sidebar-terminal`），追加 `dsh-bizsim-pack`（读取真实 `package.json` 的 `dsh.client.inject` 列表），经 `ClientRoster.of(...)` 与 `provide: { 'dsh-bizsim-pack': createClient(React) }` 交给 `TestClient.start(plan, RemoteMock.create().load(remoteDefaultResponses), { mount: true })`。

### 实测输出（真实执行，exit 0）
```json
{
  "bootMs": 4384,
  "rosterCount": 66,
  "hasBizSimStyle": true,
  "localeActive": "en",
  "briefTitle": "Decision brief",
  "sidebarRightPresent": true,
  "uiWorkspacePresent": true,
  "unmatched": [],
  "fetchedUrls": ["open-in-app/apps"],
  "bodyHasBizSimBrand": true,
  "bodySnippet": "BizSimNew SessionCasesWorkspacesNo sessions yetMoreInto the UnknownPreview..."
}
```
- Vitest 总耗时：**5.32s**（transform 3.31s，import 424ms，整机启动+渲染+断言+卸载 4.42s）。
- `mock.assertNoUnmatched()`：**PASS**（0 条未声明 Remote 调用）。
- `client.dispose()` 后检查 DOM：`style` 样式标签清零（0 泄漏）。

### Owner 结论
**路线 B 远超预期，直接成立！**
- 无需 Chrome、无需后端进程、无需手写假 `ctx`、无需装任何新包，**4.4 秒**即可把 BizSim 放进 66 个真实 DSH Web 插件中跑真联动（真 `ui-layout` + 真 `ui-renderer` + 真 `ui-workspace` + 真 `ui-sidebar-right` + 真 `ui-session` + 真 `locale`）。
- 它填平了此前「12 个手写假 React / 假 `ctx` 单测」与「脆弱真浏览器 E2E」之间最大的结构性断层：以后 DSH 升级只要改动 `sidebarRight` / `uiWorkspace` / `locale` / `SlotMap` 行为，4.4 秒内就会在 CI 直接报红。

---

## Spike 2：宿主侧 `dsh-agent-loop-testkit` + `dsh-loader-smoke` (`runFixtureTurn`) + BizSim 真实 `src/index.js`

### 实测配置
- 纯 Node 22 ESM（零 Vitest、零 TCP 服务器、零模型密钥）。
- 通过 `mountAgentLoopTestDependencies(ctx, { workingDirectory: true })` 挂起 DSH 真实 `LlmRuntime` + `SessionStore` + `WorkingDirectory` + `ToolRuntime` + `AgentRegistry`；挂载 BizSim 真实 [src/index.js](../../../../packages/bizsim-pack/src/index.js)（带真实 `installHostLogExporter`、`installRuntimeToolObserver`、`installPresentReceipts`、`installSessionLink`、`tools/pre-execute`、`user-questions/request`）；注册受测 `web_search` 工具与 2 步 `LlmAdapter`（第 1 步调用 `web_search`，第 2 步接收错误后收敛）；在临时 restricted run 上通过 `loaderSmoke.runFixtureTurn(ctx, { task })` 驱动完整轮次。

### 实测输出（真实执行，exit 0）
```json
{
  "elapsedMs": 197,
  "llmSteps": 2,
  "webSearchExecuted": false,
  "finalOutput": "Understood, web search is denied.",
  "seenToolResult": "{\"role\":\"tool\",\"source\":{\"kind\":\"tool\",\"callId\":\"tc-1\"},\"toolCallId\":\"tc-1\",\"content\":[{\"type\":\"text\",\"text\":\"Error: web access denied: S-1 is restricted; remove/exclude it or start a new run\"}],\"isError\":true,...}",
  "egressDenyRecords": [
    {
      "level": "warn",
      "name": "bizsim:egress",
      "data": {
        "kind": "egress.deny",
        "sessionId": "sess-spike-2",
        "tool": "web_search",
        "reason": "web access denied: S-1 is restricted; remove/exclude it or start a new run"
      }
    }
  ],
  "totalLogLines": 2
}
```

### Owner 结论
**197 毫秒跑通真实 DSH `AgentLoop` → BizSim `tools/pre-execute` 拦截 → 工具错误回流第 2 步 → 真实 `bizsim-host.jsonl` 落盘**（比 `recorded-turn-replay.e2e.mjs` 的 19.9s 快 **100 倍**）。
- 可直接落进现有 `spec` lane（`tests/lib/host/` 下新建 `dsh-agent-loop-host.spec.mjs`），在 < 1 秒内把 `src/hitl/egress.mjs`（shell + web 越权拦截）、`src/hitl/answers.mjs`（headless HITL）、`src/host/trace-log.mjs`（受保护产物改写检测 + 密钥脱敏）、`src/host/receipts.mjs`（`present` 收据落盘）全部放进真实 DSH `AgentLoop` 里验证，并顺手配齐这几个 0 变异子系统的定向变异体。

---

## Spike 3：`dsh-session-snapshot` 与 `dsh-loader-smoke` 边界判定

- **`recorded-turn.spec.mjs`（96 行）**：已经非常简洁精准地锁住了 BizSim 特有契约（`agentPreset === 'lead'`、`panelist`/`validator`/`present`/`ask_user_question`、无密钥泄漏），不需要为了用工具而强行重写；只在新写或升级 session 快照校验时直接复用 `dsh-session-snapshot` 的 `assertPersistedSessionVersion` / `formatToolSchemasSnapshot` 对齐 DSH v4 规范即可。
- **`recorded-turn-replay.e2e.mjs`（19.9s）**：继续保留为全仓唯一 1 条「真实 DSH Web CLI + live pack + `dsh-llm-replay` + 负控」集成烟测；**不扩容它**，未来所有多轮/钩子/权限/trace 行为全部走 Spike 2 的 200ms 进程内 `AgentLoop` 组合。

---

## Spike 4：单跑双算覆盖率与剩余慢套件「可砍 vs 不可砍」精确分拣

### 4.1 覆盖率双跑改造可行性
- 核查 [checks/test/run.mjs](../../../../checks/test/run.mjs#L36-L55)、[checks/verify/coverage.mjs](../../../../checks/verify/coverage.mjs#L16-L53)、[checks/quality/coverage-gate.mjs](../../../../checks/quality/coverage-gate.mjs#L105-L140) 与 [tests/checks/test/coverage-scope.test.mjs](../../../../tests/checks/test/coverage-scope.test.mjs)：
  - `coverage.mjs` 早已按 `productFiles(root)`（host）与 `clientModules(root)`（client）各自从同一份 lcov 解析并分别强制 85.5% / 66% 分支底线与逐文件 `maxUncovered`。
  - 只需把 `run.mjs --all --coverage` 的 include 放宽到全部 `packages/bizsim-pack/**`（仍排除 `packages/bizsim-pack/client/**` 构建产物与 `bsim-data-*`），移除 Node CLI 侧会混算的 `--test-coverage-branches=85.5`（已由 `coverage-gate.mjs` 精确按 host/client 分别强制！），然后 `posttest:coverage` 连续跑两次 50ms 的 `coverage.mjs`（host + client）。
  - **收益**：CI 从跑两遍 206 套件（122s + 97s = **219s**）降为**单遍 ~122s**，单次 CI 直接省 **~97s**，且零覆盖损失、完全遵守 `--coverage` 必跑 `--all` 的铁律。

### 4.2 剩余慢套件最终分拣表

| 套件 | 当前 CPU | 判定 | 理由与动作 |
|---|---:|---|---|
| `tests/cli/commands-errors.e2e.mjs` + `command-arity.e2e.mjs` | 39.86s | **降级改造** | `cli.mjs` 已导出 `main(raw)`；110+ 格 schema 矩阵改进程内调 `main(raw)`（~30ms），保留 2–3 条子进程 `isDirectEntry()` 冒烟 |
| `candidate-plan` / `iteration-binding` / `research` / `failure-rerun` / `human-control` | 56.23s | **模板克隆** | 全部在重复 6 次 spawn 只为测库函数/命令行为；接入 `advance.mjs` 模板克隆，省 ~45s CPU |
| `tests/lib/gates/grammar-corpus.spec.mjs` | 10.26s | **缓存模板** | `baseline(gate)` 缓存 5 份模板目录再 `cpSync`，省 ~8s CPU |
| `tests/contracts/cockpit-settings-client.spec.mjs` | 3.51s 裸等 | **去裸 sleep** | 6 处 `320–650ms` 改 Node 22 `t.mock.timers` / 事件 Promise，消灭抖动地雷 |
| `probes/e2e/dom-replay.mjs` | 6.17s (3×Chrome) | **合并单次 Chrome** | 3 个静态页合并进 1 次无头 Chrome 启动，压到 ~2.5s 并把 macOS teardown 抖动面降为 1/3 |
| `tests/checks/gates/static-shapes.test.mjs` | 13.69s | **保留不动** | 真实调 `tsc` 验负例（`TS2339`/`TS2353`/`TS18047`），真编译器信号不可替代 |
| `tests/evidence/recorded-turn-replay.e2e.mjs` | 19.92s | **保留不动** | 唯一全栈 Web host + `dsh-llm-replay` + 负控烟测，不可替代 |
| `tests/entry/pack-install.entry.mjs` | 3.59s | **保留不动** | 唯一真实 tarball 安装入口，已最优 |
| `tests/contracts/cockpit-client.spec.mjs` 等 12 个 `hooksRuntime` 套件 | 8,484 行 | **冻结增量** | 不推倒重写（低 ROI）；新客户端集成测试全部走 Spike 1 的 `TestClient.start`，仅择机拆分 3,160 行巨型文件 |
