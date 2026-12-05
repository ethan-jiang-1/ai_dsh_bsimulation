---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: case-session-liveness
---

# BUG-593: Cases 的『会话已挂接』不校验会话存活：dead linked session 仍标已挂接，点开却只能进只读 viewer

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Cases hub）要求 Cases 只标记**有效**的挂接/当前状态并如实归属会话；`docs/architecture/cockpit.md`（Cases）规定打开案件时复用 live 非空白 linked 会话，否则打开只读 viewer。
- **实际观察**（真实 Chromium，`case-c2-e2e` / `runs/case-reviewed`）：
  1. `state.session_id = session-62b9e70d-…`；`/api/session/list` **不包含**该会话（已随 dev 会话清理消失）。
  2. `POST /bizsim/cases` 仍返回 `session:"linked"`、`sessionId:"session-62b9e70d-…"`；Cases 行显示 **`会话已挂接`**。
  3. 点 `打开`：没有 live 会话可复用 → 进入只读 viewer；`在对话里回答；这里只读` 指向的对话并不存在（由此产生 BUG-592 的死路）。
  4. 也就是说，「会话已挂接」只是在复述一个非空 id，而不是「这个会话现在可打开」；用户会以为自己的对话还在，实际点开只能浏览。
- **影响**：Cases 是管理者的收件箱；一个已失效的挂接状态会让用户反复点开、找不到对话，并把待决案件误判为可继续。
- **证据**：`runtime/explore/evidence/BUG-593/evidence.json`、`runtime/explore/evidence/BUG-592/r9-4-viewer.png`。

## 根因

- `POST /bizsim/cases` 的 `session: 'linked'` 与 `sessionId` 直接从 `state.session_id` 透传，没有与当前 DSH 会话列表取交集；客户端 `cases.mjs` 也只渲染这个字段，没有 liveness 校验。
- `openCase` 自己会检查 live（`liveLinkedSessionId` 需要 session 在快照里且非 blank/archived），所以「打开」会退化为 viewer——**标签与打开行为使用了两套不同的 liveness 判断**，UI 显示比实际更乐观。
- 必须不受影响的相邻路径：真正 live 的 linked 会话仍显示 `会话已挂接` 并可复用；未挂接（sessionId 为空）仍显示 `会话未挂接`；closed 案件的只读浏览不变；不得把 dead session 误判为 live 而尝试打开。
- 证伪观察：若 dead linked session 的 Cases 行显示 `会话已失效/未挂接`（或提供重绑入口），且 live 的仍显示已挂接，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Cases/打开入口必须用同一套会话 liveness 判断：dead linked 会话既不能标「已挂接」，也不能成为待决案件的死路。
- 同组: BUG-592（pending HITL + dead session 的 viewer 死路）
- 不并组: BUG-591（viewer composer 可发送）是写入口；BUG-574（新建会话继承 run）是新建入口。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a dead linked session is not labelled linked in Cases`
- 保持 live linked 显示已挂接并可复用、未挂接显示未挂接。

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
