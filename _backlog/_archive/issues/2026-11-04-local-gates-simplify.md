---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: pre-commit is one verify:fast; no tree/cache/classifier; install test direct; CI runs one suite via coverage; fixtures remain; fast 3.2s, full verify 21.1s, test 983/983.
---

# Issue: 本地门禁减法：一条 fast 命令、一次 install、少一个缓存

## 问题与期望结果

刚落的 `fast-local-gates` 用 19 文件/+535 行把文档提交从 ~65s 降到 7s，但引入了
staged-path 分类器、report `tree` + 30 分钟复用、install 双路径、hook 文本断言。
这违反 UB-MODE 的“Subtract Before You Add / One decision in one place”：全量 gate
只应在 pre-push/CI 定义一次，pre-commit 应只有一条 fast 命令。

期望：pre-commit 固定 `pnpm verify:fast`（7s）；pre-push 全量；删除分类器、
report tree/缓存、install 复用和文本断言；CI 去掉重复的 `pnpm test`（
`test:coverage` 已跑同一 suite）；删掉 verify 已覆盖的真实树重复测试。

## 当前情况

- `dev/hooks/pre-commit` 有 staged-path 分流；docs 7s，code 65s；
- `checks/verify/verify.mjs` 写 `tree`（`git write-tree`）；
- `tests/checks/install-gate.test.mjs` 有 `freshGate()` 30 分钟复用；
- `tests/checks/local-gates.test.mjs` 用 grep 断言 hook 文本；
- `tests/checks/static-shapes.test.mjs` 真实树测试 3.9s，verify 已跑同一 gate；
- CI keyless 跑 `verify` + `test` + `test:coverage`，后两者是同一 suite。

## 未决问题

- 代码 commit 不跑测试是否可接受？——可接受：pre-push + CI 是完整证明边界；
  commit 只要求 fast gate。若未来要求 commit 级测试，再加回 full path，而不是
  重新引入分类器。
- install 是否只跑一次？——本轮 pre-push 会 verify + test 各一次（约 15s 重复），
  接受；要彻底一次需把 spec-trace 的 install proof 改成 gate proof，另卡。
- `local-gates.test.mjs` 保留什么？——只保留 `runAllGates` skip 行为测试；删文本断言。

## 下一步

1. 删 `dev/hooks/pre-commit` 的分类器，固定 `pnpm verify:fast`；pre-push 不动；
2. 删 `checks/verify/verify.mjs` 的 `stagedTree`/`tree`；
3. `tests/checks/install-gate.test.mjs` 恢复直接 `checkPackInstall`；
4. `tests/checks/local-gates.test.mjs` 删 hook 文本/install 复用断言；
5. CI 去掉 `pnpm test`；删 `tests/checks/static-shapes.test.mjs` 和
   `tests/checks/complexity.test.mjs` 的真实树断言；
6. 更新 AGENTS/dev/README/60/64/checks/tests README；新增 D107 取代 D106 的
   分类器/缓存子句。

## 方案与取舍

- **固定 fast + pre-push full（选中）**：最少概念；code commit 7s，push 65s。
- **保留分类器**：code commit 65s，但 commit 级测试；引入第二套“什么是 gate”的
  判断，UB 反对。
- **pre-commit 只 verify（25s）**：不引入 fast flag，但 pack-install 在每次
  commit 付；高负载仍慢。
- **保留 report 缓存**：多一个状态源和时间窗；同 tree 判定不覆盖 worktree 变化；
  删除。

## Change map

- change_count: 1
- changes: `2026-11-04-local-gates-simplify`
- carried_by: none
- why_this_many: hook/verify/install-test/CI/duplicate-test 是同一“减少重复证明”的
  验收面；无行为 delta，走 `skip_specs`。
- not_split_because: 删缓存而不改 install/CI 会留下两套证明；改 CI 而不删重复测试
  仍重复。
- landing_order: none

## 验收标准

- pre-commit 只有一条 `pnpm verify:fast`（vendor guard 保留）；
- `verify.mjs` 报告不再有 `tree`；install 测试直接跑 `checkPackInstall`；
- `local-gates.test.mjs` 不再 grep hook 文本；
- CI keyless 只有 `verify` + `test:coverage`；
- `static-shapes`/`complexity` 的 fixture 测试保留，真实树断言删除；
- `pnpm verify`/`test`/`test:coverage`/`openspec:check` 全绿；AGENTS ≤140 行；
- 无产品行为、schema、vendor 变化。

## 落地关联

- change: `2026-11-04-local-gates-simplify` (archived 2026-11-04)
