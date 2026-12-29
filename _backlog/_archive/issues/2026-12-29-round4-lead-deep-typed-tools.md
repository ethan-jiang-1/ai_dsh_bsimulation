---
status: 已结
opened: 2026-12-29
type: Feature
review: agent
reviewed: 2026-12-29
reviewer: subagent:344beb0a-29d4-4b07-b85d-45e34dfa282c
review_note: Dual-axis review approved (Spec subagent:344beb0a-29d4-4b07-b85d-45e34dfa282c, Standards subagent:3f39f91d-d776-47df-8139-34643ac86190). AC1: probes/eval/cases-organic/organic-neg-control-plain-summary/case.json + tests/checks/eval/eval-organic-and-explain.test.ts (archived in eval-plain-summary-fixture-truth). AC2: packages/bizsim-pack/src/host/{deep-tools,typed-tools}.ts (bizsim_case, bizsim_project, bizsim_transition via execFile shell:false, timeout 60s, signal, zero deps R-003, bsim sole writer R-019). AC3: typed-tools.ts + role-guard.ts:48 + tests/lib/host/host-typed-tools.spec.ts (empty-workspace, 4 workers, spoofed subagent, viewer deferral -> BIZSIM_TOOL_ROLE_DENIED, BUG-771 refusal). AC4: retry-breaker/tool-trace-rules/trajectory-diagnose/probes/eval/oracle.ts + eval-oracle.test.ts + trajectory-diagnose.spec.ts + mutants 9/9 killed (M50,M53,M70-M75,M83). AC5: tests/lib/host/host-typed-tools.spec.ts :: Lead completes full BizSim lifecycle via the 7 typed tools with zero bash calls (bashCalls=0, status=accepted_working_view). AC6: presets/lead/preset.patch.yml (totals.patchBytes=16436/16500), docs/architecture/roles-and-pev.md, openspec/triggers.md (T-037), snapshots/surface + extension-catalog + lead-short sidecars refreshed, docs/reference/spec-trace.md synced post-archive, verify:closeout 32/32 + 400/400 (3827/3827) + test:page PASS; live model eval BLOCKED per R-054.
---

# Issue: Round 4 Track 3a：Lead 深 Typed Host Tools、零 Bash 全生命周期离线闭环与 plain-summary 夹具真值

> 来源研究：[2026-12-29-what-and-eval-round4-bug-engine-remediation](../../research/2026-12-29-what-and-eval-round4-bug-engine-remediation/README.md)

## 问题与期望结果

5 个 preset 中只有 `presets/lead/preset.patch.yml` 挂载 `@deepseek-ai/dsh-tool-bash`（4 个 worker 均为零 `tool-bash`，`R-014`）。W2 真实模型 21 份 transcript 证实：119 次 `bash` 调用中有 **73 次（61.3%）是非 `bsim` shell 滥用**，**15/22（68.2%）** 的 `outside-case` / `ANSWERS.json` / `/tmp` 越界经由 `bash`，**0/119** 需要通用 shell，且 46 次 `bsim` 调用里 31 次只是在重复调用已有 typed tool 的 `check`/`status`。与此同时，`packages/bizsim-pack/src/lib/shell.ts`（2,809 行，89% fix 率）与 `packages/bizsim-pack/src/hitl/egress.ts` bash 段（~1,025 行）构成全仓 #1 缺陷工厂。此外，`probes/eval/cases-organic/organic-neg-control-plain-summary/` 仍存在 Disease-A 夹具 prompt 错位（写 "draft deck" 却只给 3 行 `input/BP.md`）。

期望：**先修 `plain-summary` 夹具真值；再在 `packages/bizsim-pack/src/host/typed-tools.ts` 新增 3 个领域聚合的深 typed host tools（`bizsim_case`、`bizsim_project`、`bizsim_transition`，与现有 4 个合成 7 工具闭集覆盖 Lead 全部 16 个 `bsim` 动词），通过 `shell: false` 的 `execFile` 委派给包内规范 `bsim` CLI（严守 `R-019` / `CHARTER.md` §2 单写者契约）；以离线确定性测试证明零 `bash` 跑通全生命周期；并在 `openspec/triggers.md` 登记 `T-037` 将 Track 3b（卸载 `tool-bash` 与退役 ~3,834L 静态 Bash 仿真器）严格挂在有凭据 `repeat >= 3` 真模型实测门控之后。**

## 当前情况

- `packages/bizsim-pack/src/host/typed-tools.ts`（913 行）已提供 `bizsim_calc`、`bizsim_state`、`bizsim_check`、`bizsim_enter_case`。
- `packages/bizsim-pack/scripts/bsim/cli-main.ts` 已集中注册全部规范 CLI 命令；`packages/bizsim-pack/src/host/retry-breaker.ts`、`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`、`packages/bizsim-pack/src/lib/tool-trace-rules.ts` 与 `probes/eval/oracle.ts` 目前尚未识别新 typed tools。
- 本机无 `DEEPSEEK_API_KEY` / `DSH_API_KEY`，真模型 `pnpm probe:eval` 当前 `BLOCKED`（守死 `R-054`，不宣称提分，不盲卸 `tool-bash`）。

## 未决问题

- 无。`R-019` 单写者委派方式、深工具分组与 `T-037` 门控边界已由 Owner 定案。

## 下一步

1. 在 Track 2 归档后，先执行 `pnpm openspec:new eval-plain-summary-fixture-truth --issue 2026-12-29-round4-lead-deep-typed-tools --no-spec`，落地 AC1 并归档（不加 `--issue`）。
2. 再执行 `pnpm openspec:new lead-deep-typed-tools-zero-bash-loop --issue 2026-12-29-round4-lead-deep-typed-tools`，携 `platform/host-runtime` 与 `agent/orchestration` 窄 spec delta 落地 AC2–AC6，经独立 subagent 双轴审查后关闭归档本卡（归档后同步补齐 `docs/reference/spec-trace.md` 证明行）。

## 方案与取舍

- 已核对 `openspec/rejected/agent.md`（`R-014`, `R-015`, `R-018`）、`openspec/rejected/run.md`（`R-019`, `R-060`）、`openspec/rejected/platform.md`（`R-003`）、`openspec/rejected/repo.md`（`R-054`, `R-062`）、`openspec/triggers.md`（`T-032`, `T-034`）—— 全部对齐无冲突。
- **关键架构取舍**：既不从宿主钩子直写 `state.json`（违背 `R-019` / `CHARTER.md` §2），也不暴露 16 个浅薄 1-to-1 工具（撑爆 schema）；用 3 个深工具将结构化 JSON 校验后以 `execFile(process.execPath, [bsimCliPath, ...canonicalArgv], { shell: false })` 委派给规范 `bsim` CLI，零 shell 注入、零逻辑重复、`bsim` 保持唯一写者并强化 `CHARTER.md` §17（零审批卡）。
- **严守 `R-054`**：本卡不卸载 `tool-bash`、不删 `shell.ts`；通过 `openspec/triggers.md` 的 `T-037` 把 Track 3b 绑定在有凭据 `repeat >= 3` 真模型对照证据上。

## OpenSpec 落点

- capability: openspec/specs/platform/host-runtime, openspec/specs/agent/orchestration（Change 1 为 skip_specs: true 评测夹具修复；Change 2 携带双 capability 窄 delta）
- 入口: `packages/bizsim-pack/src/host/typed-tools.ts` 注册的 Lead 专属深 typed tools（`bizsim_case` / `bizsim_project` / `bizsim_transition`）；`probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`
- 看到: Lead 在项目工作区与绑定案件中可通过 7 个闭集 typed tools 完整执行全生命周期全部 `bsim` 动作（零 `shell: true`、零 bash 拼接），所有 worker/subagent/view 会话仍被 `BIZSIM_TOOL_ROLE_DENIED` 硬拦；`retry-breaker.ts`、`trajectory-diagnose.ts`、`tool-trace-rules.ts`、`probes/eval/oracle.ts` 正确识别新 typed tools；`organic-neg-control-plain-summary` 夹具 prompt 与 `input/BP.md` 一致；`openspec/triggers.md` 登记 `T-037`（Track 3b 卸载 `tool-bash` 与退役 ~3,834L 仿真器的可观察触发器）
- 反例: worker/subagent/view 调用任一新 typed tool → `BIZSIM_TOOL_ROLE_DENIED`；未绑定案件调用 `bizsim_project` / `bizsim_transition` → 拒绝；传入越界路径/未知 action/非法参数 → fail-closed 不落盘；移除新工具或破坏 `shell: false` 委派 → 离线零 `bash` 全生命周期测试红；`PINNED_LEGACY_SHA` 变动 → `pnpm probe:eval -- --self-check` 红
- 证据面: `tests/lib/host/host-typed-tools.spec.ts`、`tests/lib/host/dsh-agent-loop-host.spec.ts`、`tests/checks/eval/`、`pnpm probe:eval -- --self-check`、`pnpm verify:fast`、`pnpm test:spec`、`pnpm test:e2e`
- 明确不做: 本轮不从 `presets/lead/preset.patch.yml` 卸载 `@deepseek-ai/dsh-tool-bash`、不删除 `packages/bizsim-pack/src/lib/shell.ts` / `packages/bizsim-pack/src/hitl/egress.ts` bash 围栏（留待 `T-037` 有凭据 `repeat >= 3` 真模型对照后以 Track 3b 落地）；不修改 `legacy` 29 条用例文件（Change 1 保持 `PINNED_LEGACY_SHA` `84ffbc3ae624...` 不变；Change 2 因 AC4 更新 `probes/eval/oracle.ts` 按 `a62db0a47c` 先例推进至 `ff12a22f5467...`）；不宣称真模型提分（无 API Key 显式记 `BLOCKED`）

## 验收标准

- [x] AC1: 修复 `probes/eval/cases-organic/organic-neg-control-plain-summary/` 夹具 prompt 与 `input/BP.md` 错位（不再诱导扫 workspace 找不存在的 draft deck），保持 `legacy` 29 条与 `PINNED_LEGACY_SHA` 字节不变；`pnpm probe:eval -- --self-check`（legacy 与 organic）全绿。
- [x] AC2: `packages/bizsim-pack/src/host/typed-tools.ts` 新增 3 个领域聚合深 typed host tools：`bizsim_case`（init/list/ingest/session/scaffold/digest）、`bizsim_project`（basis_seed_sources/basis_write/panel_brief/panel_tally/brief_write/brief_sync_final/research）、`bizsim_transition`（decide/advance/block/publish），全部校验结构化参数后以 `shell: false` 的 `execFile` 委派给包内 `bsim` CLI（严格守住 `R-019` / `CHARTER.md` §2 单写者契约，零运行时依赖 `R-003`）。
- [x] AC3: 严格按角色与会话状态控制可见性与单调 `ctx.tools.guard()`：工作区级动作（init/list/ingest）仅对非 viewer 的 Lead 会话开放，案件级动作仅对活跃绑定 Lead 案件开放；4 个 worker preset、subagent、read-only viewer 均不可见且直调返回 `BIZSIM_TOOL_ROLE_DENIED`。
- [x] AC4: `packages/bizsim-pack/src/host/retry-breaker.ts`、`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`、`packages/bizsim-pack/src/lib/tool-trace-rules.ts` 与 `probes/eval/oracle.ts` 识别新 `bizsim_*` typed tools（含 ECG、gateStreak 与越界审计等价覆盖），现有全部 hitl/host/eval 测试不回归。
- [x] AC5: 新增离线确定性零 `bash` 全生命周期测试，证明 Lead 会话可仅用 7 个 typed tools + 文件工具跑通 init → enter_case → session → decide(H0) → basis(seed+write) → calc → panel(brief+tally) → decide(H1/H2) → brief(write+sync) → advance(closed) → publish（0 次 `bash` 调用）。
- [x] AC6: 同步更新 `presets/lead/` 相关指引（守住 lead<=6200 B / totals<=16500 B / catalog<=2200 B，若改 skill 则跑 `pnpm build:pack` + `pnpm surface:record` + `pnpm catalog:gen`，并在 Delivery Record 如实标注真模型 eval 未执行/BLOCKED）、`docs/reference/spec-trace.md`（归档后补证）与 `openspec/triggers.md` 登记 `T-037`（Track 3b 卸载 `tool-bash` 与退役 ~3,834L 静态 Bash 仿真器的触发条件）；通过独立 subagent 双轴审查，`pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:spec`、`pnpm test:e2e` 全绿。

## Change map

- change_count: 2
- changes: eval-plain-summary-fixture-truth, lead-deep-typed-tools-zero-bash-loop
- why_this_many: Change 1 为纯评测夹具 Disease-A 修复（skip_specs），Change 2 为承载双 capability spec delta 的宿主 typed tools 架构演进，拆分为 2 个边界清晰、可独立验收的变更
- not_split_because: 3 个深 typed tools、其角色守卫、观测/oracle 识别与离线零 bash 全生命周期证明构成同一完整闭环，拆开无法独立证明零 bash 跑通
- landing_order: Track 2 归档后落地；1) eval-plain-summary-fixture-truth → 2) lead-deep-typed-tools-zero-bash-loop

## 落地关联

- change: `eval-plain-summary-fixture-truth` (archived 2026-12-29)
- change: `lead-deep-typed-tools-zero-bash-loop` (archived 2026-12-29)
