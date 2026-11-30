---
status: 推敲中
opened: 2026-11-30
type: 未定
---

# Issue: No pack-declarable default transcript detail level for business readers (reasoning/process-detail visibility is a host user preference)

## 问题与期望结果
## 问题与期望结果

2026-11-30 实证（BUG-328 症状 b 半）：zh 业务会话的 `对话` 页直接显示英文 reasoning/过程明细；其可见性是宿主用户偏好（`ui-chat/src/client/presentation-policy.ts:23-52`：compact 隐藏 `liveProcessDetail`/`settledReasoningPreview`，standard/detailed 显示），pack 无法为业务 profile 声明默认档。

期望：宿主提供可由插件/profile 声明的 transcript detail 默认档（如业务组合默认 compact），用户偏好仍可覆盖。

## 当前情况

- BizSim 的立场：`轨迹`/技术明细保留工程原样面（宿主逐字渲染已保证）；本卡只求"默认档"可声明。
- 我方已落：五 persona 的交付语言边界点名思考/步骤叙述（`2026-11-30-model-copy-follows-delivery-language`，BUG-328）——模型文案半已修；本卡是宿主可见性半。

## 当前情况

## 未决问题

## 下一步

## 方案与取舍

## 验收标准
