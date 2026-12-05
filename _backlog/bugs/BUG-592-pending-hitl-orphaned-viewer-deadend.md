---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: case-session-liveness
---

# BUG-592: 有 pending H1 的历史案件在只读 viewer 里没有可回答入口：『在对话里回答』指向已不存在的会话，唯一动作是新建推演

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Case session binding / Cases）规定从 `Cases` 打开既有案件时**复用 live 非空白已挂接会话，否则打开临时只读 viewer**；`openspec/specs/cockpit/ui/spec.md` 要求 Cases hub 标记有效挂接状态并让用户处理待决事项。viewer 的「下一步: 待你决定」必须存在一个可回答的去处。
- **实际观察**（真实 Chromium，`case-c2-e2e` / `runs/case-reviewed`）：
  1. 案件 `phase=reviewed`，`state.session_id=session-62b9e70d-…`；查询 `/api/session/list`：该会话**不存在**（已随 dev 会话清理消失）。
  2. `Cases` 行仍显示 `待你决定 / 已评审 / 有已记录的缺口 / 会话已挂接`——「会话已挂接」与真实（不存在）矛盾。
  3. 点 `打开`：由于没有 live 会话，进入**只读 viewer**；横幅 `只读查看历史案件 case-c2-e2e`，动作只有 `打开简报 / 决策工作台 / 开启全新商业推演`。
  4. 右栏 Brief 显示 `你的决定 → 路线选择 → 待你审查反方分歧并拍板` 与四个选项，并写 **`在对话里回答；这里只读`** + `下一步: 待你决定：路线选择`。但页面上**没有任何可打开的对话/会话入口**；唯一可见动作「开启全新商业推演」是新建另一个案件，不是回答这个 H1。
  5. 因此一个等待人工 H1 的案件被永久卡住：用户被要求「在对话里回答」，却没有对话可回；若按 banner 提示去「开启全新商业推演」，旧案件仍停在 reviewed/待你决定。
- **影响**：H1/H2 等人工检查点可能永远无法完成；`Cases` 的「待你决定」分组会持续积累无法推进的案件。当前唯一的非设计路径是绕过「这里只读」直接往 viewer composer 输入（BUG-591），一旦 591 修好，这条死路就完全暴露。
- **证据**：`runtime/explore/evidence/BUG-592/evidence.json`、`runtime/explore/evidence/BUG-592/r9-4-viewer.png`。

## 根因

- `openCase` 只在「linked session 存在且非 blank」时复用它；否则创建空白 viewer。viewer 的只读设计（BUG-562 后移除写 CTA）没有为「有 pending HITL 但会话已失效」提供恢复路径：既不重建一个 run-bound live 会话，也不引导用户如何继续；banner 只给「开启全新商业推演」（新案件）。
- `Cases` 的 `session: 'linked'` 标签仅基于 `state.session_id` 非空，不校验该会话是否仍在 `sessions.list`；陈旧 id 仍显示「会话已挂接」。
- 必须不受影响的相邻路径：有 live linked session 的案件仍复用；无 pending HITL 的 closed viewer 保持只读浏览；「开启全新商业推演」仍是新案件入口；不得静默在旧案件上写。
- 证伪观察：若有 pending HITL 且 linked session 失效时，viewer 提供明确的「打开/重建会话继续回答」入口（或明确说明并给出可执行恢复），且 Cases 标签区分 live/stale，则本卡不成立。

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
- 共同契约: Cases/打开入口必须用同一套会话 liveness 判断：dead linked 会话既不能标「已挂接」，也不能成为待决案件的死路；pending HITL 必须有一个可达、可回答的会话入口。
- 同组: BUG-593（dead linked 仍标「会话已挂接」）
- 不并组: BUG-591（viewer composer 可发送）是绕过只读的写入口；BUG-562（CTA 移除）是历史；BUG-579（HITL 可见性）是 Brief 不渲染。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a pending HITL with a dead linked session offers a way to open and answer it`
- 保持 live 会话复用、closed viewer 只读、新推演入口不变。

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
