---
status: 已结
opened: 2026-11-29
type: Task
review: skipped
reviewed: 2026-11-29
reviewer: agent
review_note: direct change_count=0: tests/lib/host/dsh-agent-loop-host.spec.mjs (5/5 in 1148ms), M48-M54 in checks/mutants/run.mjs (54/54 KILLED in checks/mutants/baseline.json), pnpm verify 21/21 + pnpm test:coverage host+client PASS
---

# Issue: 接入 DSH agent-loop-testkit 宿主真轮次测试并补齐五大零变异盲区

## 问题与期望结果

上游实证研究：[test-asset-rationality-and-dsh-native](../../research/2026-11-29-test-asset-rationality-and-dsh-native/README.md)（[Spike 2 实测](../../research/2026-11-29-test-asset-rationality-and-dsh-native/2026-11-29-dsh-spikes-and-owner-plan.md)）。

当前测试资产在宿主运行时与变异体分布上存在两大断层：
1. **宿主侧真实 `AgentLoop` 联调缺失**：BizSim 宿主入口 `packages/bizsim-pack/src/index.js` 挂载了 `tools/pre-execute`（shell/web 越权拦截）、`tools/post-execute`（受保护产物改写与源探测追踪）、`user-questions/request`（headless HITL）、`present` 收据、`session-link`、`bizsim-host.jsonl` 导出等 6 条真实 Cordis 钩子，但此前要么用手工伪造 `ctx.on` 回调单测，要么靠 19.9s 的 TCP 全栈回放，缺少毫秒级真实 `AgentLoop` 组合测试。
2. **变异体分布严重偏科**：现有 47 个变异体中 29 个（61.7%）扎堆在 `src/lib/`，而五大产品子系统几乎裸奔——`src/hitl/`（0 个）、`src/host/`（仅 1 个 / 1,391 行）、`src/cockpit/projection.mjs + studio.mjs`（0 个 / 711 行）、`scripts/bsim/`（仅 1 个 / 2,959 行）、`src/lib/trajectory-diagnose.mjs`（0 个 / 758 行）。

期望结果：
- 落地基于 DSH 原生 `@deepseek-ai/dsh-agent-loop-testkit` + `@deepseek-ai/dsh-loader-smoke` (`runFixtureTurn`) 的进程内宿主真轮次测试套件（纯 Node 22，毫秒级，零 Vitest、零 TCP、零密钥），跑通 BizSim 真实 `src/index.js` 全钩子与真实落盘校验；
- 在 `checks/mutants/run.mjs` 新增 6–8 个覆盖上述五大零变异盲区的高价值定向变异体，全部实测击杀并刷新 `checks/mutants/baseline.json`；
- 按需接入 `dsh-session-snapshot` 对齐 session v4 快照断言，确保不引入第二套假协议解析器。

## 当前情况

- 依赖顺序：**顺位 2 / 4**（建议在顺位 1 卡 [test-coverage-single-pass-and-timer-hygiene](2026-11-29-test-coverage-single-pass-and-timer-hygiene.md) 修红覆盖率账本之后落地，确保新增测试持续拉高覆盖率并保持基线全绿）。
- Spike 2 已实证：纯 Node 22 下 `mountAgentLoopTestDependencies(ctx, { workingDirectory: true })` + `bizsimHost` + `runFixtureTurn` 仅 **197ms** 即可跑完完整 2 步真轮次并验证真实 `web_search` 拦截与 `bizsim-host.jsonl` 落盘。

## 未决问题

无（核心技术路径已由 Spike 2 实证通过）。

## 下一步

新建 `tests/lib/host/` 下的宿主真轮次 spec，补齐五大盲区变异体并跑通 `pnpm test:mutants --record-baseline` 与全量门禁，关闭本卡后推进顺位 3 卡 [dsh-whole-client-test-harness](../../issues/2026-11-29-dsh-whole-client-test-harness.md)。

## 方案与取舍

### 1. 落地 DSH 原生 `AgentLoop` 宿主集成测试（`spec` lane）
- 在 `tests/lib/host/` 下新建 `dsh-agent-loop-host.spec.mjs`（并同步登记到 `tests/lib/README.md` 与 `pnpm test:census`），复用 Spike 2 实证模式：
  - 使用 `vendor/dsh/packages/test-support/agent-loop-testkit/lib/index.js` + `loader-smoke/lib/index.js` (`runFixtureTurn`) + 真实 `packages/bizsim-pack/src/index.js`；
  - 用例覆盖至少 5 条真实宿主接缝：
    1. **Web 越权拦截 + 落盘**：restricted run 下模型调 `web_search` / 未授权 `web_fetch` → `tools/pre-execute` 阻断工具执行、错误文本回流第 2 步模型上下文、`bizsim-host.jsonl` 落盘 `egress.deny`；
    2. **Shell 越权拦截**：restricted run 下模型调 `bash` 执行链式命令（`./bin/bsim status && curl ...`）被阻断，合法 `./bin/bsim status` 放行；
    3. **Protected artifact / source-fishing 观测 + 脱敏**：模型尝试改写 `VALIDATE.md` 或携带 `sk-...`/`Bearer ...` 参数时，`bizsim-host.jsonl` 记录告警且敏感串 100% 脱敏；
    4. **Headless HITL 应答**：`user-questions/request` 从真实 `human/ANSWERS.json` 返回结构化回答并记入 `bizsim:hitl` 日志；
    5. **HMR / Fiber 干净卸载**：`bizsimFiber.dispose()` 后钩子不再触发、无泄漏监听器。
  - **边界铁律**：不把 `vendor/dsh` 依赖引入 `packages/bizsim-pack/`（`host-boundary` 门禁）；仅在 `tests/` 中消费 `vendor/dsh` 测试台；不使用 `dsh-llm-mock-server` 去重复测 DSH 自己的 LLM 适配器重试。

### 2. 补齐五大零变异盲区（新增 `M48–M54` 左右，共 6–8 个）
- 在 `checks/mutants/run.mjs` 新增覆盖以下子系统的精准变异体（每个对应一个快速 `.spec.mjs` 或极薄 `.e2e.mjs` 套件，确保单变异击杀耗时 < 2s）：
  1. `packages/bizsim-pack/src/hitl/egress.mjs` — web 越权或 shell 链式命令放行漏洞（由 `dsh-agent-loop-host.spec.mjs` 击杀）；
  2. `packages/bizsim-pack/src/hitl/answers.mjs` — headless HITL 应答校验绕过（由 `dsh-agent-loop-host.spec.mjs` 或 `tests/hitl/` 击杀）；
  3. `packages/bizsim-pack/src/host/trace-log.mjs` — 密钥脱敏失效或 `isProtectedBashWrite` 漏检（由 `dsh-agent-loop-host.spec.mjs` 或 `trace-log.spec.mjs` 击杀）；
  4. `packages/bizsim-pack/src/host/default-workspace.mjs`（或 `credentials.mjs`）— 路径越界/回退 `~/.dsh` 泄漏；
  5. `packages/bizsim-pack/src/cockpit/projection.mjs` 或 `studio.mjs` — 决策台聚合/敏感性投影错误；
  6. `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` — 轨迹诊断核心缺陷判别漏报；
  7. `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` — 环境体检关键失败项误报通过。
- 先做非破坏性验证确认每个新变异体单点 `from` 唯一匹配且必红，再按仓库标准提交节奏在干净工作树跑 `pnpm test:mutants --record-baseline` 全量击杀（预计 54/54）并提交 `checks/mutants/baseline.json`。

### 3. 防偏航护栏（`/goal` 执行纪律）
- **严禁修改 `vendor/dsh/`**；`source tools/dev/env.sh` 隔离 `DSH_HOME=runtime/harness-home`；
- 新增测试文件必须同步更新 `tests/lib/README.md`（过 `doc-maps` 门禁）并运行 `pnpm test:census`（过 census 门禁）；
- `checks/mutants/run.mjs` 提交前确保所有新增 `from` 字符串在目标文件中恰好命中 1 处；
- 记录基线 `pnpm test:mutants --record-baseline` 必须在干净工作树运行，单独一笔 commit 提交 `checks/mutants/baseline.json`。

## 验收标准

- **AC1（宿主真实 `AgentLoop` 套件）**：`tests/lib/host/` 新增 `dsh-agent-loop-host.spec.mjs`，通过 DSH 真实 `agent-loop-testkit` + `runFixtureTurn` 覆盖上述 5 条宿主接缝，单套件耗时 < 1.5s，全绿 0 skip。
- **AC2（五大盲区全部破零）**：`checks/mutants/run.mjs` 新增 ≥ 6 个变异体，覆盖 `src/hitl/`、`src/host/`（非 `workspace.mjs`）、`src/cockpit/projection.mjs` 或 `studio.mjs`、`src/lib/trajectory-diagnose.mjs`、`scripts/bsim/commands/doctor.mjs`，全部在 `pnpm test:mutants --record-baseline` 下 100% KILLED。
- **AC3（边界与文档地图全绿）**：`pnpm verify`（含 `host-boundary`、`doc-maps`、`vendor` 21/21）、`pnpm openspec:check`、`pnpm typecheck` 全部通过。
- **AC4（全量回归与覆盖率全绿）**：`pnpm test` 与 `pnpm test:coverage`（host + client）100% PASS。
- **AC5（收口规范）**：干净树提交（代码/测试提交 + 独立 mutation baseline 提交），本卡通过 `pnpm backlog:move` 归档为 `已结` 且逐项核销 `AC1..AC5`。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: adds host-seam integration specs and mutation-baseline corpus with zero product contract change
- not_split_because: the DSH AgentLoop host harness directly kills the new src/hitl and src/host mutants and belongs in one verification slice
- landing_order: 2 of 4 (after Card 1 green coverage baseline)

## 落地关联

- AC1: `tests/lib/host/dsh-agent-loop-host.spec.mjs`（5 个真实 DSH `AgentLoop` + `runFixtureTurn` 多步宿主联调用例，1,148ms < 1.5s，0 skip；已登记 `tests/lib/README.md` 与 `checks/test/suite-census.json` 207 suites，commit `560898aa`）
- AC2: `checks/mutants/run.mjs` 新增 7 个定向变异体 `M48–M54` 覆盖 `src/hitl/egress.mjs`、`src/hitl/answers.mjs`、`src/host/trace-log.mjs`、`src/host/default-workspace.mjs`、`src/cockpit/studio.mjs`、`src/lib/trajectory-diagnose.mjs`、`scripts/bsim/commands/doctor.mjs`（配 `tests/installation/setup-doctor-boundaries.e2e.mjs` `pack-selected` 负例，commit `4c3769fa`），实跑 `pnpm test:mutants --record-baseline` 54/54 KILLED 并写入 `checks/mutants/baseline.json`（commit `b72c36de`）
- AC3: `pnpm verify`（21/21 PASS，含 `host-boundary`、`doc-maps`、`vendor`）、`pnpm openspec:check` PASS、`pnpm typecheck` PASS
- AC4: `pnpm test:coverage` 单遍 207 suites 0 fail / 0 skip，补齐 `tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/contracts/defensive-coverage.spec.mjs` 确定性覆盖后 `coverage: PASS (host, 96 file(s))` + `coverage: PASS (client, 31 file(s))`（commits `81ddb51c`、`97790c24`）
- AC5: 代码/测试提交与独立基线提交均在干净树完成，本卡经 `pnpm backlog:move 2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots --status 已结` 归档收口

## 落地关联

- change: none (direct: adds host-seam integration specs and mutation-baseline corpus with zero product contract change)
