---
status: 已结
opened: 2026-12-29
type: Feature
review: agent
reviewed: 2026-12-30
reviewer: subagent:38d7dfa0-6125-4514-83d6-33fd010edf4c
review_note: AC1: packages/bizsim-pack/src/host/bizsim-service.ts + packages/bizsim-pack/src/host/typed-tools.ts + packages/bizsim-pack/src/host/deep-tools.ts (tests/lib/host/host-typed-tools.spec.ts PASS); AC2: packages/bizsim-pack/src/host/case-anchor.ts + packages/bizsim-pack/src/host/retry-breaker.ts (tests/lib/host/host-reanchor-and-breaker.spec.ts PASS); AC3: packages/bizsim-pack/presets/lead/skills/sim-engines/SKILL.md + tools/build/method-manifests.ts (tests/checks/gates/method-manifests.test.ts PASS); AC4: packages/bizsim-pack/presets/lead/preset.patch.yml + packages/bizsim-pack/presets/lead/skills/start/SKILL.md + basis/SKILL.md + simulate/SKILL.md (tests/contracts/preset-instruction-truth.spec.ts PASS); AC5: snapshots/surface/assembled.json + snapshots/session/ refreshed; pnpm verify --strict-warnings (32/32 PASS) + pnpm test (382 files, 3746 tests PASS); dual-axis review APPROVED; keyless probe:trajectory BLOCKED
---

# Issue: 02 — Lead 五引擎自说明发现、第 8 工具与少数据口袋账单问数（Change 2/4）

> **全局推进顺序（4 Issue ↔ 4 Change 严格 1:1，减负 56%）**：[01 引擎骨架与五引擎内核](2026-12-29-01-engine-spine-and-five-engines-core.md) → **`[02 本卡]`** → [03 UX v10 投影、5 样例与体验台](../../issues/2026-12-29-03-ux-v10-projection-and-showcase.md) → [04 UX v10 五套互动沙盘与验算回执](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)
> 来源研究：[2026-12-29-simulation-engine-architecture](../../research/2026-12-29-simulation-engine-architecture/README.md)（[引擎规范与五引擎设计](../../research/2026-12-29-simulation-engine-architecture/engine-manifest-and-five-engines.md) · [少数据口袋账单问数与降级](../../research/2026-12-29-simulation-engine-architecture/missing-data-elicitation.md) · [三路独立对抗审计台账](../../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md)）

## 问题与期望结果

完成 Issue 01 的 5 引擎确定性底座与 `ENGINE.md` 生成清单后，需要让宿主层与 Lead Agent 真正“看懂、选对、会改选、会问老板口袋账单”，同时守住 `R-014`（子代理工具/知识隔离）、`R-015`（字节预算上限）与 `R-017`（受控交互卡窗口）：
1. 宿主未将 5 套引擎的 `ENGINE.md` 清单/SOP 暴露给 Lead 作为预建案+案中只读发现工具，`bizsim_case` 尚未暴露 `method_set`，`case-anchor.ts` 在长 slug 下会截断 `method=<id>`，`typed-tools.ts` 与 `commands/check.ts` 未把 `methodId` 透传给 `deriveGateHints`；
2. 原单一引擎 `multi-period-cashflow` 技能硬编码单一引擎，若靠全局 `ctx.skills.registerProvider` 挂 5 个引擎会向全部 4 个子代理泄漏且逃逸 `R-015` 字节计量；
3. 少数据场景下 Lead 缺少把金融黑话翻译成微信/抖音后台“口袋账单”的 ≤3 问 Pre-Case Triage，也缺少防 `QuestionComposer` 单选误跳题与绿/黄/红灯优雅降级指引。

**期望结果（本卡独占 `platform/host-runtime` + `agent/orchestration`，1 个 Change 一次改完宿主工具与全部 Lead Skills）**：
1. **宿主服务与第 8 工具（`platform/host-runtime`）**：
   - `ctx.bizsim`（`packages/bizsim-pack/src/host/bizsim-service.ts`）暴露 5 引擎清单与 SOP 查询接口；
   - 注册第 8 个只读进程内工具 **`bizsim_methods({ action: 'list' | 'describe', method? })`**（作为独立 discovery 工具名，与 `BIZSIM_CASE_ENTRY_TOOL_NAME` 同级，Lead 预建案与案中均可调用，子代理、worker 与 read-only view 会话严格隐藏并由 `ctx.tools.guard()` 返回 `BIZSIM_TOOL_ROLE_DENIED`；补丁仅增约 `+17 B`，稳守 `64 B` 余量）；
   - `bizsim_case` 扩展 `action: 'method_set'` 转发至审批硬锁的 `bsim method set`；
   - `packages/bizsim-pack/src/host/case-anchor.ts` 提高 `method=<id>` 保留优先级（长 slug 截断时绝不丢失 `method=inventory-working-capital`）；`typed-tools.ts` 与 `commands/check.ts` 将 `methodId` 透传至 `deriveGateHints`。
2. **强化版 S1 引擎发现与一次性 Lead Skill 升级（`agent/orchestration`）**：
   - 退役原单一引擎 `multi-period-cashflow` 技能（`-179 B`），落地由 `method-manifests.ts --check` 防漂移校验的 Lead 专属静态 `sim-engines` Skill（`SKILL.md` 拟置于 `packages/bizsim-pack/presets/lead/skills/sim-engines/`，净增约 `+21 B`，总计 `~1,874 / 2,200 B`，`description` 以 `"Use "` 开头且无未引号冒号）；
   - 一次性更新 `start`/`basis`/`simulate` 技能指引：① H0 前调 `bizsim_methods` 自动匹配 5 套引擎并用白话解释选型理由；② `basis` 抽数后若需改选，在 `basis_authorize` 卡披露并在 `approve` 前调用 `bizsim_case(method_set)`；③ **`start` Step 2（`create_goal` 之后、H0 之前）落地 ≤3 问口袋账单 Pre-Case Triage**，严格令 DSH `QuestionComposer` 单选仅放非输入项（「先按行业保守档暂估（标黄牌）」/「不知道 → 直接倒推保本红线」），粗数与流水引导填在内置 `InlineAnswerRow`；④ 遵循既有 `gates/basis.ts` / `gates/sources.ts` 落盘约定（`route_or_revisit: human_now: verify against reverse_breakeven threshold`、`SRC-N` `readiness: reference_only` / `sha256: not_available`、`DECISION.json#gaps[]` `critical: true` 与绿/黄/红灯降级梯子，零改 `artifacts/basis` 规格）。

## 当前情况

- 本卡为全局 4-Change 1:1 路线图的 **第 2 棒（Change 2/4）**，依赖 [Issue 01](2026-12-29-01-engine-spine-and-five-engines-core.md) 已落地 5 套引擎的 `manifests.generated.ts`、`guides.generated.ts` 与 `bsim method set`。
- 源码核查确认 `tests/contracts/cockpit-expert-onboarding.spec.ts:1547` 仅断言 `client BIZSIM_TYPED_TOOL_NAMES === ['bizsim_calc','bizsim_state','bizsim_check',...BIZSIM_DEEP_TOOL_NAMES]`，将 `bizsim_methods` 作为独立 `BIZSIM_METHODS_TOOL_NAME` 挂载不会破坏客户端旧契约（其专属 `tool.call.toolview` 卡片将在 Change 4/4 挂载）。

## 未决问题

无阻塞性未决问题。若环境有模型凭证，可在 Change 2 收口时顺手跑 `probe:trajectory` 验证自动选型与零源码读取（`T-034`）；无凭证则诚实标注 `BLOCKED`，不阻塞确定性门禁与归档。

## 下一步

### OpenSpec Change 推进指南（Change 2/4）

- **前置依赖**：[Issue 01](2026-12-29-01-engine-spine-and-five-engines-core.md)（`engine-spine-and-five-engines-core`）已归档。
- **建单命令**：
  `pnpm openspec:new lead-engine-discovery-and-pocket-elicitation --issue 2026-12-29-02-lead-discovery-and-pocket-elicitation --domain platform --domain agent --count 1`
- **规格预算（严格过门禁）**：
  - `platform/host-runtime`：2 `MODIFIED`（① `ctx.bizsim` + 第 8 只读发现工具 `bizsim_methods` + `bizsim_case.method_set` + `gate-hints` `methodId`；② `case-anchor` `method=<id>` 保留优先级）
  - `agent/orchestration`：2 `MODIFIED`（① 静态 `sim-engines` Skill 替换 `multi-period-cashflow` 守 `R-015`/`R-014`；② `start`/`basis`/`simulate` 动态选型、Pre-Case ≤3 问口袋账单问数、非输入单选与绿黄红灯降级）
  - 合计：**2 capabilities (`<= 2`)、4 requirements (`<= 4`)、4 blocks (`<= 6`)**，`class: contract`，`seam: protocol`（或 `skill`，走独立 `reviewer: subagent:<id>` 双轴审查）。
- **收口命令（原子归档 Change + 关闭本卡）**：
  跑 `tests/contracts/carrier-consistency.spec.ts`、`tests/contracts/preset-instruction-truth.spec.ts`、`tests/contracts/tool-parity.spec.ts`、`tests/lib/host/host-typed-tools.spec.ts` + `pnpm verify:closeout` → `pnpm closeout -- --review-packet lead-engine-discovery-and-pocket-elicitation` + 独立子代理双轴审查 → `pnpm closeout -- --apply lead-engine-discovery-and-pocket-elicitation --issue 2026-12-29-02-lead-discovery-and-pocket-elicitation --review agent --reviewer subagent:<id> --note "AC1: ...; ...; AC5: ..."`。
- **下一棒**：[Issue 03（Change 3/4）](../../issues/2026-12-29-03-ux-v10-projection-and-showcase.md)。

## 方案与取舍

核查 `openspec/rejected/`（`platform.md`、`agent.md`、`artifacts.md`）与 `openspec/triggers.md`：
- **严守 `R-014` / `R-015`**：彻底放弃全局 `ctx.skills.registerProvider`（会向 4 个子代理泄漏且逃逸 `surface.ts` 字节统计），定案强化版 S1（Lead 静态 `sim-engines` Skill + Lead 专属 `bizsim_methods` 只读工具）。
- **严守 `R-017`**：口袋账单问数落在 `start` Step 2（`create_goal` 之后、H0 之前），不在 `basis` 阶段违规插入额外问询卡，`basis` 阶段缺口仍统一收口在唯一 `basis_authorize` 卡。
- **严守 `R-032` 与 `T-034`**：口袋账单倒推与暂估直接复用既有 `gates/basis.ts`（`human_now: ...`）与 `gates/sources.ts`（`SRC-N reference_only`），零新增 `artifacts/basis` 规格；引擎完整 JSON 骨架按需经 `bizsim_methods(describe)` 一次性可读，无需读包源码。

## OpenSpec 落点

- capability: `openspec/specs/platform/host-runtime`, `openspec/specs/agent/orchestration`
- 入口: `ctx.bizsim`、Lead 工具 `bizsim_methods` 与 `bizsim_case({ action: 'method_set' })`、`bizsim:case-anchor`、Lead Skills（`sim-engines`、`start`、`basis`、`simulate`）
- 看到: Lead 预建案与案中均可调用 `bizsim_methods(list|describe)` 获取 5 套引擎的中文说明与最小 JSON 骨架、子代理与 view 会话一律被拒；`sim-engines` 替换 `multi-period-cashflow` 且守住 `R-015` 字节预算；长 slug 下 `case-anchor` 保留 `method=<id>`；`start` Step 2 以 ≤3 问口袋账单引导老板并合法落盘 `human_now` 倒推或 `SRC-N` 暂估与绿黄红灯降级
- 反例: 子代理或 view 会话能看到或调用 `bizsim_methods`；`skillCatalogBytes` 或 `totalPatchBytes` 突破 `R-015` 上限；`sim-engines` Skill 与 `ENGINE.md` 清单漂移未报警；长 slug 截断丢掉 `method=inventory-working-capital`；`QuestionComposer` 单选把“填数字”做成选项导致点击误跳
- 证据面: `tests/lib/host/host-typed-tools.spec.ts`、`tests/contracts/tool-parity.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`tests/contracts/preset-instruction-truth.spec.ts`、`tests/lib/gates/basis-v13.e2e.ts`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不引入全局 `ctx.skills.registerProvider`；不在本卡改前端 UI 或 `tool.call.toolview`（归 Issue 03/04）；不修改 `artifacts/basis` 门禁或规格

## Change map

- change_count: 1
- changes: lead-engine-discovery-and-pocket-elicitation
- why_this_many: 本卡严格独占 `platform/host-runtime` + `agent/orchestration` 两个 capability（4 `MODIFIED` requirements，严守 `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4`），一次改完宿主发现工具、静态 `sim-engines` Skill 与 `start`/`basis`/`simulate` 口袋账单问数，彻底消灭对同一批 Skill 的二次开关 Change。
- not_split_because: 宿主发现工具与消费它的 Lead Skill 指引共属同一套模型可见面契约，合为 1 个 Change 避免出现“工具落地但 Skill 没用”或反复改 `start/SKILL.md` 的双重开销。
- landing_order: 2/4（承接 [Issue 01](2026-12-29-01-engine-spine-and-five-engines-core.md)；归档后解锁 [Issue 03](../../issues/2026-12-29-03-ux-v10-projection-and-showcase.md)）

## 验收标准

- AC1: `ctx.bizsim` 暴露 5 引擎清单查询，注册第 8 个只读进程内工具 `bizsim_methods({ action: 'list' | 'describe', method? })`（Lead 预建案与案中可用，子代理/worker/view 会话隐藏且由 `ctx.tools.guard()` 返回 `BIZSIM_TOOL_ROLE_DENIED`），`bizsim_case` 支持 `action: 'method_set'` 委托至 `bsim method set`。
- AC2: `case-anchor.ts` 长 slug 截断时优先保留 `method=<id>`（不丢失 `inventory-working-capital` 等长 ID）；`typed-tools.ts` 与 `commands/check.ts` 将 `methodId` 透传至 `deriveGateHints`。
- AC3: 退役原单一引擎 `multi-period-cashflow` 技能，落地由 `method-manifests.ts --check` 防漂移校验的 Lead 专属静态 `sim-engines` Skill（`description` 以 `"Use "` 开头且无未引号冒号），`R-015` 字节预算（`skillCatalogBytes` 与 `totalPatchBytes`）与 `R-014` 子代理隔离全绿。
- AC4: 一次性升级 `start`/`basis`/`simulate` 技能与相关 README/契约测试：覆盖 `bizsim_methods` 动态选型、`basis_authorize` 前改选披露、Pre-Case ≤3 问口袋账单问数（`QuestionComposer` 单选仅放非输入项防误跳，粗数填 `InlineAnswerRow`）、`human_now: verify against reverse_breakeven threshold`、`SRC-N`（`readiness: reference_only`、`sha256: not_available`）与绿黄红灯降级梯子。
- AC5: 全部相关宿主与契约回归测试（`host-typed-tools`、`tool-parity`、`carrier-consistency`、`preset-instruction-truth`、`basis-v13`）及 `pnpm verify:closeout` 全绿（若具备凭证则附 `probe:trajectory` 实测，无凭证诚实标注 `BLOCKED`）。

## 落地关联

- change: `lead-engine-discovery-and-pocket-elicitation` (archived 2026-12-30)
