---
status: 已修
opened: 2026-12-16
severity: P1
fix: session-case-binding-and-ownership
family: session-case-binding
review: agent
reviewed: 2026-12-16
reviewer: subagent:ff09b97c-13fa-4647-9e0b-a72afe93e922
review_note: backlog:prove-red RED -> GREEN (continue-pending-case calls session/enter with the case run before the first turn; reviewer subagent:ff09b97c-13fa-4647-9e0b-a72afe93e922 APPROVED)
---

# BUG-793: 继续待决案件的新会话不绑定案件：0.3.0 移除模型侧 cd 后无法自愈

## 症状

在案件页点「在新建对话中继续回答」后，新会话**没有进入案件目录**，右侧工作台显示
「这个会话还没有打开案件」，模型也拿不到案件工具。用户以为在继续，实际在一个未绑定任何案件的
工作区会话里。

三步可判定（实测 2026-12-16，dev home，`session-66ecd680-2872-4c2a-a912-b5cd61ce1f35`）：

| 观察点 | 期望 | 实测 |
|---|---|---|
| 会话日志 `workspace-root/change` | 指向 `<workspace>/runs/case-*` | **0 条**（直到人工 bind 才出现，seq 262） |
| 首个模型请求的 `bizsim_*` 工具 | `bizsim_calc/state/check` | **只有 `bizsim_enter_case`** |
| 工作台 | 该案件的简报 | 「这个会话还没有打开案件」 |

同一会话人工绑定后立刻恢复：

```text
POST /bizsim/session/enter {"sessionId":"session-66ecd680-…","run":"…/runs/case-e2e-fresh","mode":"bind"}
→ 200 {"run":"…/runs/case-e2e-fresh","retired":[]}
下一请求 request/header.tools（bizsim_*）→ ["bizsim_calc","bizsim_check","bizsim_state"]
下一请求 user-context → "[BizSim Case Anchor] run=case-e2e-fresh | phase=intake | status=draft_by_agent | iter=0 | read CURRENT.md"
```

为什么这是升级引入的：0.2.2 的会话工具表里有 `working_directory`（本机旧日志 `tool/call` 可见），
模型可以自己 `cd` 进案件；0.3.0 删除了该工具（本地 session-66ecd 的请求里没有），
所以「未绑定」不再能自愈，而恰好这条入口从来不绑定。

## 根因

`packages/bizsim-pack/src/client/contract/viewer-lock.ts` 的 `resumePendingCaseInChat` 只调用
`uiWorkspace.startSession(wsId, { agentPreset:'lead', prompt:draft })`，把案件路径写进提示词，
**从不调用 `postSessionEnter`**。同一文件里 `postSessionEnter` 就在上方 20 行处，
`actions.ts` 的新建案件路径也确实调用了它（`sessions.create` 之后 `postSessionEnter({sessionId, run})`）——
说明这是该入口漏调，不是设计上的「不绑定」。

补偿路径也是空的：

- `presets/lead/preset.patch.yml` 的 persona「内环工具」只点名 `bizsim_state/calc/check`，
  没有 `bizsim_enter_case`；
- 全仓只有 `presets/lead/skills/start/SKILL.md` 提到 `bizsim_enter_case`；
- 「继续待决案件」走的是案件 `CURRENT.md` 的 entry skill（`simulate`/`deliver`/`synthesize` 等），这些都不提。
- draft 文案（`viewer.resumePendingDraft`）只说「继续处理案件 X（路径）」，不要求先进入。

## 复现

```sh
bash tools/dev/gui.sh --json   # 记下 url/port
# 页面上：案件 → 任一带 owner 会话的案件 → 打开 → 「在新建对话中继续回答」→ 发送预填消息
D=$(ls -dt runtime/harness-home/sessions/*/session-* | head -1)
node -e 'const fs=require("fs"),z=require("zlib");const t=z.zstdDecompressSync(fs.readFileSync(process.argv[1]+"/session.v4.jsonl.zstd")).toString();
let w=0;for(const l of t.split("\n")){if(!l)continue;const e=JSON.parse(l);
 if(e.type==="workspace-root/change"){w++;console.log("WDC",e.data.cwd)}
 if(e.type==="request/header")console.log("BIZSIM",(e.data.header.tools||[]).map(x=>x.name).filter(n=>n.startsWith("bizsim_")));}
console.log("wdc count",w);' "$D"
```

现网输出：`wdc count 0`，`BIZSIM [ 'bizsim_enter_case' ]`。人工 `POST /bizsim/session/enter` 后再发一轮，
`WDC` 与三个工具同时出现。这就是最小对照。

## 本该红的检查

- `tests/contracts/cockpit-client-interactions.spec.ts` 覆盖了 Cases 打开与新建案件，未覆盖 continue 入口；
- 升级验收（`pnpm verify` / `pnpm test` / journey 19 条）都不断言「客户端 action 是否触发绑定」；
- 0.3.0 删工具这条宿主变化没有对应的产品级回归（没有任何用例在「模型无法 cd」的前提下跑继续流程）。

## 修复编组

- 编组: cluster (`session-case-binding-and-ownership`)
- 共同契约: 任何以「继续某案件」或会话重入为意图的 Lead 会话绑定、owner 资格与接管生命周期均受同一契约族约束；继续待决案件新建会话时在首轮前调用 `session/enter`（带 explicit takeover）绑定，并在 `start` 引导下兜底 `bizsim_enter_case`。
- 同组: BUG-794、BUG-799、BUG-802、BUG-803、BUG-804
- 不并组: BUG-795/798（pack 版本漂移与旧 shim 恢复）、BUG-806（goal direct-human 权限对齐）

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-interactions.spec.ts` :: continue-pending-case calls session/enter with the case run before the first turn
- 必须保持绿色：新建案件路径的 `sessions.create + enter`、Cases 打开（live reuse / view）、R-014 guard、`bizsim_enter_case` 的 view-session 拒绝。

## 红绿证据

### 问题定位

- 根因：`resumePendingCaseInChat` 直接优先调用 `uiWorkspace.startSession`，既拿不到新建 `sessionId`，也未在首轮前调用 `POST /bizsim/session/enter`。
- 修复：`packages/bizsim-pack/src/client/contract/viewer-lock.ts` 在 `sessions.create` 与 `uiWorkspace.openSession` 可用时，先创建 Lead 会话，再调用 `postSessionEnter({ sessionId, run: runPath, mode: 'bind', takeover: true })` 绑定并验 `.ok`，随后打开会话并写入草稿（同时保留旧 host 的 `startSession`/`openWorkspace` 兼容分支）。

### 验证

````sh
npx vitest run tests/contracts/cockpit-client-interactions.spec.ts -t "continue-pending-case calls session/enter with the case run before the first turn"
````

- 先红: `npx vitest run tests/contracts/cockpit-client-interactions.spec.ts -t "continue-pending-case calls session/enter with the case run before the first turn"`（回退后 `enterBody === null` 且走 `startSession`，断言 FAIL）
- 后绿: 恢复修复后同命令 PASS（`tests/contracts/cockpit-client-interactions.spec.ts` 全套 12/12 + `cockpit-cases-client.spec.ts` + `cockpit-client-surfaces.spec.ts` + `test:client:whole` 全绿）
- 变异: `pnpm backlog:prove-red BUG-793-continue-case-does-not-bind`（撤销 `viewer-lock.ts` 中 `sessions.create + postSessionEnter` 路径，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/client/contract/viewer-lock.ts
+++ a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
@@ -340,45 +340,4 @@ export function resumePendingCaseInChat(
   if (!question) draft = draft.replace(/[:\uFF1A]\s*$/, '')
   const uiWorkspace = ctx && (typeof ctx.get === 'function' ? (ctx.get('uiWorkspace') as ClientPluginContext['uiWorkspace']) : ctx.uiWorkspace)
-  const sessions = ctx && (ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined))
-  const inputActions = ctx && (typeof ctx.get === 'function' ? ctx.get('inputActions') : undefined) as {
-    insertText?: ((sid: string, text: string) => void) | undefined
-  } | undefined
-  if (sessions && typeof sessions.create === 'function' && uiWorkspace && typeof uiWorkspace.openSession === 'function') {
-    const createSession = sessions.create.bind(sessions)
-    const openSession = uiWorkspace.openSession.bind(uiWorkspace)
-    return Promise.resolve()
-      .then(() => createSession({ workspaceId: wsId, agentPreset: 'lead' }))
-      .then((sessionId) => {
-        if (typeof sessionId !== 'string' || !sessionId) {
-          throw new Error(tr(translate, 'cases.noService'))
-        }
-        return (runPath
-          ? postSessionEnter({ sessionId, run: runPath, mode: 'bind', takeover: true })
-            .then((res) => {
-              if (!res.ok) {
-                return res.json()
-                  .catch(() => null)
-                  .then((errBody) => {
-                    const msg = errBody && typeof (errBody as { error?: unknown }).error === 'string'
-                      ? (errBody as { error: string }).error
-                      : `HTTP ${res.status}`
-                    throw new Error(msg)
-                  })
-              }
-              return sessionId
-            })
-            .catch((error: unknown) => (
-              syncRetiredSessions(workspaces, [sessionId]).then(() => { throw error })
-            ))
-          : Promise.resolve(sessionId))
-          .then((sid) => {
-            openSession(sid)
-            if (inputActions && typeof inputActions.insertText === 'function') {
-              inputActions.insertText(sid, draft)
-            }
-            return sid
-          })
-      })
-  }
   if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
     return Promise.resolve(uiWorkspace.startSession(wsId, {
@@ -389,4 +348,7 @@ export function resumePendingCaseInChat(
   }
   if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
+    const inputActions = (typeof ctx.get === 'function' ? ctx.get('inputActions') : undefined) as {
+      insertText?: ((sid: string, text: string) => void) | undefined
+    } | undefined
     return Promise.resolve(uiWorkspace.openWorkspace(wsId, (sid) => {
       if (inputActions && typeof inputActions.insertText === 'function') {
````

## 修复关联

`packages/bizsim-pack/src/client/contract/viewer-lock.ts`（`resumePendingCaseInChat`、`postSessionEnter`）·
`packages/bizsim-pack/src/client/contract/actions.ts`（新建案件的可参照实现）·
`packages/bizsim-pack/presets/lead/preset.patch.yml` ·
`packages/bizsim-pack/presets/lead/skills/start/SKILL.md` ·
`packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`（`viewer.resumePendingDraft`）·
`tests/contracts/cockpit-client-interactions.spec.ts`。
