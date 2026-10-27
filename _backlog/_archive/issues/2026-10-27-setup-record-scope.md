# Issue: setup 记录按 profile 隔开

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Task

## 问题与期望结果

`$DSH_HOME/bizsim/setup.json` 是 home 级单记录，但一个 home 可以有多个 profile。跑第二个 profile 的 setup 会覆盖第一个；`detectProfileMode` 还会复用另一个 profile 的 dedicated/shared 模式，可能给 shared profile 误加 Lead/中文/workspace confinement。

期望：setup 记录是 per-profile registry（schema 2）；schema 1 记录兼容读；setup/doctor 只读同 profile 的记录；下一个 setup 写入时升级为 registry。

## 当前情况

- `setupPath(home)` 只有 home。
- `readSetup(home)` 返回单记录；`detectProfileMode` 不检查 profile。
- `doctor` 报 `setup-profile` 不一致，但 setup 已经覆盖。
- 测试直接读 `setup.json` 顶层字段。

## 未决问题

- 文件形状：`{schema:2, profiles:{<name>:record}}`；不另建多文件。
- schema 1 迁移：读时兼容；写时合并成 schema 2；旧记录保留在 `profiles` 下。
- `clean` 的 `--profile` 语义：只删该 profile 记录；无 profile 删整个 registry。

## 下一步

改 `env.mjs`/`setup.mjs`/`doctor.mjs`/`clean` → 更新测试 → specs/docs。

## 方案与取舍

- 不用多文件：registry 一个文件更容易清理和审计。
- 不强制迁移：旧记录在读取时兼容，写时升级。
- 不改 profile 本身的行为；只改部署记录的作用域。

## 验收标准

- 同一 home 两个 profile 各跑 setup，两个记录都在，互不覆盖。
- 第二个 setup 的 mode 来自自己的 profile，不来自另一个。
- schema 1 记录仍可被 doctor 读取；再跑 setup 后变 schema 2。
- `clean --profile` 只删一个；无 profile 删整个 registry。
- `pnpm verify`、`pnpm test` 通过。

## Change map
- change_count: 1
- changes: 2026-10-27-setup-record-scope
- why_this_many: 一个部署记录作用域契约；读写与迁移必须一起改。
- not_split_because: 只改写会让旧读路径误读；只改读会让下一个 setup 继续覆盖。
- landing_order: registry 读写 -> setup 使用 -> doctor -> clean -> tests/docs。

## 落地关联
- change: `2026-10-27-setup-record-scope` (archived 2026-10-27)
