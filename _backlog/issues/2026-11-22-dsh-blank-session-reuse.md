---
status: 推敲中
opened: 2026-11-22
type: Task
---

# Issue: A blank session whose effective directory changed is reused as a new session

## 问题与期望结果

DSH 的“新会话”会复用 workspace 里 `sessionListMetadata.blank === true` 且
`summary.cwd === workspace.path` 的会话（`ui-workspace/src/client/navigation.ts` 的
`createInWorkspace`）。`summary.cwd` 取 `header.cwd`，而 blank 只在 `turn/start` 时翻
false；因此一个被 `POST /bizsim/session/enter` 用 `mode: view` 指到案件、但没有开 turn
的会话，仍然是“可复用 blank”。点“新会话”会回到同一个会话，案件继续显示，无法到达
no-case 空态。

消费者：[BUG-185-new-session-inherits-case](../_archive/bugs/BUG-185-new-session-inherits-case.md)
（P1，`需要人`，用户已选 A：上游 DSH）。

期望：blank 复用的判定必须排除“effective working directory 已偏离 `header.cwd`”的
会话；或者 DSH 提供公开入口让 host 插件声明一个会话不可复用。修复后，新会话应是
一个新的、无案件绑定的会话，`/bizsim/projection?session=<new>` 回 404 `no-run`。

## 当前情况

J12 的真实会话 `session-9f376b85…`：

- `identity.cwd` = `/…/runtime/e2e-operator/project`，`inheritedEventCount: 0`
- `workingDirectory.val` = `/…/runtime/e2e-operator/project/runs/case-rich`
- `sessionListMetadata.blank: true`
- `case-rich/state.json` 的 `session_id` = `session-a7dc…`，不是 9f

9f 是 view 会话；它没有开 turn，所以仍是 blank。`enterSession` 只调
`workingDirectory.set`，不产生 `turn/start`。pack 侧没有公开的“标记 non-blank”入口，
加严格 ownership 会破坏 `mode: view`；`vendor/dsh` 只读。因此这不是 pack 侧能干净
修复的缺陷。

2026-11-23 补充：`case-view-transient` 只阻止**新** viewer 成为 workspace 成员；修复前
创建的 viewer 仍留在成员表里，且复用不会翻 `blank`，所以它在真实 workspace 上被反复
选中，不是“reused once”。这条残留已由 **BUG-223 / `retire-stale-viewers`** 修复：
read-only 打开案件时，client 把 workspace 的 blank 成员作为 candidates 交给 host，
host 只退役“成员 + 无 turn/无用户消息 + 最后一个 working-directory/change 是本 run +
不是 run owner”的会话。在 `runtime/e2e-operator/project` 上，J10 打开 `case-rich` 后
`session-6243c8a1…`、`session-07535377…`、`session-394a07db…` 被写入
`archivedSessionIds`；owner 与 `state.session_id` 未变。

J12 的页面断言仍未采集：当前页面把「新会话」渲染成 `aria-label="新建会话"` 且文本含
快捷键的按钮，probe 的 `clickExact('新会话')` 点不到；改成 aria/前缀匹配后，按钮打开
的是会话命令入口，不是直接建会话。probe 需要单独改；不得把 J12 的 FAIL 当作本修复的
判据。上游“blank 复用应看 effective directory”的语义仍是本卡保留的部分。

## 未决问题

1. blank 复用的 owner 是 DSH 的 session 语义，还是 pack 的产品行为？
2. 若归 DSH：是用 `workingDirectory !== header.cwd` 作为排除条件，还是给 host 插件
   一个“不可复用”的公开标记？
3. 修复后 `mode: view` 的只读会话边界是否保持不变？

## 下一步

1. 向 DSH 上游提交（草稿见下）；入口是 [deepseek-ai/deepseek-harness Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions) 或其 issue tracker。**尚未提交**。
2. 上游确认/发布修复版本后，pin 版本并按 [BUG-185](../_archive/bugs/BUG-185-new-session-inherits-case.md)
   的复现重跑 J12。
3. **包侧 mitigation 已落地**：[BUG-185](../_archive/bugs/BUG-185-new-session-inherits-case.md) / `case-view-transient` 让 Cases
   打开的 viewer 不再挂到 workspace session 列表；**2026-11-23** 又由
   [BUG-223](../_archive/bugs/BUG-223-stale-blank-viewer-reuse.md) / `retire-stale-viewers` 退役修复前
   遗留的 blank 成员。本 issue 保留为上游语义改进（复用应看 effective directory），不是
   当前 bug 的阻塞。
4. 采集 AC4：先单独修 `probes/e2e/journey.mjs` 的 New session 入口驱动（当前按钮是
   `aria-label="新建会话"` + 快捷键文本，点击后进入会话命令入口），再在干净的页面状态上
   重跑 J10+J12；采集后本卡才能按 `已结` 关闭并给出 AC4 坐标。

## 方案与取舍

| 方案 | 结论 | 理由 |
|---|---|---|
| **A. DSH 修 blank 复用**（推荐，用户已选） | 采纳 | 一个事实一个 owner；pack 不改 view 语义 |
| B. pack 打开 owner 会话/专用 view 会话 | 未采纳 | 改变只读 view 边界；公开 API 未必支持 |
| C. 接受现状，改 spec 预期 | 未采纳 | 与 J12/spec 的 no-case 期望冲突 |

## 验收标准

- AC1：同一 workspace 中 S1 打开 case-rich，S2 新建后 `/bizsim/projection?session=S2`
  返回 404 `no-run`，Cockpit 显示 no-case 空态。
- AC2：显式 `bind` 的 S1 仍返回自己的 run；`mode: view` 的只读会话仍可读案件。
- AC3：`state.session_id` 不被该修复改写；多 run workspace 的 no-run 仍 404。
- AC4：J12 的 `no-case state` 从 KNOWN 转 PASS（controlled observation）。

## 上游 issue 草稿

**Title:** Blank-session reuse should exclude sessions whose effective working directory
has moved

**Body:**

> A Session remains `sessionListMetadata.blank` until `turn/start`, so a Session whose
> working directory was changed by a host plugin (without a turn) is still considered a
> reusable blank. `summary.cwd` is the immutable `header.cwd`, so `createInWorkspace`
> (`ui-workspace/src/client/navigation.ts`) reuses it. In BizSim, a read-only view
> session is bound to a case this way; clicking New Session returns to the same session
> and the case, so the no-case state is unreachable.
>
> Proposal: exclude a blank Session from reuse when its effective working directory
> differs from `header.cwd`, or expose a supported "not reusable as a new Session"
> marker for host plugins. Keep `mode: view` readable and do not change `header.cwd`.
>
> Evidence: Session `session-9f376b85…` has `header.cwd = project`,
> `workingDirectory = project/runs/case-rich`, `blank = true`, and the case is owned by
> another Session. `POST /bizsim/session/enter` with `mode: view` only calls
> `workingDirectory.set`; no `turn/start` is appended.
