---
status: 已结
opened: 2026-12-14
type: Feature
review: agent
reviewed: 2026-12-14
reviewer: subagent:p2-rev
review_note: PASS (subagent:p2-rev). AC1: tests/checks/eval/oracle-ecg.test.ts + probes/eval/oracle.ts (RED->GREEN, SSOT SHARED_FORMULAS/CASHFLOW_METRIC_LABELS, shellStatements/unwrapStatementHead isShellCalcCommand, !isError, non-explain bizsim_calc, selfCheckOracle); AC2: packages/bizsim-pack/presets/lead/preset.patch.yml (5894B<=6200B), 5 Lead skills, scaffold/AGENTS.md, tests/contracts/carrier-consistency.spec.ts (BIZSIM_TYPED_TOOL_NAMES + worker zero-mention + negative controls); AC3: probes/eval/run.ts real DSH web-host composition (dsh-web-replay + mode=bind/view + deepseek-flash + Mb=0), 2 bizsim_* eval slices (21 total), refreshed assembled/lead-short/lead-bsim-init snapshots, verify(32/32)/spec(145/1500)/e2e(60/582)/checks(102/837)/evidence(7/23)/self-check(21)/surface-audit(clean) PASS.
---

# Issue: Fix Eval Oracle ECG bugs and align Lead skills/manual with BizSim typed tools

> 来源研究：[single-agent-harness-borrowing](../../research/2026-12-14-single-agent-harness-borrowing/README.md)（实证矩阵：[empirical-experiments-and-action-matrix.md](../../research/2026-12-14-single-agent-harness-borrowing/empirical-experiments-and-action-matrix.md)）

## 问题与期望结果

### 问题

1. **`probes/eval/oracle.ts` 存在 3 处实测真 Bug 与 1 份幽灵公式表（Exp 3）**：
   - 正常调用宿主新工具 `bizsim_calc` 后仍因 `SHELL_CALC_RE` 仅查 bash 命令而被 `checkExecutionConsistency()` 误判红（False Red）；
   - `read` 或 `bash bsim calc` 返回 `isError: true`（或 `dsh-tool-bash` 常见的 `isError: false` + `\n[exit code: 2]`）时仍被 ECG 计入有效观测/计算，制造 False Green；
   - `oracle.ts` L27 `SHELL_CALC_RE` 硬编码 6 个在真实产品中不存在的公式（`cac_ltv` 等），反漏全部真公式（`what-if` 的 `calc.*.v1` 与 `multi-period-cashflow` 的 `cf.*.v1`）；纯 `explain_ref` 调用不能顶替真实计算，`selfCheckOracle()` 缺副作用与失败吞错负例。
2. **三轨与 `bizsim_calc` / `bizsim_state` / `bizsim_check` 全面脱节（Exp 4）**：12 份 `SKILL.md`（CLI 48 vs typed 0）、`lead` 预设（2 vs 0）、`scaffold/AGENTS.md`（11 vs 0）及 19 个 Eval 切片全部零提及宿主类型化工具；`carrier-consistency.spec.ts` 尚未自动校验技能中出现的 `bizsim_*` 工具名真实存在。

### 期望结果

1. **`oracle.ts` 真伪对齐**：ECG 仅采信成功调用（`!isError` 且 shell 经 `detectShellExitFailure` 无非零退出），识别非纯 explain-only 的成功 `bizsim_calc`，公式校验集直接从 `SHARED_FORMULAS` 与 `CASHFLOW_METRIC_LABELS` 同源派生，`selfCheckOracle()` 覆盖多写副作用（`Mb > 0`）、失败 `read`、失败 `bash exit-2`、纯 `explain_ref` 及 `bizsim_calc` 正例。
2. **三轨同步对齐（严格守住常驻字节上限与稳定工具契约）**：在 `presets/lead/preset.patch.yml`（`<= 200 B` 增量，严守 `lead <= 6200 B` / `totals <= 16500 B` / `skillCatalog <= 2200 B`）、Lead 按需技能（`basis`/`simulate`/`multi-period-cashflow`/`synthesize`/`deliver`）与 `scaffold/AGENTS.md` 中引导内环优先使用 `bizsim_state`/`bizsim_calc`/`bizsim_check`、写入与阶段推进继续使用 `./bin/bsim` CLI；`carrier-consistency.spec.ts` 校验 `bizsim_*` 实名注册且 worker 技能零出现；同步刷新 `snapshots/surface/assembled.json` 与 `snapshots/session/lead-bsim-init/workspace.expected/`；新增 2 条覆盖 `bizsim_*` 的 Eval 切片。

## 当前情况

- `packages/bizsim-pack/src/host/typed-tools.ts` 已在 `0.6.4` 注册 `bizsim_calc`、`bizsim_state`、`bizsim_check`；`tests/lib/host/host-typed-tools.spec.ts` 明确固定 `explain_ref` 未知返回 `{ mode: 'explain', explanation: null }`。
- `vendor/dsh/packages/core/tools/src/json-schema.ts:221` 要求 `additionalProperties` 必须为布尔值（禁止改为对象 Schema）。
- `presets/lead/preset.patch.yml` 当前 `5717 B`（上限 `6200 B`，余 `+483 B`），总补丁 `16071 B`（上限 `16500 B`，余 `+429 B`）。

## 未决问题

- none（预算余量、JSON Schema 限制、`explain_ref` 契约、`cf.*.v1` 公式集合与快照投影路径均已核实）。

## 下一步

通过 `pnpm openspec:new eval-oracle-ecg-and-typed-tools-skill-sync --issue 2026-12-14-eval-oracle-ecg-and-typed-tools-skill-sync --domain agent` 立案，按「先红后绿 → 快照刷新 → 独立子代理复核 → 归档」推进。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/agent.md`（`R-014`、`R-015`、`R-018`）、`openspec/rejected/artifacts.md`（`R-032`、`R-033`）、`openspec/rejected/platform.md`（`R-003`）、`openspec/rejected/repo.md`（`R-048`、`R-054`）。

1. **保持 `typed-tools.ts` 现有接口稳定（撤回“改 Schema 对象”与“未知 `explain_ref` 抛错”建议）**：DSH `json-schema.ts:221` 拒绝非布尔 `additionalProperties`，且现有合同测试明确要求未知 `explain_ref` 返回 `explanation: null`；运行时已有 fail-closed 数值/单位/域校验，在技能/工具描述补充用法即可。
2. **公式集单一事实源派生（`R-018`）**：`probes/eval/oracle.ts` 直接从 `SHARED_FORMULAS` 与 `CASHFLOW_METRIC_LABELS` 派生正则，彻底消灭手写幽灵公式表；`probes/` 仅属仓库观测面，不写进产品 `openspec/specs/`（`R-048`）。
3. **增量压缩在 `lead <= 200 B` 并同步刷两份承诺快照**：细节引导放按需加载技能正文与 `scaffold/AGENTS.md`，防止触发 `R-015` 字节天花板，并在同变更刷新 `snapshots/surface/assembled.json` 与 `snapshots/session/lead-bsim-init/workspace.expected/`。

## 验收标准

- `AC1`: 新增 `oracle-ecg.test.ts`（位于 `tests/checks/eval/`）先对当前 `probes/eval/oracle.ts` 实证复现 `bizsim_calc` False Red、`isError: true` / `bash` exit-2 False Green、纯 `explain_ref` 误计及幽灵公式表红灯；修补 `oracle.ts` 后上述正负对照全绿，且 `pnpm probe:eval -- --self-check` 覆盖新增负例并通过。
- `AC2`: 更新 `packages/bizsim-pack/presets/lead/preset.patch.yml`、Lead 相关 `SKILL.md` 与 `packages/bizsim-pack/scaffold/AGENTS.md` 完成 `bizsim_state`/`bizsim_calc`/`bizsim_check` 与 `bsim` CLI 分工对齐；扩展 `tests/contracts/carrier-consistency.spec.ts` 自动校验 `BIZSIM_TYPED_TOOL_NAMES` 与 worker 禁用；`pnpm probe:surface-audit` 实测 `lead.patchBytes <= 6200`、`totals.patchBytes <= 16500`、`skillCatalogBytes <= 2200` 且 0 违规。
- `AC3`: 新增 2 条 `bizsim_*` Eval 切片至 `probes/eval/cases/`，同步刷新 `snapshots/surface/assembled.json`（`pnpm surface:record`）与 `snapshots/session/lead-bsim-init/workspace.expected/`（及受影响 `snapshots/session/lead-short/` 边车，经 `pnpm test:evidence` 全绿），更新 `docs/reference/spec-trace.md`；`pnpm build:pack && pnpm verify --strict-warnings && pnpm test:spec && pnpm test:checks && pnpm test:evidence && pnpm probe:eval -- --self-check` 全绿，并经独立子代理复核通过后归档。

## Change map

- change_count: 1
- changes: eval-oracle-ecg-and-typed-tools-skill-sync
- carried_by: none
- why_this_many: 1 contract change on `agent/orchestration` aligning shipped Lead carriers and carrier-consistency contracts with `bizsim_*` typed tools while fixing the repo eval oracle
- not_split_because: The eval oracle fix, carrier guidance updates, snapshot refreshes, and new eval cases verify one coherent Lead typed-tool adoption loop
- landing_order: 2/4

## 落地关联

- change: `eval-oracle-ecg-and-typed-tools-skill-sync` (archived 2026-12-14)
