---
status: 已结
opened: 2026-11-29
type: Task
review: agent
reviewed: 2026-11-29
reviewer: subagent:1cd2494c-9f9a-49d9-b842-fa57c10007cf
review_note: APPROVED by subagent:1cd2494c-9f9a-49d9-b842-fa57c10007cf; AC1: probes/analyze/escape-rate.mjs + tests/checks/analyze/escape-rate.test.mjs; AC2: checks/test/run.mjs + checks/report/junit.mjs + checks/quality/baseline-guard.mjs + checks/gates/baseline-guard.mjs + tests/checks/gates/baseline-guard.test.mjs + tests/checks/test/executed-guard.test.mjs; AC3: tests/evidence/recorded-turn-replay.e2e.mjs + tests/evidence/recorded-turn.spec.mjs + tests/lib/evidence/trajectory-interrupted.spec.mjs; AC4: docs/engineering/testing.md + CHARTER.md; AC5: pnpm verify (22 gates) + pnpm test (1895 cases) + pnpm test:coverage + pnpm openspec:check PASS
---

# Issue: 收口测试资产逃逸率账本、基线防松动门禁与 DSH session-snapshot 对齐

## 问题与期望结果

上游研究：[2026-11-29-test-strategy-harness-and-agent-eval](../research/2026-11-29-test-strategy-harness-and-agent-eval/README.md) · 宪章落点：[CHARTER.md §14](../../../CHARTER.md) + [openspec/policies/agent-eval-and-harness.md](../../../openspec/policies/agent-eval-and-harness.md)。

首轮测试治理（[2026-11-29-test-asset-rationality-and-dsh-native](../research/2026-11-29-test-asset-rationality-and-dsh-native/README.md)）已修完覆盖率单遍采集、宿主 `agent-loop-testkit`、`M48–M54`、整机客户端与 E2E 瘦身，但在 RE-01“不自欺量尺与防同上下文改卷”以及 DSH 原生快照对齐上仍留有三处具体缺口：
1. **缺少带分母的缺陷逃逸归因账本**：仓库已累计 311 张归档 Bug 卡（`_backlog/_archive/bugs/`），但没有只读分析器按缺陷严重度、穿透防线（`## 本该红的检查`）、回归去向（`spec` / `e2e` / `mutant` / `checks`）统计真实逃逸分布，导致测试投资仍偏凭体感。
2. **缺少“防同上下文放宽基线”与 `executed_tests > 0` 防空跑硬断言**：Coding Agent 改功能代码时若顺手调大 `coverage-baseline.json` 的 `maxUncovered`、降低 `branchFloor`、删减用例后重跑 `pnpm test:census` 洗白 `suite-census.json`、减少 `mutants/baseline.json` 数量或调高 `complexity-budget.json` 上限，当前没有专门检测把“放宽基线”显性拦红或标记为受保护变更；同时 `checks/test/run.mjs` 尚未在收尾对实际执行用例数做显式 `> 0` 断言。
3. **`recorded-turn-replay` 未消费 DSH `dsh-session-snapshot` 原生断言，且缺少中断轮次诊断用例**：`recorded-turn-replay.e2e.mjs` 仍靠手写 JSONL 校验，未复用 `vendor/dsh` 原生 `@deepseek-ai/dsh-session-snapshot`（纯 Node 22 已实测可直导）；`dsh-llm-mock-server` 也未在 BizSim 诊断面用于验证中断流对 `trajectory-diagnose.mjs` 的确定性识别。

期望结果（Goal）：
- 落地只读历史缺陷逃逸归因分析器（`probes/analyze/`，`show` 面）与测试资产组合口径收口（`docs/engineering/testing.md` 补齐反 flake 铁律与逃逸率量尺）；
- 落地**基线防放宽检测器**（`checks/gates/`，检测 `coverage-baseline.json`、`suite-census.json`、`mutants/baseline.json`、`complexity-budget.json` 相对 `HEAD`/基准的放宽方向，除非带显式允许标记/独立评审）与 `checks/test/run.mjs` 的 `executed_tests > 0` 硬断言，全部配齐负例单测；
- 将 `recorded-turn-replay` 对齐 DSH `@deepseek-ai/dsh-session-snapshot` 原生断言，并补 1 条基于 `@deepseek-ai/dsh-llm-mock-server` 的中断轮次诊断 spec（仅测 BizSim 诊断面，不重复测 DSH 重试）；
- 将 `CHARTER.md §14` 的 `Detector:` 补上已落地的基线防松动与非空执行检查，并相应收窄 `Limit:`。

## 当前情况

- 依赖顺序：**顺位 1 / 3**（无前置依赖，可立即由 `/goal` 独立落地）。
- 实测基线：`HEAD 62886052`，208 套件 / 2,007 静态 `test(` 计数，54/54 变异体，311 张归档 Bug 卡；`vendor/dsh/packages/test-support/session-snapshot/lib/index.js` 纯 Node 22 导入通过。

## 未决问题

无（所有路径、门禁边界与面分类均已核对 `docs/engineering/surfaces.md` 与 `tests/contracts/doc-contract.spec.mjs`）。

## 下一步

按下方方案顺序实现只读逃逸率分析器、基线防放宽检查与非空执行断言、DSH `session-snapshot` 对齐与文档/宪章回填，完成独立审查后结卡归档，推进顺位 2 卡 [2026-11-29-dsh-native-bizsim-agent-eval-mvp](2026-11-29-dsh-native-bizsim-agent-eval-mvp.md)。

## 方案与取舍

### 1. 只读缺陷逃逸归因分析器（在 `probes/analyze/` 下新增 `escape-rate.mjs`，`show` 面）
- 读取 `_backlog/_archive/bugs/`（及活跃 `_backlog/bugs/`），解析 frontmatter（`severity`、`status`、`opened`、`fix`）与正文 `## 本该红的检查` / `- 永久回归:`，按时间窗（近 30 天 / 全部）与缺陷族输出：
  - 总数、P0/P1 占比、带 `## 本该红的检查` 占比、带永久回归坐标占比、以及回归落点车道分布（`spec` / `e2e` / `checks` / `mutant` / 未标注）；
  - 支持 `--json` 输出；遵守 `probes/analyze/` 契约：默认退出 0（只读观察报表，不写入任何持久状态，不进 `pnpm verify` 阻塞门）；
  - 注册至 `probes/analyze/README.md` 与 `package.json`（如 `pnpm probe:escape-rate`），在 `tests/checks/analyze/` 下配 `escape-rate.test.mjs` 单测。

### 2. 基线防松动门禁 + `executed_tests > 0` 防空跑
- 在 `checks/test/run.mjs` 结束时硬校验实际执行的测试总数 `executedTests > 0`（对任意非空车道均成立；0 条执行强制非零退出并报明原因），在 `tests/checks/test/` 补负例单测验证空过滤/空套件必红；
- 在 `checks/quality/` 新增纯谓词模块 `baseline-guard.mjs`（或在 `checks/gates/` 注册独立门禁/挂入 `verify`）：对比基准 JSON 与当前 JSON，自动检测四类**单向放宽**：
  1. `coverage-baseline.json`：`branchFloor` / `clientBranchFloor` 下降、`lineAllowance` / `clientLineAllowance` 上升、或已有文件 `maxUncovered` 增大 / 新增无 `reason`+`remove` 的 `ignore`；
  2. `suite-census.json`：已有套件被删除或静态 `tests` 计数下降（非文件重命名转移）；
  3. `mutants/baseline.json`：`total` 下降、`killed < total` 或 `survivors.length > 0`；
  4. `complexity-budget.json`：`max` 增大或已有豁免函数复杂度上升。
- 放宽行为默认输出清晰修法提示（说明属于受保护基线变更，须经独立评审或显式环境变量/清单豁免），配完整负例单测在 `tests/checks/gates/`；
- **取舍**：放宽检测做成纯函数对比（支持 `--base <ref>` 对比 `HEAD`/`origin/main`），在 `pnpm verify` 中默认仅检查静态不变量（如 `survivors` 为空、`killed === total`、`ignore` 须有理由），在 `diff` 模式或 CI PR 检出任何基线回退即打红并提示需人工独立确认，避免误伤正常增量刷新。

### 3. 对齐 DSH `session-snapshot` 与中断流诊断用例
- 在 `tests/evidence/recorded-turn-replay.e2e.mjs`（及 `recorded-turn.spec.mjs`）引入 `vendor/dsh/packages/test-support/session-snapshot/lib/index.js` 的 `assertPersistedSessionVersion` / `captureWorkspaceSnapshot`（验证重放后 workspace 零意外文件改动 `Mb = 0`）替换部分手写校验，减少与宿主 v4 格式漂移；
- 在 `tests/lib/evidence/` 补 1 条基于 `vendor/dsh/packages/test-support/llm-mock-server/lib/index.js`（或确定性截断会话夹具）验证 `trajectory-diagnose.mjs` 在中断/不完整流下不崩溃且如实输出诊断结果的 `.spec.mjs` 用例（严格只测 BizSim 诊断逻辑，不重复测 DSH 适配器重试）。

### 4. 文档与宪章同步（遵守 `doc-contract` 零存量数字规则）
- 更新 `docs/engineering/testing.md`：补齐“逃逸率台账入口（点名命令，不写死数字）”、“基线防松动原则”以及 DSH 反 flake 铁律（禁止靠加 sleep、盲目重试、弱化断言掩盖不稳定）；
- 更新 `CHARTER.md §14`（严格守住 `≤135` 行预算！）：将已落地的 `executed_tests > 0` 与 `baseline-guard` 从 `Limit:` 移入 `Detector:`。

### 5. 防偏航护栏（`/goal` 执行纪律）
- **严禁修改 `vendor/dsh/`**；**严禁在 `packages/bizsim-pack/` 中 import `vendor/dsh`**（`host-boundary`）；
- **严禁在 `docs/` 或 `CHARTER.md` 写死仓库存量数字**（如 `311 bugs` / `208 suites`，会触发 `doc-contract.spec.mjs` 失败），改写命令入口；
- **严禁把 `docs/` 里的 Markdown 链接指向 `_backlog/`**（`doc-contract.spec.mjs` 禁止）；
- 新增 `probes/analyze/` 或 `tests/checks/` 文件必须同步更新对应 `README.md`（过 `doc-maps`）与 `pnpm test:census`；
- 本卡触碰 `checks/gates/` 与 `CHARTER.md`，按 `_backlog/AGENTS.md` 结卡时**必须**由 `review: user` 或独立 `reviewer: subagent:<id>` 审查，禁止裸 `agent` 自审。

## 验收标准

- **AC1（历史缺陷逃逸归因只读分析器）**：在 `probes/analyze/` 下新增 `escape-rate.mjs`，可只读扫描 `_backlog/_archive/bugs/` 并输出文本与 `--json` 逃逸归因报表（含总分母、严重度、`本该红的检查` 覆盖率、回归车道分布），默认退出 0，在 `tests/checks/analyze/` 下配 `escape-rate.test.mjs` 全绿。
- **AC2（防空跑与基线防松动门禁）**：`checks/test/run.mjs` 对 `executedTests === 0` 非零失败；`baseline-guard` 对 4 类基线放宽（覆盖率降底线/增未覆盖、census 净减用例、mutants 减总数或存 survivor、complexity 涨上限）全部有负例单测证明红→绿。
- **AC3（DSH `session-snapshot` 对齐与中断诊断）**：`tests/evidence/recorded-turn-replay.e2e.mjs` 复用 `dsh-session-snapshot` 验持久化版本与零旁路改动；`tests/lib/evidence/` 新增中断流诊断用例全绿且不触碰 `vendor/dsh`。
- **AC4（文档与宪章同步）**：`docs/engineering/testing.md` 吸收逃逸率口径与反 flake 禁令；`CHARTER.md §14` 更新 `Detector:` / `Limit:` 且保持总行数 `≤135`。
- **AC5（全量门禁与独立审查收口）**：`pnpm verify`（21/21 + 新检查）、`pnpm test`、`pnpm test:coverage`（host + client）、`pnpm openspec:check` 全绿；经 `user` 或独立 `subagent:<id>` 审查后通过 `pnpm backlog:move` 归档为 `已结` 并逐项核销 `AC1..AC5`。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: adds read-only escape-rate analyzer, baseline-relaxation & non-zero test guards, DSH snapshot alignment, and testing/charter doc sync without changing shipped runtime behavior
- not_split_because: all four slices close the RE-01 test-asset honesty loop on repo tooling/tests/docs in one cohesive pass
- landing_order: 1 of 3

## 落地关联

- change: none (direct: adds read-only escape-rate analyzer, baseline-relaxation & non-zero test guards, DSH snapshot alignment, and testing/charter doc sync without changing shipped runtime behavior)
