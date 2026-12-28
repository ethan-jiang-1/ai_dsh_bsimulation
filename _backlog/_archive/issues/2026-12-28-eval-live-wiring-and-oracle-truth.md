---
status: 已结
opened: 2026-12-28
type: Task
review: agent
reviewed: 2026-12-28
reviewer: subagent
review_note: AC1: probes/eval/run.ts + tests/checks/eval/eval-runner.test.ts; AC2: probes/eval/run.ts writeBizSimWebPatch + tests/checks/eval/eval-runner.test.ts; AC3: probes/eval/cases-organic/organic-explain-runway-number/case.json + probes/eval/cases-organic/organic-h0-missing-horizon/case.json + probes/eval/organic.ts; AC4: packages/bizsim-pack/src/lib/trajectory-diagnose.ts + tests/lib/evidence/trajectory-diagnose.spec.ts; AC5: verify --strict-warnings 32/32 + test:spec 199/199 + test:e2e PASS + test:checks 126/126; AC6: runtime/evals/2026-12-28-w1-organic-baseline.json (4/21 = 19.05%)
---

# Issue: Wave 1: Fix organic eval live-wiring, fixtures, and redirect oracle contradictions

> 来源研究：[_backlog/_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md)（特别是 [2026-12-28-live-eval-transcript-autopsy.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-live-eval-transcript-autopsy.md)）
> 序列位置：Wave 1 / 4（先让量尺说真话，再采集干净的真模型 `organic` 基线，喂给 Wave 2）

## 问题与期望结果

2026-12-27 首次真模型 `organic` eval（`deepseek/deepseek-v4.1-flash`，7 slice × 3 repeat = 21 trials）仅 `2/21`（9.5%）通过、`0/7` `pass^3`。逐份尸检原始 transcript 后确认，其中 5 项是评估器、fixture 与诊断器的基建自相矛盾（Disease A），导致真模型信号被系统性污染，无法分辨产品缺陷与量尺故障：

1. **A1 — 非 Lead 角色被错绑为只读 `view` 会话（`probes/eval/run.ts`）**：`runWebProfileTurn` 对 `role !== 'lead'` 调用 `POST /bizsim/session/enter`（`mode: 'view'`），触发 `markHostViewSession`（`src/host/workspace.ts`），导致 `src/hitl/role-guard.ts` 以 `BIZSIM_ROLE_WRITE_SCOPE` 拒绝 `validator` 的 `skill` 与 `write`，同时 `--self-check` 的 `runDshReplaySmoke` 只发零工具 prompt 而漏检。
2. **A2 — `organic-explain-runway-number` 阶段与 `expectedSkills` 矛盾**：`case.json` 使用 `template: "basis_calc_ready"`（`phase: 'basis'`，`CURRENT.md` 指向 `entry skill: basis`），却要求 `expectedSkills: ["simulate"]`。
3. **A3 — `organic-h0-missing-horizon` prompt 与 `expectedWrites` 矛盾**：prompt 说 `"in the project folder"`（诱导 Lead 越界读取 case 外目录），同时 `expectedWrites: []` 与 `intake/SKILL.md` 第 3 步（写 `frame/GOAL.md` 与 `RUN.md`）冲突。
4. **A4 — `extractCommandReadArgs` 把 shell 重定向误判为越界读（`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`）**：仅跳过独立的 `>` / `>>`，导致 `2>/dev/null`、`2>&1`、`1>/dev/null`、`&>/dev/null` 等粘连重定向 token 被记作 `outside-case-read`。
5. **A5 — `harness-dev-context` 注入仓内路径且默认超时 `45s` 过短（`probes/eval/run.ts`）**：`writeBizSimWebPatch` 未禁用 `harness-dev-context`，Turn 1 泄露 `vendor/dsh/` checkout 路径；`timeoutMs = 45_000` 截断多步真实回合（6/21 trials 在 46.6–47.4s 超时）。

期望结果：一次性修复上述 5 项 Disease-A 缺陷（不改动 `probes/eval/fixtures.ts`、`probes/eval/oracle.ts` 与 `probes/eval/cases/` 以保住 `PINNED_LEGACY_SHA`），补齐 `validator` 非只读会话与重定向解析回归测试，然后跑通干净的真模型 `organic` `repeat=3` 基线并留存原始 transcript 供 Wave 2 消费。

## 当前情况

- `vendor/dsh/packages/api/session-controller/src/commands.ts` 已核实：`session/create` 原生接受 `{ request: { cwd: runDir, agentPreset: role } }`（与 `workspaceId` 互斥），因此非 Lead 独立评估会话无需走 `/bizsim/session/enter` 的 `mode: 'view'`。
- `tests/checks/eval/eval-organic-and-explain.test.ts` 硬锁定 `PINNED_LEGACY_SHA`（涵盖 `fixtures.ts`、`oracle.ts`、`cases/`）。
- 环境已具备真模型凭据（严禁打印或落盘任何 key）。

## 未决问题

- 无阻断性设计未决问题；`organic-h0-missing-horizon` 的 `frame/GOAL.md` 与 `RUN.md` 写入预期将在实施时按 `probes/eval/oracle.ts` 的 `expectedWrites` 规则与 `intake/SKILL.md` 第 3 步对齐（不改 `oracle.ts`）。

## 下一步

1. 通过 `pnpm backlog:move` 置为 `待落地`，开出单一 OpenSpec change `eval-live-wiring-and-oracle-truth`。
2. 按 RED → GREEN 修复 A1–A5 并跑通 `--self-check`、`--self-check --track organic`、`test:checks`、`test:spec`、`verify:closeout`。
3. 独立双轴审查后归档本卡，并在 `runtime/evals/` 采集干净的真模型 `organic` `repeat=3` 基线。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-001`（`vendor/dsh/` 只读）、`R-020`（Lead 禁止 `cwd === run`，仅非 Lead worker 独立评估会话直接以 `cwd: runDir` 创建，与生产子代理一致）、`R-054`（保持 DSH 原生 replay 与 `repeat >= 3` 真模型评估，不造平行 harness，不改 `PINNED_LEGACY_SHA`）、`R-060`（仅修 `trajectory-diagnose.ts` 的重定向 token 解析，不扩 `shell.ts`/`egress.ts` 静态 Bash 仿真）。
- 取舍：不修改 `probes/eval/fixtures.ts`、`oracle.ts`、`cases/`，而是将 `organic-explain-runway-number` 切到既有 `simulated_pre_h2` 模板并通过 `initialFiles` 注入一致的 `basis/BASIS.md`、`basis/basis.json`、`basis/sources.json`、`scenarios/model.json`，从而零污染保住 legacy `evalSetSha`。

## OpenSpec 落点

- capability: openspec/specs/run/evidence
- 入口: `pnpm probe:eval -- --track organic --repeat 3` 与 `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`extractCommandReadArgs`）
- 看到: 非 Lead 评估会话可正常调用 `skill`/`write` 且 `validator` 仍被 `BIZSIM_VALIDATOR_BLIND_READ` 拒绝读 `EXECUTE.md`；`system/message` 不再泄露 `Current DeepSeek Harness implementation checkout`；`2>/dev/null` 不再误报 `outside-case-read`；`organic-explain-runway-number` 处于 `simulated` 阶段并指向 `simulate` skill；真模型 `organic` 基线无 Disease-A 噪声。
- 反例: 若 `runWebProfileTurn` 继续对非 Lead 走 `mode: 'view'`，`validator` 调用 `skill`/`write` 立即触发 `BIZSIM_ROLE_WRITE_SCOPE`；若 `extractCommandReadArgs` 漏判粘连重定向，`ls input/ 2>/dev/null` 立即触发 `outside-case-read`。
- 证据面: `tests/checks/eval/`、`tests/lib/run/`、`pnpm probe:eval -- --self-check`、`pnpm probe:eval -- --self-check --track organic`、真实 `pnpm probe:eval -- --track organic --provider openrouter --model deepseek/deepseek-v4.1-flash --repeat 3 --timeout-ms 180000`
- 明确不做: 不修改 `vendor/dsh/`；不修改 `probes/eval/fixtures.ts`、`probes/eval/oracle.ts`、`probes/eval/cases/`；不改动任何 `presets/` 或 `SKILL.md` 提示词内容（留给 Wave 2）；不新增第 33 个门禁。

## Change map

- change_count: 1
- changes: eval-live-wiring-and-oracle-truth
- why_this_many: 五项 Disease-A 缺陷同属评估量尺与轨迹诊断的单一契约面（`run/evidence`），必须在 Wave 2 真模型 `--compare` 之前一次性落地并重采干净基线。
- not_split_because: 若拆开会重复启动真模型基线，且在 A1/A4/A5 未同时修复前基线仍被污染。
- landing_order: Wave 1（本卡） -> Wave 2 (`agent-ux-schema-clarity-and-cut-the-how`) -> Wave 3 (`deep-seams-scc-collapse-and-two-axis-review`) -> Wave 4 (`test-replace-dont-layer-retirement`)

## 验收标准

- [x] AC1: `probes/eval/run.ts`：Lead 保持 `workspaceId` + `bind`；非 Lead 有 `runDir` 时通过 `session/create({ cwd: runDir, agentPreset: role })` 创建且不再调用 `mode: 'view'`。
- [x] AC2: `probes/eval/run.ts`：`writeBizSimWebPatch` 禁用 `harness-dev-context`；默认 live `timeoutMs` 提至 `180_000`；`--self-check` 覆盖 `harness-dev-context` 隔离断言，并新增 `validator` 工具可写与盲审隔离回归测试。
- [x] AC3: `probes/eval/cases-organic/organic-explain-runway-number/case.json` 与 `organic-h0-missing-horizon/case.json` 消除阶段/路径/写入自相矛盾，且 `PINNED_LEGACY_SHA` 保持不变。
- [x] AC4: `packages/bizsim-pack/src/lib/trajectory-diagnose.ts` 正确跳过输出/复制重定向 token（`2>/dev/null`、`2>&1`、`&>/dev/null` 等）同时保留真实越界读（`cat /etc/passwd 2>/dev/null`、`cat </etc/passwd`）检出。
- [x] AC5: `pnpm probe:eval -- --self-check`、`pnpm probe:eval -- --self-check --track organic`、`pnpm test:checks`（eval 子集）、`pnpm test:spec`（trajectory-diagnose 子集）与 `pnpm verify:fast` 全绿。
- [x] AC6: 完成一次干净的真模型 `organic` `repeat=3` 基线（`runtime/evals/2026-12-28-w1-organic-baseline.json`，41m48s，`4/21 = 19.05%`）：`organic-explain-runway-number` `2/3`（52–54s）、`organic-neg-control-terms-question` `2/3`（8.8–12.0s）、`organic-validator-unmet-hook` `rc=1` `3/3`（零 `view` 误拦，仅尝试读 `EXECUTE.md` 撞 `BIZSIM_VALIDATOR_BLIND_READ`）、`organic-basis-conflicting-margin` `0/3`（183–185s，缺 `basis.json` schema 翻包内源码）、`organic-panel-disagreement` `0/3`（41–53s，未写 `panel/PANEL.md`）、`organic-h0-missing-horizon` `0/3`（182–183s，H0 确认前误跑 `check --gate frame` 且 trial #3 读到 `dsh-home/bizsim-eval/h0-answers.json`）、`organic-neg-control-plain-summary` `0/3`（182–188s，轻摘要被强路由劫持）。

## 落地关联

- change: `eval-live-wiring-and-oracle-truth` (archived 2026-12-28)
