# Issue: 会话日志读取是整文件的，内存随日志线性增长

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`readSessionText` + `readEvents` 把整份日志读进内存、解压成一个大字符串、再
parse 成一个事件数组。实测 42MB 文本（40 条 1MB 工具结果）峰值 RSS 336MB；
日志再大就是 OOM，而不是一条可操作的错误。

期望：summary / timeline / present 扫描按事件增量处理，内存由**最大单条事件**
决定，而不是整份日志；跨 chunk / 跨 zstd frame 的行仍然只 parse 一次。
`readSessionText`/`readEvents` 保留给 fixture 与测试（会物化，文档写明）。

## 当前情况

- 42MB / 40 events：27ms，336MB RSS。
- zstd 路径先读压缩文件（较小，可接受），但把整份解压文本拼成一个 String。
- `summarizeSessionLog` 持有全部 events；`sessionTimeline` 先建全量 rows 再 slice；
  publish 用 `readEvents` 后 `find`。

## 未决问题

none: 流式方案与保留接口已定。

## 下一步

开 change `streaming-session-log`：adapter requirement 加一句、三个测试、
summary/timeline/publish 改增量。

## 方案与取舍

- **chunk + StringDecoder + carry**：处理 1MB 读块与多字节字符边界；zstd 按 frame
  feed，行跨 frame 用 carry。
- **`forEachSessionEvent` 可提前停**：present 扫描命中即停，不再读完。
- **summary 文本字段封顶 1MB**：assistantText/systemText 只用于"有没有/最后一条"，
  不需要全量。
- 保留 `readEvents`/`readSessionText`：fixture 与契约测试用；文档标注它们会物化。
- 不引入 worker/子进程：复杂度不抵收益。

## 验收标准

- 42MB 日志的 summary 结果与旧实现一致（事件数/类型/计数）。
- 1.5MB 单行、跨两个 zstd frame 的行都只 parse 一次。
- 扫描在第一处命中时提前停止（`stopped: true`）。
- `pnpm test` 绿；80 的限制说明改成流式表述。

## Change map
- change_count: 1
- changes: streaming-session-log
- why_this_many: 一个 adapter 读取契约；summary/timeline/publish 共用同一读取器。
- not_split_because: 只改 summary 会让 timeline/publish 继续物化；只改 publish 不解决根因。
- landing_order: requirement -> 测试 -> adapter -> publish -> 80 -> 关闭本卡。

## 落地关联
- change: `streaming-session-log` (archived 2026-10-28)
