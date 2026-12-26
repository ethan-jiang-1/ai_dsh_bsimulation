---
status: 已结
opened: 2026-12-26
type: Feature
review: agent
reviewed: 2026-12-26
reviewer: subagent:6bbac182-3871-4196-98b7-14a9fdd61f50
review_note: AC1: packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts + src/lib/methods/multi-period-cashflow.ts + presets/lead/skills/start/SKILL.md + docs/architecture/simulation-method.md + tests/lib/method/multi-period-cashflow.spec.ts; AC2: packages/bizsim-pack/src/cockpit/studio.ts + src/cockpit/routes.ts + src/shared/contracts.ts + src/lib/iteration-diff.ts; AC3: packages/bizsim-pack/src/client/decision/studio-labs.tsx + cashflow-lab.tsx + iteration-diff-card.tsx + tests/contracts/cockpit-studio.spec.ts; AC4: packages/bizsim-pack/specimens/cafe-payback/ + tests/lib/cockpit/specimen.spec.ts + pnpm test:client:whole + pnpm test:page + pnpm verify --strict-warnings (32/32).
---

# Issue: 双沙盘扶正：multi-period-cashflow 路由闭环与双沙盘交互升级（#9/#12/#13）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

仓库已经内置第二个确定性沙盘算法 `multi-period-cashflow` v1，但当前处于“建了却很少用上、表达也不够有说服力”的状态：
- `start/SKILL.md` 的 H0 建案命令未提 `--method multi-period-cashflow` 也无选型判据，真实案件默认全落 `what-if`；
- `multi-period-cashflow` 尚未统一接入 `eligibleBasisForCalc` 准入，且 `payback_period` 在全周期无净流出时返回 `1`（易误读为“1 个月回本”），`ar_days`/`ap_days` 账期影响不可试算；
- `CashflowLab` 缺少安全垫跌破/断流风险徽标、逐期数值读数交互、账面盈利但现金承压洞见提示与 `basis_refs` 芯片；
- `WhatIfLab` 尚未把 `model.json.scenarios[]` 渲染为一键情景预设切换胶囊，内置示例 `cafe-payback` 需同步升级以匹配 v13 链接字段；
- `docs/architecture/simulation-method.md` 尚缺 `multi-period-cashflow` 章节；Studio 投影也未透出 `iterationDiff`、`posture` 与 `subagent_session_id`。

期望结果：正式扶正 `multi-period-cashflow` 与 `what-if` 并列为主力双沙盘，打通 H0 路由、共享准入、务实溯源、架构文档与双沙盘交互表达。

## 当前情况

- 共享与宿主实现位于 [shared/methods/multi-period-cashflow.ts](../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts) 与 [lib/methods/multi-period-cashflow.ts](../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts)。
- 前端沙盘位于 [cashflow-lab.tsx](../../packages/bizsim-pack/src/client/decision/cashflow-lab.tsx) 与 [studio-labs.tsx](../../packages/bizsim-pack/src/client/decision/studio-labs.tsx)；Studio 投影位于 [studio.ts](../../packages/bizsim-pack/src/cockpit/studio.ts)。
- 内置旗舰示例位于 `packages/bizsim-pack/specimens/cafe-payback/`。
- 架构总纲位于 [simulation-method.md](../../docs/architecture/simulation-method.md)。
- 对应调研结论 `#9` 及 `#12`/`#13` 的 Studio 交互承接部分已定稿，本卡停在 `推敲中` 供用户 Review。

## 未决问题

- 请确认「只读多期现金流内置示例」暂列二期增强，不阻塞本卡双沙盘核心闭环落地。

## 下一步

用户审阅确认且 [02-numeric-truth-spine-v13](2026-12-26-02-numeric-truth-spine-v13.md)（提供 `eligibleBasisForCalc` 与 `model.json.scenarios[]`）及 [04-runtime-resilience-posture-and-rerun-diff](2026-12-26-04-runtime-resilience-posture-and-rerun-diff.md)（提供 `iteration-diff`）落地后，执行 `pnpm backlog:move 2026-12-26-05-dual-sandbox-routing-and-studio-upgrade --status 待落地`，按顺序开启 `cashflow-method-routing-and-parity` → `dual-sandbox-studio-upgrade`。

## 方案与取舍

- **`#9` 算法准入、回本边界与 H0 路由**：
  - `multi-period-cashflow` 接入 `eligibleBasisForCalc`（`opening_cash_basis_ref`、`safety_buffer_basis_ref` 与策略非空 `basis_refs[]` 拒入 5 态、依赖 `conditional` 时透出 `conditional_refs`）；支持可选 `assumptions_note` 与 `SCENARIOS.md` 对齐（不强迫 60 期逐格写 `B-*`）；
  - 共享引擎增补 `payback_kind: 'recovered' | 'positive_from_start' | 'unrecovered'`（v12 可选兼容、v13+ 必填），并扩展可选 `CashflowLevers.arDaysDelta`（仅作用于原 `ar_days > 0` 期次且强制钳位 `0..365` 防 `assertUnitDays` 抛错）；
  - `start/SKILL.md` 正文第 3 / 5 步补精炼双沙盘选型判据与 `--method multi-period-cashflow`（严禁改 `preset.patch.yml`）；同步补齐 [simulation-method.md](../../docs/architecture/simulation-method.md) 的 `multi-period-cashflow` 章节。
- **Studio 投影与双沙盘 UI 升级**：
  - `studio.ts` 只读透出 `scenarios[]`、`conditional_refs`、`subagent_session_id`（供专家卡直达盲评会话，严守 `verify-client-domain-graph`）、`iterationDiff`（`iteration >= 2` 展示「本轮 vs 上轮变化对比卡」）与生效 `posture`；
  - `WhatIfLab` 渲染一键情景预设切换胶囊（如 `基线 / 乐观 / 保守`，点击即推滑块；非滑块覆盖项以只读徽标明示）；
  - `CashflowLab` 增加四项表达升级：① 风险徽标（「跌破 0 · 断流风险」/「跌破安全垫 · 需补血 X」/「守住安全垫」）；② 零依赖 SVG 交互式逐期读数（点击/悬停/键盘）；③「账面盈利但现金承压」商业洞见提示；④ 策略 `basis_refs` 芯片、按 `payback_kind` 诚实回本口径与条件式第 4 根「应收账期变动」滑块（仅策略含 `ar_days > 0` 或 `ap_days > 0` 时出现）；
  - 同步升级 `packages/bizsim-pack/specimens/cafe-payback/`（补 `scenarios[]`、`gaps[].basis_ref`、`change[].metric_id`，保留 `session_id: null` 与 3 根核心滑块）。
- **禁区与触发器核对**：守住 [R-015](../../openspec/rejected/agent.md#r-015)（不改 `preset.patch.yml`）、[R-032](../../openspec/rejected/artifacts.md#r-032) / [R-033](../../openspec/rejected/artifacts.md#r-033)（无静默单位换算）、[R-037](../../openspec/rejected/cockpit.md#r-037) / [R-038](../../openspec/rejected/cockpit.md#r-038)（只读投影与共享同源引擎）、[R-042](../../openspec/rejected/cockpit.md#r-042)（双语词典与宿主主题变量）、[R-049](../../openspec/rejected/repo.md#r-049)。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/scenarios/spec.md`, `openspec/specs/agent/orchestration/spec.md`, `openspec/specs/cockpit/projection/spec.md`, `openspec/specs/cockpit/decision-ui/spec.md`
- 入口: Lead `start` skill、`bsim init --method multi-period-cashflow`、`bsim calc`、`/bizsim/projection?detail=studio`、决策台 `WhatIfLab` / `CashflowLab` 与多轮变化对比卡
- 看到: H0 主动区分并路由两套沙盘方法；`WhatIfLab` 一键切换 `base`/`upside`/`downside` 胶囊并与表格一致；`CashflowLab` 展示风险徽标、逐期读数、盈利与现金背离提示、诚实回本口径及条件账期滑块；`iteration >= 2` 展示跨轮对比卡
- 反例: 涉及多期爬坡/账期 BP 仍全落 `what-if`；全周期未净流出却误显「第 1 期回本」；`arDaysDelta` 越界抛错；只读示例 `cafe-payback` 滑块或门禁回归失败
- 证据面: `tests/lib/method/multi-period-cashflow.spec.ts`、`tests/lib/method/simulation-methods.spec.ts`、`tests/lib/cockpit/specimen.spec.ts`、`tests/contracts/cockpit-studio.spec.ts`、`tests/contracts/cockpit-charts-whatif.spec.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`pnpm test:client:whole`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`、不改 `preset.patch.yml`、不强迫为 60 期逐格写 `B-*`、暂不新增只读多期内置示例、优先 `MODIFIED` `cockpit/decision-ui` 既有需求

## 验收标准

- **AC1**：`multi-period-cashflow` 接入 `eligibleBasisForCalc` 与 `conditional_refs`；输出 `payback_kind` 三态（v12 可选兼容、v13+ 必填）；`arDaysDelta` 仅作用于原 `ar_days > 0` 期次并钳位 `0..365`；支持可选 `assumptions_note`；`start/SKILL.md` 正文补 H0 双沙盘选型判据且 [simulation-method.md](../../docs/architecture/simulation-method.md) 补齐章节。
- **AC2**：Studio 投影只读透出 `scenarios[]`、`conditional_refs`、`subagent_session_id`、`iterationDiff`、`posture`，且通过 `verify-client-domain-graph`。
- **AC3**：`WhatIfLab` 渲染一键情景预设切换胶囊（含非滑块覆盖只读徽标）；`CashflowLab` 完整落地风险徽标、零依赖逐期交互读数、账面盈利但现金承压洞见提示、策略 `basis_refs` 芯片、按 `payback_kind` 诚实回本口径与条件式第 4 根账期滑块；`iteration >= 2` 展示只读跨轮对比卡，全部文案双语配对。
- **AC4**：`packages/bizsim-pack/specimens/cafe-payback/` 同步升级并通过 `specimen.spec.ts`、`pnpm test:client:whole`、`pnpm verify` 全绿。

## Change map

- change_count: 2
- changes: cashflow-method-routing-and-parity, dual-sandbox-studio-upgrade
- why_this_many: 按 `R-049` 上限拆为算法/路由契约（`artifacts/scenarios` + `agent/orchestration`）与 Studio 投影/双沙盘交互（`cockpit/projection` + `cockpit/decision-ui`）两片 `standard` 变更。
- not_split_because: 同属双沙盘闭环，先定共享引擎与 H0 路由，再升级 Studio 投影、双沙盘交互与示例包。
- landing_order: cashflow-method-routing-and-parity → dual-sandbox-studio-upgrade

## 落地关联

- change: `cashflow-method-routing-and-parity` (archived 2026-12-26)
- change: `dual-sandbox-studio-upgrade` (archived 2026-12-26)
