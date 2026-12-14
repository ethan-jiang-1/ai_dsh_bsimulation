---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: none
family: command-commit-atomicity
---

# BUG-790: BUG-790: block writes the feedback request, then fails its journal entry

## 症状

`bsim block <case> --reason probe` 在 `journal.md` 不可写时退出 2，但请求行已经落在 feedback 账本：

~~~text
human/FEEDBACK.md: | ... | system | ... | BLOCK REQUEST: probe | pending | human_decision | |
journal.md:        （没有 "Block requested" 行）
~~~

重试不会被任何守卫挡住（`state.status` 未变），于是 feedback 里出现**第二条** `BLOCK REQUEST: probe`（实测 2 条），
而 journal 仍缺。一次 block 请求变成一次半提交 + 一次重复请求。

契约：`run/protocol::A block is a human-routed control state`（请求是进入 blocked 的人工路由入口）+
本组契约：请求与它的 journal 行描述同一件事，要么都写，要么都不写。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts::block` 在 `withLock` 内先 `appendFeedback`
（写 human/FEEDBACK.md），再 `appendJournal`（写 journal.md）。两次独立 append，第二次失败没有回滚；
守卫只读 state，所以重试重复第一条。owner 是 block handler 的两次写。

边界：正常 block 仍各写一行；`closed`/`blocked`/`superseded` 的拒绝不变；
`pendingBlockRequest` 的 `source=system` 过滤与 free-form human 行的区分不变。

## 复现

1. 任一 case（`bsim init` 后即可）。
2. `rm <case>/journal.md && mkdir <case>/journal.md`
3. `node packages/bizsim-pack/scripts/bsim/cli.mjs block <case> --reason probe; echo exit=$?`
   → `exit=2`；`bsim: G19: cannot append journal.md: it is a directory, not a regular file`；
   `grep -c 'BLOCK REQUEST: probe' <case>/human/FEEDBACK.md` → 1（实测）。
4. 重跑 → `exit=2`；同一 grep → 2（实测：同一个请求写了两条）。

## 本该红的检查

`tests/cli/commands.spec.ts` 与 `tests/lib/run/human-control.spec.ts` 只断言正常 block 的两行与
`pendingBlockRequest` 的语义；没有把 journal sink 变成失败点，也没有断言重试不重复请求（缺 commit-boundary 维度）。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a block whose journal append fails leaves no request behind`
- 边界: 正常 block 的两行各一次；blocked/closed/superseded 拒绝；`pendingBlockRequest` 的 source=system 过滤。

## 红绿证据

- 先红: （落修时填实测）
- 后绿: （落修时填实测）
- 变异: `pnpm backlog:prove-red BUG-790-block-request-audit-atomicity`

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`block`）、`packages/bizsim-pack/src/lib/ledger.ts`（`appendFeedback`/`appendJournal`）、`tests/cli/commands.spec.ts`。
