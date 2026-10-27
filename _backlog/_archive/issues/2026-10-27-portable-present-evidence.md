# Issue: 可携带的 FINAL present 证据

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Feature

## 问题与期望结果

`bsim publish` 目前只认 `$DSH_HOME/sessions/...` 里的 `deliverables/presented`。DSH 的 `present` 把文件写成绝对 process path，因此 case 移动后即使日志还在，`publish` 也会因为路径失配而失败；换 home 则连日志都没有。case 被宣传为可复制，但最后一步不可携带。

期望：Host half 在 `present` 事件发生时，把一个 case 相对路径的 receipt 写进 case；`publish` 优先用 receipt，日志仍是 primary evidence，两者都没有才失败。

## 当前情况

- `publish.mjs` 必须 `describeSessionLookup` 并读日志。
- `tool-present` 源码用 `ctx.fs.processPath(target)` 写绝对路径。
- 现有测试只覆盖同目录 symlink，没有覆盖移动后的 case。
- 安装手册已承认“换 home 无法复验 present”。

## 未决问题

- receipt 的位置：`logs/present.jsonl`（不新增 top-level 路径，不碰 `state.json`）。
- receipt 的信任：它是可伪造的 checkpoint，不是签名；日志仍 primary；数据卡写明。
- Host half 不在/headless：回退日志。

## 下一步

实现 Host `session/event` listener → receipt 读写 → publish 分支 → specs/tests/manual。

## 方案与取舍

- 不复制整份日志；只写一行 present 声明（session/seq/callId/turn/相对路径/时间）。
- 不新增 session event 类型；订阅已有事件。
- 不把 receipt 当权威；同一事实仍以日志为主，receipt 是 fallback。

## 验收标准

- 移动后的 case 带 receipt 时 `publish` 通过；无 receipt 且无日志时失败并给出可行动信息。
- receipt 的 session 或路径不匹配时不通过。
- Host half 在 present 事件后写出 receipt；不在时不影响 publish 的日志路径。
- `pnpm verify`、`pnpm test` 通过，新增移动 case 测试。

## Change map
- change_count: 1
- changes: 2026-10-27-portable-present-evidence
- why_this_many: 一个“closure 证据可携带”契约；Host 写入、publish 读取、数据卡说明必须一起落地。
- not_split_because: 只加 receipt 不改 publish 不解决问题；只改 publish 没有 receipt 可用。
- landing_order: receipt 模块 -> Host listener -> publish -> docs/tests。

## 落地关联
- change: `2026-10-27-portable-present-evidence` (archived 2026-10-27)
