---
status: 推敲中
opened: 2026-11-30
type: 未定
---

# Issue: Composer input during a pending ask should bind to the ask (or say it queues); ask cards should accept attachments

## 问题与期望结果
## 问题与期望结果

2026-11-30 实证（BUG-325，会话 `session-196d17c9-…`，seq 158–160）：挂起提问（`timeout: -1`）期间，用户把恰好是答案的 30KB BP 从输入框提交，宿主把它 splice 进 `next-step` steering 队列而非绑定到提问；13 分钟零进度，界面只有"深度求索中"。机制（差分定位，vendor 源）：`ui-conversation/src/client/input/submission-policy.ts:30-39` 只看 `running`/`steeringAvailable`，从不看 `pendingInteraction`；`answer_to_pending_question` 只在 `interaction/user-questions` 的 `answer` Remote 铸造，且它拒绝 open 调用（`index.ts:167-168`）；提问卡（`ui-user-questions`）收选项+自由文本但不收附件。

期望：挂起提问期间的输入框提交要么成为该提问的回答（绑定或明确排队提示），要么被明确拒绝并显示"等待你回答"；提问卡支持附件（业务用户用文件回答是常态）。

## 当前情况

- 宿主缺口：需要 `answer` Remote 接受 open 调用或新增 composer 状态面；vendor `README.md:74` 明言 "Legacy and `timeout: -1` calls wait for an answer or cancellation"。
- 我方已落缓解：`bounded-checkpoint-asks`（BUG-325）让 `-1` 被 deny、Ask 有界（600s pending），把"永久钉死"降为"≤600s 等待"；但"输入即答案"的绑定仍需宿主。
- 相关：BUG-325 卡（`_backlog/_archive/bugs/`）与本卡互为补充；BUG-326 的缺材料分支依赖"用户能用附件回答提问"。

## 当前情况

## 未决问题

## 下一步

## 方案与取舍

## 验收标准
