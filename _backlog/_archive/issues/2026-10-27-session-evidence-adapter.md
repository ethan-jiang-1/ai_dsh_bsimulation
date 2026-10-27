# Issue: 会话证据适配器与 canonical path

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Task

## 问题与期望结果

`session-log.mjs` 硬编码 v3/v4 + 自己扫 zstd 帧；`findWorkspaceSessions` 解压每个会话；trace gate 依赖 system prompt 里出现 `BizSim|推演主编|商业推演`。DSH 换 session format 或 prompt 结构时，link/trace/publish 会以“我们的 bug”的样子失败；大 home 下 `--orphans` 可能很慢。会话 cwd 比较用 `path.resolve`，symlink case 会误判。

期望：一个 adapter 声明支持的 generation；未知 `session.vN` fail loud 并给版本；只解首帧/逐帧找 header；cwd 用 canonicalPath；trace gate 不再依赖 prompt 散文。

## 当前情况

- `LOG_CANDIDATES` v3/v4；`readSessionText` 全量解压。
- `readSessionHeader` 全量解压后找第一行。
- `attachSession`/trace gate/cwdMismatch 用 `path.resolve`。
- `checkTrace` 有 prompt 正则。
- 测试用 synthetic v4；没有多帧/未知 generation 负例。

## 未决问题

- trace gate 的 persona 检查：改为 `agentPreset === 'lead'` + Lead tool face；system prompt 只作为 trace 输出，不作 gate。
- 未知 generation：`describeSessionLookup` 增加 `supported`/`unsupported`，错误文本列支持版本。
- 性能：逐帧解压直到找到 `session` 事件；不再一次性解压整包。

## 下一步

adapter 重构 → canonicalPath → trace gate → fixtures/tests → specs/docs。

## 方案与取舍

- 不自己解析 DSH 的“未来格式”；未知就报错，不猜。
- 不用 `displayPath` 当键；用 canonicalPath 比较。
- 不改 DSH 日志；只读。

## 验收标准

- 多帧 zstd 的 header 在第二帧也能读到，且只解需要的帧。
- 只有 `session.v5.jsonl` 时，link/trace/publish 报“不支持 v5，支持 v3/v4”，不静默当成缺失。
- symlink case 的 session cwd 匹配成功。
- trace gate 不再因 prompt 文案变化而失败；缺 Lead preset/tool face 仍失败。
- `pnpm verify`、`pnpm test` 通过。

## Change map
- change_count: 1
- changes: 2026-10-27-session-evidence-adapter
- why_this_many: 一个会话证据 adapter 契约；格式、路径、gate 依赖是同一条读取边界。
- not_split_because: 只改格式不改 canonical path 仍有 symlink 误判；只改 gate 不解决未知格式。
- landing_order: adapter -> canonical -> gate -> fixtures/tests/docs。

## 落地关联
- change: `2026-10-27-session-evidence-adapter` (archived 2026-10-27)
