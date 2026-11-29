---
topic: test-asset-rationality-and-dsh-native
intent: 时点实证记录（2026-11-29）：记录全仓 206 套件耗时拆解、47 变异体子系统密度、14 处裸 setTimeout、8 个 Chrome 探针盘点，以及 vendor/dsh 7 件原生测试工具箱在纯 Node 22 下的逐项导入与启动试探结果。
---

# 实证试探记录：测试资产画像与 DSH 7 件测试工具箱探针（2026-11-29）

> **环境**：macOS · Node `v22.23.1` · `HEAD b3ade2c0` · `vendor/dsh` `b830ec95` (`0.2.1-rc.5`) · 隔离 `DSH_HOME=runtime/harness-home`。

---

## 1. 全量 206 套件实测耗时画像（数据源：`runtime/reports/test/junit.xml`）

全量 `pnpm test`：206 文件 / 1,870 用例 / 0 fail / 0 skip / wall **67.5s** / 累计 CPU **543.96s**。

### 1.1 按 Lane 汇总

| Lane | 文件数 | 测试代码行数 | 用例数 | 累计 CPU | 占比 |
|---|---:|---:|---:|---:|---:|
| `e2e` | 55 | 11,512 | 537 | 408.88s | 75.2% |
| `spec` | 95 | 22,493 | 860 | 94.85s | 17.4% |
| `checks` | 55 | 8,637 | 472 | 36.60s | 6.7% |
| `entry` | 1 | 48 | 1 | 3.59s | 0.7% |

### 1.2 Top 15 最慢测试套件与根因

| CPU 耗时 | Lane | 用例数 | 套件 | 实测根因 |
|---:|---|---:|---|---|
| 34.69s | `e2e` | 35 | `tests/cli/setup.e2e.mjs` | 68 次 `bsim()` 子进程调用 |
| 31.11s | `e2e` | 22 | `tests/cli/commands-errors.e2e.mjs` | 单条 `flag schema` 用例占 **20.60s**（循环 spawn 110+ 次 `cli.mjs`） |
| 24.03s | `e2e` | 5 | `tests/cli/adversarial-matrix.e2e.mjs` | 遍历全命令拒绝矩阵（单条 10.06s + 8.47s） |
| 21.91s | `e2e` | 7 | `tests/cli/lifecycle.e2e.mjs` | 多阶段真实 CLI 完整推进 |
| 19.97s | `e2e` | 28 | `tests/cli/surface.e2e.mjs` | 62 次 `bsim()` 子进程调用 |
| 19.92s | `e2e` | 2 | `tests/evidence/recorded-turn-replay.e2e.mjs` | 2 次真 DSH Web CLI 启动 + `dsh-llm-replay`（含负控，高价值不可替代） |
| 18.01s | `e2e` | 15 | `tests/cli/setup-data.e2e.mjs` | 27 次 `bsim()` + fake DSH |
| 14.12s | `e2e` | 19 | `tests/cli/runs.e2e.mjs` | 27 次 `bsim()` |
| 13.69s | `checks` | 10 | `tests/checks/gates/static-shapes.test.mjs` | 多次调用真实 TypeScript 编译器校验 |
| 13.05s | `e2e` | 7 | `tests/lib/gates/candidate-plan.e2e.mjs` | 7 条用例每条 6 次子进程（42 次 spawn）仅测进程内 `runGate(runDir, 'plan')` |
| 12.68s | `e2e` | 7 | `tests/lib/gates/iteration-binding.e2e.mjs` | 重复 `initViaCli` + `advanceViaCli` 测进程内 gate |
| 10.94s | `e2e` | 10 | `tests/lib/run/failure-rerun.e2e.mjs` | 22 次 `bsim()` + 3 次 `initViaCli` |
| 10.84s | `e2e` | 9 | `tests/lib/method/research.e2e.mjs` | 33 次 `bsim()` + 6 次 `initViaCli` + 7 次 `advanceViaCli` |
| 10.26s | `spec` | 8 | `tests/lib/gates/grammar-corpus.spec.mjs` | 循环内对每份语料重跑 `freshRun()` 拷贝整棵 `scaffold/` 树 |
| 10.14s | `spec` | 48 | `tests/lib/gates/artifact-gates.spec.mjs` | 48 条用例反复初始化 temp run |

---

## 2. 专项代码扫描实测数据

### 2.1 `vendor/dsh/packages/test-support/*` 7 件套纯 Node 22 导入/启动试探

| 包名 | 预构建 `lib/` | 纯 Node 22 `import` | 实测启动与关键发现 |
|---|---|---|---|
| `agent-loop-testkit` | ✅ | `IMPORT_OK`（0 外部依赖） | `mountAgentLoopTestDependencies` + `mountAgentLoopTestHarness` 在 **108ms** 内挂起真实 `llm` + `systemPrompt` + `agentLoop` |
| `llm-mock-server` | ✅ | `IMPORT_OK`（0 外部依赖） | `startMockLlmServer({ sequence: ['success'] })` + `close()` 干净启动退出（连同 testkit 共 551ms） |
| `llm-replay` | ✅ | `IMPORT_OK` | 导出 11 个 API（含 `installLlmReplay`、`deriveReplayScript`、`loadReplayScript`） |
| `loader-smoke` | ✅ | `IMPORT_OK` | 导出 6 个 API（含 `runLoaderSmoke`、`runFixtureTurn`、`resolveExampleLaunch`） |
| `remote-mock` | ✅ | `IMPORT_OK`（仅 `@vitest/spy`） | 导出 7 个 API（`RemoteMock`、`MockClientStream`、`frames`、`openStream`、`ok` 等），无需 Vitest runner |
| `session-snapshot` | ✅ | `IMPORT_OK` | 导出 12 个 API（`formatSystemPromptSnapshot`、`formatToolSchemasSnapshot`、`assertPersistedSessionVersion`、`headerChangeCount` 等） |
| `client-runtime` | ✅ | ❌ `ERR_UNKNOWN_FILE_EXTENSION (.tsx)` → 加 `tsx/esm` 后报 `.css` → 加 6 行 `module.registerHooks` + `globalThis.React` 后 `SlotTestRuntime.create()` **1,340ms 成功创建**，但 `renderRoot()` 输出空 `<div data-slot="root">` | **根因定位**：`client-runtime/lib/index.js` 同时导入 `@deepseek-ai/dsh-client-ui-renderer/client`（`lib/client.js`）与 `@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx`（未构建源码），脱离 `vendor/dsh/vitest.config.ts` L19–21 的 `vite-tsconfig-paths` 映射会产生双份 `SlotRendererContext` 单例；实测 `SlotTestRuntime.mount(bizsim)` 也立刻触发了严格 `inject` 预检（报错 `missing service(s) sidebarRight`） |

### 2.2 BizSim 客户端消费的 DSH 服务频次（`packages/bizsim-pack/src/client/`）

`ctx.slots` (34)、`ctx.effect` (21)、`ctx.sidebarRight` (16)、`ctx.get` (11)、`ctx.inject` (8)、`ctx.sessions` (7)、`ctx.uiWorkspace` (6)、`ctx.locale` (5)、`ctx.on` (3)、`ctx.sidebarRightTabs` (1)、`ctx.layout` (1)；**`ctx.remote` 为 0 次**（全部业务请求走浏览器 `fetch('/bizsim/...')`）。

### 2.3 假 React 套件（`hooksRuntime`）、裸 `setTimeout` 与变异体密度

- **假 React 套件（12 文件，共 8,484 行）**：以 `cockpit-client.spec.mjs`（3,160L）、`cockpit-settings-client.spec.mjs`（1,153L）、`cockpit-cases-client.spec.mjs`（894L）、`cockpit-documents.spec.mjs`（578L）、`cockpit-process.spec.mjs`（535L）、`defensive-coverage.spec.mjs`（518L）为主。
- **裸 `setTimeout` 等待（14 处）**：
  - `tests/contracts/cockpit-settings-client.spec.mjs`：6 处（`650, 320, 620, 650, 620, 650 ms`，合计 **3,510ms**）；
  - `tests/contracts/cockpit-cases-client.spec.mjs:373`（`80ms`；原 L501 `120ms` 已于 `b3ade2c0` 清除）；
  - `tests/contracts/defensive-coverage.spec.mjs:497`（`45ms`）；
  - `tests/lib/cockpit/new-case.e2e.mjs:208`（`150ms`）；
  - `tests/lib/run/comparison-set.e2e.mjs:166`（`120ms`）；
  - `tests/lib/run/state.e2e.mjs:234`（`200ms`）；
  - `tests/evidence/recorded-turn-replay.e2e.mjs:69,157`（轮询间隔 `150ms` / `400ms`）。
- **47 个变异体按产品区域分布**：
  - `src/lib/`：29 个 / 11,777 行（56 文件）；0 变异大户：`trajectory-diagnose.mjs` (758L)、`trace.mjs` (454L)、`state.mjs` (450L)、`gates/pev.mjs` (435L)
  - `src/cockpit/`：4 个 / 1,929 行（7 文件）；0 变异大户：`projection.mjs` (370L)、`studio.mjs` (341L)
  - `src/client/`：5 个 / 6,643 行（31 文件）；0 变异大户：`dsh-primitives.mjs` (400L)、`surfaces/actions.mjs` (396L)、`settings.mjs` (391L)
  - `src/host/`：1 个 / 1,391 行（6 文件）；0 变异大户：`trace-log.mjs` (332L)、`default-workspace.mjs` (298L)、`credentials.mjs` (271L)
  - `scripts/bsim/`：1 个 / 2,959 行（24 文件）；0 变异大户：`doctor.mjs` (393L)、`env.mjs` (310L)、`lifecycle.mjs` (260L)、`setup.mjs` (245L)
  - `src/hitl/`：**0 个** / 167 行（2 文件：`egress.mjs`、`answers.mjs`）
  - `checks/gates/`：7 个（`document-only.mjs` 6 个 + `static-shapes.mjs` 1 个）

### 2.4 覆盖率门禁与 CI 实测

- `node checks/test/run.mjs --lane spec --coverage --client` 实测被 runner 拒绝：`test: --coverage runs the whole corpus; pass --all`。
- `lcov.info`（96 文件，不含 `src/client`）与 `lcov-client.info`（31 文件，仅 `src/client`）当前由 CI 分两遍各跑全部 206 套件（122.0s + 96.9s = **218.9s**）。
- 本分支 `checks/quality/coverage-baseline.json` 停留在 `d733fe82`（距今 75 提交）：主机总覆盖 97.72% 行 / 86.31% 分支（高于 85.5% 底线）但逐文件账本报 9 错；客户端总覆盖 94.57% 行 / 78.51% 分支（高于 66% 底线）但逐文件账本报 8 错。

### 2.5 `probes/` 浏览器探针盘点（8 个拉 Chrome 的脚本）

| 脚本 | 行数 | `pageerror` 绊线 | 裸 `setTimeout` | CI 接线 |
|---|---:|---|---|---|
| `probes/e2e/dom-replay.mjs` | 534 | ✅（`studioNarrow` 已加） | 无 | 必跑 `dom-smoke`（串行拉 3 次 Chrome，6.17s） |
| `probes/e2e/dsh-page.mjs` | 229 | ❌ | 无 | 手动 `workflow_dispatch` |
| `probes/e2e/page-replay.mjs` | 633 | ✅ | 无 | 无 |
| `probes/e2e/journey.mjs` | 866 | ✅ | 无 | 无 |
| `probes/e2e/session.mjs` | 553 | ✅ | `800ms, 1200ms` | 无 |
| `probes/e2e/cockpit-shot.mjs` | 503 | ❌ | `600ms, 1500ms` | 无 |
| `probes/e2e/decision-signedin.mjs` | 73 | ❌ | 无 | 无 |
| `probes/cdp/page-probe.mjs` | 136 | ✅ | `4000ms` | 无 |
