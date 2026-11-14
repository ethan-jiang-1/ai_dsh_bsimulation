---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-042: Brief/Decision/Process 的 FINAL 链接丢掉 session 绑定

## 症状

三个 **loaded** surface（Brief ready、Decision、Process）的 FINAL 链接都指向
`/bizsim/final?run=<session cwd>`（项目 workspace），而不是绑定的 run：

```text
Brief ready FINAL href:  /bizsim/final?run=%2F...%2Fproject
Process FINAL href:      /bizsim/final?run=%2F...%2Fproject
Decision FINAL href:     /bizsim/final?run=%2F...%2Fproject
```

只有 Brief 的 legacy/not_ready/no-case 分支直接构造 `FinalLink` 并传了
`sessionId`。多 run 的 workspace 里 host 无法从 workspace 解析到具体 run，点击
FINAL 得到 404 `{"code":"not-a-run"}`；单 run 的 workspace 只是碰巧能解析。

先前记录说“Decision 视图传了 session，所以正常”是**错的**：`decisionDocument`
自己读 `props.sessionId`（`brief.mjs:314`），但 `DecisionView` 调用它时没有传
（`brief.mjs:229`），所以同样是 undefined。

## 根因

- `packages/bizsim-pack/src/client/surfaces/brief.mjs:98`：ready 分支调用
  `briefDocument({t, p, cwd})`，丢掉 `props.sessionId`；`briefDocument` 自己支持
  `sessionId`（`brief.mjs:197`）。
- `packages/bizsim-pack/src/client/surfaces/brief.mjs:229`：Decision 分支调用
  `decisionDocument({t, p, cwd, locale})`，同样丢掉 `props.sessionId`；
  `decisionDocument` 的 footer 在 `brief.mjs:314` 支持它。
- `packages/bizsim-pack/src/client/surfaces/process.mjs:53`：`processDocument({t,p,d,cwd,locale})`
  没有 sessionId；`process.mjs:199` 的 footer `FinalLink` 只用 `cwd`，且
  `processDocument` 从不读 `props.sessionId`。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-final-link.mjs
# Brief ready FINAL href:  /bizsim/final?run=<workspace>
# Process FINAL href:      /bizsim/final?run=<workspace>
# Decision FINAL href:     /bizsim/final?run=<workspace>
# decisionDocument only if sessionId forwarded: /bizsim/final?session=session-audit
# real host, two-run workspace: ?run=<workspace> -> 404 not-a-run
```

脚本用真 bundle 渲染三个 surface，并用真实 `/bizsim/final` handler 请求生成的
href。

## 本该红的检查

现有客户端测试只断言单 run / 特定分支的 FINAL 链接，没有“loaded 的
Brief/Decision/Process 三处 href 都带 session”的断言；`decisionDocument` 的单测
传了 sessionId，但 `DecisionView` 的调用点没有覆盖。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` ::
  `the loaded Brief, Decision, and Process link FINAL through the session`：
  三个 href 都是 `/bizsim/final?session=<id>`，并能在双 run workspace 上 200。
- `brief.mjs:98` 与 `:229` 传 `sessionId: props.sessionId`；`process.mjs` 的调用、
  `processDocument` 与 footer 都透传 `sessionId`。
- 保留无 session 时按 cwd 的 fallback。

## 修复关联

- 期望 `fix: direct`（三个调用点 + process prop）。
- oracle：`openspec/specs/cockpit/spec.md:13`（session's bound run）、`:54`
  （SHALL link to FINAL）、`:289`（process tab FINAL link）；archived workspace-entry
  design decision #4「client always passes `?session=`」。
- 证据（2026-11-14，direct）: `tests/contracts/cockpit-client.spec.mjs` :: the loaded Brief, Decision, and Process link FINAL through the session 先红后绿；`pnpm test` 全lane通过。
