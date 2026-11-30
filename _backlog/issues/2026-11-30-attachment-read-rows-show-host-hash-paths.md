---
status: 推敲中
opened: 2026-11-30
type: 未定
---

# Issue: Conversation read rows show content-addressed attachment paths to business readers; display the leaf filename form

## 问题与期望结果
## 问题与期望结果

2026-11-30 实证（BUG-328 症状 b 半）：`对话` 页的 `读取` 行显示 `~/…/attachments/v1/files/<sha前2>/<sha>/<原文件名>` —— 业务读者看到的是宿主内容寻址哈希目录，不是自己那份文件名形态。机制（vendor 源）：`ui-tool/src/client/tool/models/tool-call-model.ts:257-261` 的 `argumentSummary` 用 `abbreviateHomePath(relativizeToCwd(...))`；附件的存储路径本身含真实文件名（`attachment-local/src/file-store.ts:68-77`）。

期望：附件库路径的 read 行向业务读者显示叶子文件名形态（或可点击的附件卡片），`轨迹`/技术明细保留原样绝对路径。

## 当前情况

- 提示层无法改变（read 工具需要真实路径）；pack 客户端无附件 basename 逻辑。
- 备选（重）：pack 经 `tool.call.toolview` 键槽接管 `read` 行渲染——会复制宿主整行展示事实（打开链接/浏览/图片变体），BUG-328 的 design.md 已记为拒绝项。
- 相关：BUG-328 卡（`_backlog/_archive/bugs/`）已修模型文案半；本卡为宿主渲染半。

## 当前情况

## 未决问题

## 下一步

## 方案与取舍

## 验收标准
