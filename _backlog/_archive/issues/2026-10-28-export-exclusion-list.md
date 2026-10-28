# Issue: export 的 manifest 谎报排除了什么

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`bsim export` 的 manifest 里 `excluded` 是常量
`['session-log', '.bsim.lock', 'tmp']`，而实际跳过的是 `.bsim.lock`、`.git`、
`node_modules`、任何 `manifest.json`、`*.tmp`、`*.tar`、`*.tgz`（外加
`--no-history` 时的 `history/`）。收件人从 manifest 看不出 `.git` 与
`node_modules` 被丢掉了。

期望：`excluded` 从真实跳过集合派生，并与 run-protocol 的 export requirement 一致。

## 当前情况

- `case-export.mjs` 的 `SKIP_NAMES` / `SKIP_SUFFIX` 是真实规则；
- manifest 字段是手写常量；
- requirement 已列出这些排除项，manifest 只是没照做。

## 未决问题

none: 实现与既有 requirement 对齐，不改契约。

## 下一步

已修：`excluded` 由 `SKIP_NAMES`/`SKIP_SUFFIX` 派生；export 测试断言八个条目。

## 方案与取舍

- **派生而不是再写一份**：跳过规则只有一处所有权。
- 不把 `history/` 放进 `excluded` 常量：它只随 `--no-history` 条件生效，由文件
  列表本身表达。
- 不改 tar 内容或哈希；只有 manifest 的一个字段变准。

## 验收标准

- `manifest.excluded` 含 `.bsim.lock`、`.git`、`node_modules`、`manifest.json`、
  `*.tar`、`*.tgz`、`*.tmp`、`session-log`。
- export/import roundtrip 不变；`pnpm test` 绿。

## 触发词扫描

活跃触发词逐条过：与 export 字段无关，不触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 实现对齐既有 requirement，没有契约变化。
- not_split_because: 一个字段的一个来源。
- landing_order: case-export -> export 测试 -> 80 -> 关闭本卡。

## 落地关联
- change: none (implementation-only; the export requirement already names the exclusions)
