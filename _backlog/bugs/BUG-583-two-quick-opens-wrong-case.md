---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-583: 连续快速打开两个案件时 last-call-wins：最后点击 B 却被先点击的 A 覆盖，静默落到错误案件

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Cases hub）要求打开案件是用户可预期、只作用于所点案件的动作；`docs/architecture/cockpit.md`（Case session binding）要求 viewer 的创建/绑定不互相干扰。
- **实际观察**（真实 Chromium，Playwright 注入 2.5s 的 `POST /bizsim/session/enter` 延迟以模拟慢宿主）：
  1. 在 `案件` 列表点 `case-rich` 的 `打开`，250ms 后再点 `case-whatif` 的 `打开`。
  2. 最终屏幕停在 **`case-rich`**（`只读查看历史案件 case-rich` + 右栏 `决策评审 · case-rich`），即**先点**的案件；最后一次点击的 `case-whatif` 被覆盖。
  3. 两个 viewer 会话都被创建/绑定；`session/enter` 调用顺序为 case-rich(view) → case-whatif(bind) → case-rich 最后激活。其它卡片的 `打开` 在开启中仍可点，`openSelected` 没有 open token/取消。
  4. 用户会读到错误案件的决策简报/HITL 语境，且无任何提示。
- **证据**：`runtime/explore/sa-cases/09-race-two-cases.mjs`、`runtime/explore/sa-cases/09-race-two-cases.png`。


## 根因

- `surfaces/cases.mjs` 的 `openSelected` 只有 `busy` 状态，没有每次打开的 generation/AbortController；`surfaces/actions.mjs` 的 `openCase`/`activateCaseSession` 在各自的异步链结束后无条件 `uiWorkspace.openSession`，先发起的慢链会覆盖后发起的快链。
- 必须不受影响的相邻路径：单次打开仍复用 live linked session / 打开只读 viewer；错误路径仍显示 `打开失败: HTTP …`；当前案件标记与 host currentRun 一致。
- 证伪观察：若第二次点击被禁用/排队，或 stale 的激活被丢弃（最终显示最后点击的案件），则本卡不成立。


## 复现

1. 打开隔离 dev GUI → `案件`。
2. 在 `page.route('**/bizsim/session/enter')` 中只对第一个含 `case-rich` 的请求延迟 2500ms。
3. 点 `case-rich` 的 `打开`，250ms 后点 `case-whatif` 的 `打开`，等 6s。
4. 最终 banner/右栏为 case-rich（先点者），而最后点击是 case-whatif。


## 本该红的检查

- **并发/竞态面**：没有测试对「两次打开交错完成」做断言；所有 open 测试都是单次串行。`probes/e2e/journey.mjs` 也不模拟慢 enter。
- 这是「异步动作无 generation、后发被先发覆盖」的缺口。


## 修复编组

- 编组: solo
- 共同契约: 打开案件必须有一个 surface 级 open generation；只有最新一次目标可以激活会话，其余丢弃。
- 不并组: BUG-563（多标签 viewer 退场）不同：那是退场；本卡是并发打开。

## 修好判据

- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a stale case open cannot activate over the latest one`
- 单次打开、live reuse、错误提示保持；开启期间其它卡片 `打开` 禁用或排队。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
