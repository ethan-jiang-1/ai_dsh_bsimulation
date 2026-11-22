# Tasks

## 1. One identity write

- [ ] 1.1 Red: `tests/lib/case/case-export.spec.mjs` :: `import clears a foreign session pointer`
- [ ] 1.2 Red: `tests/cli/export.e2e.mjs` :: `an imported case is unlinked, not foreign`
- [ ] 1.3 `importCase` rewrites `state.json` with `session_id: null` + `migrated_from`
- [ ] 1.4 Update `checks/test/suite-census.json`; re-cut `_dist/安装手册.md`

## 2. Sighting

- [ ] 2.1 Real entry: export a case with a session, import it, confirm `session_id`
  null and `bsim check --gate trace` names "not linked" (not a missing foreign log)
- [ ] 2.2 Falsifier: delete the identity rewrite; the named regression goes red

## Delivery Record

- 外部行为: import 创建的案例 `session_id` 为 null，`migrated_from` 记录源 run/schema/digest/session/时间；其余文件与归档一致；manifest/hash 校验不变；`bsim check --gate trace` 报“未挂接”而不是外来 session 的 missing log。
- 影响面: `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/lib/case/case-export.spec.mjs`, `tests/cli/export.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 已复现（`runtime/verify-wave/g`）：import 后 `state.session_id` 仍是源 home 的 `session-a7dc8521-…`；`bsim check --gate trace` 报 `session log not found for …`。
- 证据坐标: `_backlog/bugs/BUG-221-import-keeps-foreign-session.md` 的复现段
- 先红检查: 未修树上 import 原样写回 `state.json`；断言 imported `session_id === null` 失败。
- 未执行的检查: 新回归、`prove-red`、全量测试待 apply。

## Deviation Register

- none: no deviation
