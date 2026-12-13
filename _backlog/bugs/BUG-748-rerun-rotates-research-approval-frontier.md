# BUG-748 — bsim rerun rotates the confirmed research_approve row away while research/plan.json stays approved

- 状态: 修就绪
- 优先级: P1
- 来源: 独立审查（reviewer5, BUG-737 复审 F11）
- 归属: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/ledger.ts`

## 症状

`bsim rerun <run>` 把 `decisions/DECISIONS.md` 轮转到 `history/iter-N/`，只把 `frame_run` 行前移到新账本（BUG-737 的修复范围）。一条已确认的 `research_approve` 行随之轮转走，但 `research/plan.json` 仍是 `status: approved, approved_by: DEC-001`：

1. rerun 前 `web_fetch <已批准 URL>` 放行；
2. rerun 后同一调用被拒 `BIZSIM_WEB_PLAN_UNRECORDED`（`researchApprovalOf` 在活账本里找不到确认行）;
3. 操作者也无法原地重批：`bsim research approve` 只接受 `draft` 计划（`scripts/bsim/commands/research.ts`），只能重写计划。

这是与 BUG-737 同一机制（whole-case 事实随迭代轮转丢失），只是那次只修了 `frame_run` 一种。

## 复现

```
bsim init ... (stress_test)
bsim research plan <run> --file research/plan.json          # status=draft
bsim research approve <run> --plan RP-1                     # DEC-001 research_approve approve
bsim research record <run> --url ...                        # 记录来源
bsim web-fetch? / 由 host 围栏验证 web 放行
bsim rerun <run>
# 期望：批准仍有效（或计划自动回到 draft 且可重批）
# 实际：BIZSIM_WEB_PLAN_UNRECORDED，且 approve 拒绝非 draft 计划
```

## 修好判据

`tests/cli/commands.spec.ts :: bsim rerun keeps a confirmed research_approve row (or resets the plan to draft) so web egress stays consistent` —— 三种状态必须一致：

- 方案 A（保留）：rerun 后活账本仍有该 `research_approve` 确认行，`researchApprovalOf` 通过，web 仍放行；
- 方案 B（重置）：`research/plan.json` 回到 `status: draft, approved_by: null`，web 被拒且 `bsim research approve` 可重新批准；
- 两者都不允许：计划 approved 而账本无行（当前状态）。

## 修复关联

- 主 owner: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`（轮转时携带的决策类型）
- 次 owner: `packages/bizsim-pack/src/lib/research.ts`（`researchApprovalOf` 的判断面）
- 永久回归: `tests/cli/commands.spec.ts`
- 契约: `run/protocol`（人工批准是账本事实）、`R-023`（HITL 写入面）

## 修复编组

- 编组: solo
- 共同契约: none: 轮转时的 whole-case 事实保真，与 BUG-737 同族但独立可验
- 同组: none

## 不并组理由

BUG-737 已归档；本卡是复审新发现，单独成卡以免把已归档证据改写。
