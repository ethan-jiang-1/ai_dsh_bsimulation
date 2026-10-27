# Issue: case root 发现与 init 守卫

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Task

## 问题与期望结果

`bsim list/index` 的根是 `positional > BSIM_CASES > ./runs`，不读 setup 记录。setup 之后新开 shell 没有 `BSIM_CASES` 时，`bsim list` 会去看 `./runs`，不是配置的 case root。`bsim init` 只拒绝 pack/profiles，不拒绝 `$DSH_HOME/sessions`、`bizsim`、`workspace-documents`，agent 传错路径会污染会话状态。

期望：`list/index` 解析 `positional > BSIM_CASES > 唯一 setup 记录 > ./runs（warning）`；`init/index` 拒绝所有 DSH-owned 根；一个 resolver 和一个 guard 拥有这两个规则。

## 当前情况

- `runsRootOf` 只有 env/positional/`./runs`。
- `assertRunLocation` 只查 pack/profiles。
- `index` 的 root guard 与 init 重复、且不完整。
- 没有多 profile 记录时的歧义处理。

## 未决问题

- 多个 setup 记录时：没有 `BSIM_CASES` 就报错并列出 profile，不猜。
- schema 1 记录：只有一个，直接使用。
- `./runs` 回退：打印 warning 说明“未找到 setup 记录”。

## 下一步

抽 `resolveCasesRoot` → 改 list/index → 抽 `assertCaseRoot` → 改 init/index → tests/docs。

## 方案与取舍

- 不扫盘猜项目；只读 setup 记录。
- 不把 `./runs` 设为默认静默路径；它保留给 repo 开发，必须带 warning。
- 不新增 home 注册表；setup 记录已经是部署来源。

## 验收标准

- setup 后无 `BSIM_CASES` 的 `bsim list` 使用 setup `casesRoot`。
- 多个 profile 记录且无 env 时给出可行动错误，不静默选一个。
- `init` 在 sessions/bizsim/workspace-documents 内失败；在用户 case root 内成功。
- `index` 同样拒绝受保护根。
- `pnpm verify`、`pnpm test` 通过。

## Change map
- change_count: 1
- changes: 2026-10-27-case-root-resolution
- why_this_many: 一个“case root 只有一个解析器”契约；发现和守卫必须共享同一组根。
- not_split_because: 只改 list 不保护 init 仍会污染 session；只加守卫不解决新 shell 找错根。
- landing_order: resolver -> list/index -> guard -> init/index -> tests/docs。

## 落地关联
- change: `2026-10-27-case-root-resolution` (archived 2026-10-27)
