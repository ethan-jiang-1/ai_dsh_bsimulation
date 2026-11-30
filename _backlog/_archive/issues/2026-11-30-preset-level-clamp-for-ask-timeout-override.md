---
status: 已结
opened: 2026-11-30
type: 未定
review: skipped
reviewed: 2026-11-30
review_note: 0-change vendor-gap record: fix needs read-only vendor/dsh; mitigation/convergence landed (BUG-325 bounded asks / BUG-328 copy half / D151 compact default); T-029/30/31 owns the vendor-bump re-decision; AC1–AC3 itemized in 落地关联
---

# Issue: No preset-level knob to forbid or clamp a per-call ask timeout override (the timed schema still invites -1)

## 问题与期望结果

`tool-ask-user` 的 preset Config 只有 `mode`/`timeout` 两个旋钮（`src/index.ts:16-26`）；timed 模式允许每次调用覆盖 timeout（`timed.ts:192`：`args.timeout ?? defaultTimeout`），`-1` = 无限阻塞（`timed.ts:203`），且 schema 文案引导 "Use -1 only when an answer is required"（`timed.ts:147`）。Loader patch 不能改工具 input schema，`PreToolDecision` 不能改参（`docs/subsystems/tools.md:398-428`）。

期望：宿主提供 preset 级旋钮（如 `allowBlocking: false` 或 timeout 钳制），让 preset 一次性声明"本产品不接受无限阻塞 Ask"，而不是依赖每个插件自建 pre-execute deny（BizSim 已在 `bounded-checkpoint-asks` 自建了 deny 兜底）。

## 当前情况

- 我方缓解已落：`askTimeoutDecision` deny + 提示规则 + presets 契约锁（BUG-325，`openspec/changes/archive/2026-11-30-bounded-checkpoint-asks`）；2026-11-30 实证后无复发。
- 宿主侧若有此旋钮，BizSim 的 deny 可退役为纯断言；无旋钮时 deny 常驻。
- 建议上游坐标：`vendor/dsh/packages/interaction/tool-ask-user/src/index.ts` 的 Config schema。
- 2026-12-01 定性：**宿主缺口**——修复需编辑 `vendor/dsh`（铁律只读；[issues-to-openspec](../../openspec/methods/issues-to-openspec.md) 的 stop condition："the implementation requires editing vendor/dsh"）。宿主缺口的治理正解：卡即记录（"record host gaps in `_backlog/issues/`"），再加一行可观察触发器 owns vendor-bump 后的再决策——不留静默，也不在 vendor 外伪造旋钮。

## 未决问题

- none：定性已定（宿主缺口 + 我方 deny 常驻 + T-030 触发器 owns revisit）。

## 下一步

- 关闭：`pnpm backlog:move 2026-11-30-preset-level-clamp-for-ask-timeout-override --status 已结 --review skipped --note "0-change vendor-gap record"`；vendor bump 出旋钮时由 [triggers](../../openspec/triggers.md) T-030 重开。

## 方案与取舍

- 选：0-change 关闭为"宿主缺口记录"——本卡保留机制坐标与上游建议落点；`openspec/triggers.md` 新增 T-030（观察条件：宿主 bump 出 `allowBlocking`/timeout 钳制类旋钮；再开动作：小 change 切到宿主旋钮，`askTimeoutDecision` deny 退役为纯断言）。
- 否 A：在本仓再建第二层钳制（如 patch 级 deny 之外再加包装工具）：拒绝——deny 已是宿主给出的唯一合法 pre-execute 面，双层钳制互相踩且增加维护面。
- 否 B：等上游但不记录：拒绝——丢失再决策条件，正是"静默"；触发器行是治理过的重开路径。
- 否 C：把 schema 文案当我方产品 bug 去修：拒绝——`timed.ts` 的文案与 schema 都是宿主的，patch 不可改。
- 取舍：deny 常驻有微小的每次调用成本（一次纯函数判断），换"任何模型任何回合都无法无限阻塞"的硬保证；宿主旋钮出现后由 T-030 收回。

## 验收标准

- AC1: 本卡记录宿主缺口的机制坐标（Config 旋钮清单、`args.timeout ?? defaultTimeout`、`-1` 语义、schema 文案、Loader/PreToolDecision 边界）与上游建议落点。
- AC2: `openspec/triggers.md` 有 T-030 行：触发器可观察（vendor bump 出 preset 级 ask timeout 旋钮）、再开动作明确（切换 + deny 退役为断言）、状态 active。
- AC3: 关闭理由落在 `## 落地关联` 的 `- change: none (...)`，指向已落缓解（BUG-325）与 T-030——无静默、无 vendor 外伪造。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: vendor gap — the fix requires editing read-only `vendor/dsh`; the card is the host-gap record, the landed deny (BUG-325) is the mitigation, and triggers.md T-030 owns the vendor-bump re-decision
- not_split_because: 单一定性（一个旋钮缺口），无仓内可落地行为——0-change 记录 + 触发器是同一事务
- landing_order: 1/1

## 落地关联

- change: none (vendor gap recorded; the fix needs `vendor/dsh`; mitigation landed as BUG-325 `bounded-checkpoint-asks`; revisit owned by triggers.md T-030)
- AC1: `_backlog/issues/2026-11-30-preset-level-clamp-for-ask-timeout-override.md` :: 当前情况（机制坐标 + 上游建议落点）
- AC2: `openspec/triggers.md` T-030 行
- AC3: `_backlog/issues/2026-11-30-preset-level-clamp-for-ask-timeout-override.md` :: 落地关联 `- change: none (...)` 理由行
