---
topic: test-strategy-harness-and-agent-eval
intent: 时点基线记录（2026-11-29，HEAD 62886052）：固化当前测试套件计数、变异基线、归档 Bug 规模、模型可见面字节、AGENTS.md 行数预算、vendor/dsh 6 包纯 Node 22 导入实测与 bundle 继承核对，为 3 张衍生 Issue 提供可验证起点。
---

# 2026-11-29 基线与 DSH 评测原语实测记录

> 采集时间：`2026-11-29` · Git `HEAD`: `62886052`（承接首轮测试治理归档提交 `2c6fcc10` 之后）· 环境：macOS / Node `v22.23.1` / `vendor/dsh` `0.2.1-rc.5`。

## 1. 仓库测试、门禁与历史缺陷资产基线

| 资产项 | 实测基线值 | 来源文件 |
|---|---|---|
| 测试套件总数与静态 `test(` 计数 | **208 文件 / 2,007 用例** | [checks/test/suite-census.json](../../../../checks/test/suite-census.json) |
| — `spec` 车道 | 97 文件 / 941 用例 | 同上 |
| — `e2e` 车道 | 55 文件 / 555 用例 | 同上 |
| — `checks` 车道（治理/门禁自测） | 55 文件 / 510 用例 | 同上 |
| — `entry` 车道 | 1 文件 / 1 用例 | 同上 |
| 注册架构/过程门禁 | **21 个** | [checks/README.md](../../../../checks/README.md) |
| 定向变异测试基线 | **54 / 54 KILLED**（`survivors: []`，`52.8s`） | [checks/mutants/baseline.json](../../../../checks/mutants/baseline.json) |
| 覆盖率底线 | Host branch `85.5%`（+2 行余量）；Client branch `66%`（+5 行余量） | [checks/quality/coverage-baseline.json](../../../../checks/quality/coverage-baseline.json) |
| 历史归档 Bug 卡 | **311 张**（活跃 1 张 `BUG-321`） | `_backlog/_archive/bugs/` |
| 根 `AGENTS.md` 行数 | **138 行**（`checks/gates/process.mjs` 当前非空行预算 `140`） | [AGENTS.md](../../../../AGENTS.md)、[checks/gates/process.mjs](../../../../checks/gates/process.mjs#L70-L74) |
| 产品 `scaffold/AGENTS.md` 行数 | **60 行** | [packages/bizsim-pack/scaffold/AGENTS.md](../../../../packages/bizsim-pack/scaffold/AGENTS.md) |
| 宪章预算 | [CHARTER.md](../../../../CHARTER.md) 当前 **133 行**（预算 `135`） | [tests/contracts/doc-contract.spec.mjs](../../../../tests/contracts/doc-contract.spec.mjs#L260-L276) |

## 2. BizSim 模型可见面规模基线（`snapshots/surface/assembled.json`）

| Preset | `patchBytes` | `skillCatalogBytes` | `skillBodyBytes` | `skills` 数 |
|---|---:|---:|---:|---:|
| `lead` | 5,420 | 1,103 | **25,513** | 7 |
| `analyst` | 2,746 | 137 | 965 | 1 |
| `critic` | 2,767 | 158 | 1,041 | 1 |
| `panelist` | 2,247 | 145 | 820 | 1 |
| `validator` | 2,343 | 150 | 1,340 | 1 |
| **合计** | **15,523** | **1,693** | **29,679** | **11** |

- 当前 [recorded-turn.spec.mjs](../../../../tests/evidence/recorded-turn.spec.mjs) 实测 Lead 挂载工具面 `>= 20` 个，但 [recorded-turn-replay.e2e.mjs](../../../../tests/evidence/recorded-turn-replay.e2e.mjs) 仅重放 1 轮回显 `"BIZSIM-LEAD-RECORD-OK"`（零工具调用、零写盘、零子代理）。
- 现成产品轨迹诊断器 [trajectory-diagnose.mjs](../../../../packages/bizsim-pack/src/lib/trajectory-diagnose.mjs) 已实现 7 类 smell：`protected-artifact-write`、`source-tree-fishing`、`tmp-out-of-workspace`、`fs-not-observed-rewrite`、`bash-sleep-polling`、`tool-contract-mismatch`、`gate-thrashing`，但尚未组合为评测评分（无 Minefield 一票清零、无 `first-attempt` 过门率、无 ECG 执行-回答一致校验）。

## 3. `vendor/dsh` 评测与隔离原语纯 Node 22 导入实测

于 `2026-11-29` 在仓库根目录执行纯 Node 22 ESM `import()` 探测（零 Vitest、零修改 `vendor/dsh`），6 个核心预构建包全部直接可用：

| 包路径（`vendor/dsh/packages/...`） | 导入结果 | 关键导出 |
|---|---|---|
| `sdk/client/lib/index.js` | ✅ OK | `DeepSeekHarness`, `HarnessClient`, `HarnessSession`, `JsonRpcResponseError`, `RequestTimeoutError`, `SdkProtocolError`, `TransportClosedError`, `validatedSessionEvent` |
| `test-support/session-snapshot/lib/index.js` | ✅ OK | `captureWorkspaceSnapshot`, `captureExpectedWorkspaceSnapshot`, `assertPersistedSessionVersion`, `assertSessionFixtureVersion`, `formatSystemPromptSnapshot`, `formatToolSchemasSnapshot`, `headerChangeCount`, `latestPersistedSessionPaths`, `EMPTY_WORKSPACE_MARKER` |
| `test-support/llm-replay/lib/index.js` | ✅ OK | `installLlmReplay`, `deriveReplayScript`, `loadSessionScripts`, `parseSessionLog`, `prepareSessionSnapshotFixtureForComparison` |
| `session/session-stats/lib/index.js` | ✅ OK | `apply`, `inject`, `name` |
| `sandbox/sandbox-policy/lib/index.js` | ✅ OK | `SANDBOX_MODES`, `SandboxPolicyService`, `setSandboxMode` |
| `deliverables/workspace-changes/lib/index.js` | ✅ OK | `Config`, `apply`, `inject`, `name` |

## 4. DSH Bundle 原生继承核对（避免重复造轮子）

经核查 `vendor/dsh/packages/bundle/{base,web-app,sdk-minimal}/cordis.patch.yml`：
- **`base` 已默认挂载**：`sandbox-policy`（`@deepseek-ai/dsh-sandbox-policy`）、`spill-policy`（`@deepseek-ai/dsh-spill-policy`）、`tool-result-pruner`（`@deepseek-ai/dsh-compaction-tool-result-pruner`）；
- **`web-app` 额外挂载**：`session-stats`（`@deepseek-ai/dsh-session-stats`）、`workspace-changes`（`@deepseek-ai/dsh-workspace-changes`）；
- **`sdk-minimal` 挂载**：`sandbox-policy`；
- **`packages/bizsim-pack/cordis.patch.yml`**：仅插入 `bizsim-hitl-answerer`、设置默认中文 `locale` 与隐藏 4 项非 BizSim Web Chrome 行，未禁用上述任何 DSH 沙箱/背压/统计/变更捕获能力。
