# Issue: 升级兼容与 copy-forward migration

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Feature

## 问题与期望结果

`agent_pack.digest` 覆盖 `workspace/` 在内的整个 agent/CLI surface，每个写命令都 `assertAgentPack`。任何 skill、模板、`src/` 变化都会让在途 case 立刻不能写，而一个 profile 只能装一个 pack 版本；用户只能装回旧 tarball 或开新 case。发布后每个 patch 都会冻结所有在途 case。

期望：兼容单位改为 `run_schema_version`/gate set；digest 是审计信息，同 schema 下可显式 `accept-pack`；不同 schema fail-closed；提供 copy-forward `migrate-case`，旧 case 不被改写；behavior/assets digest 分离，`workspace/` 变化不再让旧 case 不能写。

## 当前情况

- `packIdentity` 的 SURFACE 含 `workspace`。
- `assertAgentPack` 对任何 digest 差异抛错；`checkAgentPack` 失败。
- 无 `accept-pack`、无 `migrate-case`；D59 选择 no migration。
- `RUN_RECORD` 记录 full digest。

## 未决问题

- 是否提升 `RUN_SCHEMA_VERSION`：本次不提升，新增 `behavior_digest`/`assets_digest` 为向后兼容字段；旧 case 无字段时仍用 full digest。
- `accept-pack` 的记录位置：`state.pack_accept`（单一写者，不新增文件）。
- `migrate-case` 的 session：清空 `session_id`，记录 `migrated_from`；新目录是 new case。

## 下一步

digest 拆分 → compare/assert 语义 → accept-pack → migrate-case → specs/tests/docs/manual。

## 方案与取舍

- 不自动迁移、不原地改 schema；只 copy-forward。
- 不把 digest 当唯一真理；schema 是 promise，digest 是 audit。
- 不提升 schema 版本，避免把 v10 全部打成 legacy；新增字段可选、兼容读。

## 验收标准

- 同 schema、不同 behavior digest：写命令拒绝并提示 `bsim accept-pack`；accept 后继续。
- 不同 schema：fail-closed，提示不支持。
- `migrate-case` 在新目录得到新 run_id、清空 session、记录来源；旧目录 state 不变。
- `workspace/` 变化不改变 behavior digest；skill/src 变化改变它。
- `pnpm verify`、`pnpm test` 通过。

## Change map
- change_count: 1
- changes: 2026-10-27-case-compat-and-migration
- why_this_many: 一个“升级兼容”契约；digest 语义、accept 标记、copy-forward 是同一条兼容承诺。
- not_split_because: 只放宽 assert 没有 audit；只加 migrate 不解决同 schema 的日常升级。
- landing_order: digest 拆分 -> compare/assert -> accept-pack -> migrate-case -> docs/tests。

## 落地关联
- change: `2026-10-27-case-compat-and-migration` (archived 2026-10-27)
