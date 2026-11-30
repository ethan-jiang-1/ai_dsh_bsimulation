---
status: 已结
opened: 2026-11-30
type: 未定
review: skipped
reviewed: 2026-11-30
review_note: 0-change vendor-gap record: fix needs read-only vendor/dsh; mitigation/convergence landed (BUG-325 bounded asks / BUG-328 copy half / D151 compact default); T-029/30/31 owns the vendor-bump re-decision; AC1–AC3 itemized in 落地关联
---

# Issue: Composer input during a pending ask should bind to the ask (or say it queues); ask cards should accept attachments

## 问题与期望结果

2026-11-30 实证（BUG-325，会话 `session-196d17c9-…`，seq 158–160）：挂起提问（`timeout: -1`）期间，用户把恰好是答案的 30KB BP 从输入框提交，宿主把它 splice 进 `next-step` steering 队列而非绑定到提问；13 分钟零进度，界面只有"深度求索中"。机制（差分定位，vendor 源）：`ui-conversation/src/client/input/submission-policy.ts:30-39` 只看 `running`/`steeringAvailable`，从不看 `pendingInteraction`；`answer_to_pending_question` 只在 `interaction/user-questions` 的 `answer` Remote 铸造，且它拒绝 open 调用（`index.ts:167-168`）；提问卡（`ui-user-questions`）收选项+自由文本但不收附件。

期望：挂起提问期间的输入框提交要么成为该提问的回答（绑定或明确排队提示），要么被明确拒绝并显示"等待你回答"；提问卡支持附件（业务用户用文件回答是常态）。

## 当前情况

- 宿主缺口：需要 `answer` Remote 接受 open 调用或新增 composer 状态面；vendor `README.md:74` 明言 "Legacy and `timeout: -1` calls wait for an answer or cancellation"。附件收集面（`ui-user-questions` 卡片）也在宿主。
- 我方已落缓解：`bounded-checkpoint-asks`（BUG-325）让 `-1` 被 deny、Ask 有界（600s pending），把"永久钉死"降为"≤600s 等待"——排队文本最迟在步界后被 steering 消费，不再无限滞留。
- 相关：BUG-325 卡（`_backlog/_archive/bugs/`）与本卡互为补充；BUG-326 的缺材料分支依赖"用户能用附件回答提问"。
- 2026-12-01 定性：**宿主缺口**——两半（composer 绑定 / 提问卡收附件）的修复都在 `vendor/dsh` 的 `ui-conversation`/`ui-user-questions`/`interaction`，铁律只读。我方缓解已把事故级影响（无限阻塞）消除；剩余是宿主 UX 面。卡即记录 + T-029 触发器 owns vendor-bump 再决策。

## 未决问题

- none：定性已定（宿主缺口；600s 有界缓解常驻；T-029 owns 两半的重开）。

## 下一步

- 关闭：`pnpm backlog:move 2026-11-30-ask-binding-and-attachments-on-pending-question-cards --status 已结 --review skipped --note "0-change vendor-gap record"`；vendor bump 出绑定面或附件卡时由 [triggers](../../openspec/triggers.md) T-029 重开。

## 方案与取舍

- 选：0-change 关闭为"宿主缺口记录"——本卡保留差分定位坐标（submission-policy 不看 `pendingInteraction`；`answer` Remote 拒 open 调用；卡片不收附件）；`openspec/triggers.md` 新增 T-029（观察条件：宿主 bump 让 `answer_to_pending_question` 接受 open 调用 / composer 出 pending-ask 绑定面 / 提问卡收附件；再开动作：小 change 采纳宿主绑定与附件，退役"排队提示"缓解口径，并重检 BUG-326 缺材料分支）。
- 否 A：pack 经 `tool.call.toolview` 接管 composer/提问卡渲染：拒绝——复制宿主展示与提交状态机（submission-policy 是状态面不是渲染面），与 BUG-328 design 的拒绝项同理。
- 否 B：把提问文案改成教用户"别用输入框"：拒绝——模型文案层无法阻止误投递，且把宿主 UX 缺口转嫁给用户，不解决排队语义。
- 否 C：等上游但不记录：拒绝——静默丢失再决策条件。
- 取舍：600s 有界 + 排队可消费是"最坏情况有界"的妥协；宿主绑定出现前，用户仍需在提问卡上作答（客服/手册口径），T-029 出现后收口。

## 验收标准

- AC1: 本卡记录两半宿主缺口的机制坐标（submission-policy 分支、`answer` Remote 边界、卡片无附件面）与实证坐标（BUG-325 会话 seq）。
- AC2: `openspec/triggers.md` 有 T-029 行：触发器可观察（宿主 bump 出绑定面或附件卡）、再开动作明确（采纳 + 退役缓解口径 + 重检 BUG-326 分支）、状态 active。
- AC3: 关闭理由落在 `## 落地关联` 的 `- change: none (...)`，指向已落缓解（BUG-325 有界 Ask）与 T-029——无静默。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: vendor gap — both halves (composer binding, attachment-capable ask cards) require editing read-only `vendor/dsh`; the card is the host-gap record, the bounded-ask mitigation (BUG-325) is landed, and triggers.md T-029 owns the vendor-bump re-decision
- not_split_because: 两半共享同一宿主缺口定性与同一触发器行；无仓内可落地行为——0-change 记录是同一事务
- landing_order: 1/1

## 落地关联

- change: none (vendor gap recorded; the fix needs `vendor/dsh`; bounded-ask mitigation landed as BUG-325 `bounded-checkpoint-asks`; revisit owned by triggers.md T-029)
- AC1: `_backlog/issues/2026-11-30-ask-binding-and-attachments-on-pending-question-cards.md` :: 当前情况（机制坐标 + BUG-325 实证指针）
- AC2: `openspec/triggers.md` T-029 行
- AC3: `_backlog/issues/2026-11-30-ask-binding-and-attachments-on-pending-question-cards.md` :: 落地关联 `- change: none (...)` 理由行
