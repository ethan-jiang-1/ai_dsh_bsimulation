---
status: 已修
opened: 2026-12-16
severity: P1
fix: session-case-binding-and-ownership
family: session-case-binding
review: agent
reviewed: 2026-12-16
reviewer: subagent:ff09b97c-13fa-4647-9e0b-a72afe93e922
review_note: backlog:prove-red RED -> GREEN (bsim session refuses a session marked as a read-only view)
---

# BUG-802: bsim session 可以把 host 标记的只读 view 会话写成案件 owner：破坏“只读会话不拥有案件”的不变量并永久锁住案件

## 症状

`mode:"view"` 的会话会被 host 打上只读标记（`logs/view-sessions/<id>.json`，内容 `{"schema":1,"mode":"view"}`）。
host 自己的 `installSessionLink` 明确跳过 view 会话（不认领 owner），但 **CLI 的 `bsim session` 不跳过**：

```text
$ cat runtime/harness-home/logs/view-sessions/session-07bbed0a-….json
{"schema":1,"mode":"view","session_id":"session-07bbed0a-…","marked_at":"2026-12-16T04:25:28.645Z"}

# 该会话是 POST /bizsim/session/enter {mode:"view"} 建的只读复盘会话；案件此前 owner=null
$ node packages/bizsim-pack/scripts/bsim/cli.mjs session <run> --id session-07bbed0a-…
$ node -e 'console.log(require("<run>/state.json").session_id)'
session-07bbed0a-…            # ← 只读 view 会话成了案件 owner
```

后果：

- 案件被一个**永远不会写 state** 的只读会话占用；新的活会话再 bind 会被 400 拒绝（见 BUG-799），
  案件在会话层面被永久锁住；
- `isHostViewSession` 的三处消费者（typed tools / enter / session-link）与 owner 写入者（`attachSession`）
  对同一会话给出相反语义：前者说“只读、不认领”，后者照样写 owner；
- `retirePriorViewers` 只回收“非 owner 的空白 viewer”，owner==viewer 时不再回收，锁是持久的。

## 根因

`state.session_id` 的唯一写入点是 `packages/bizsim-pack/src/lib/trace.ts` 的 `attachSession`：
它只验证会话日志的 `workingDirectory == run`，**不读 view 标记**。
而 view 标记的判定（`isHostViewSession`）住在 host 半（`src/host/workspace.ts`，依赖 `hostStateDirOf`），
CLI 路径没有把它接进来；`installSessionLink` 的跳过逻辑只在 host 事件路径上生效。

边界（必须不受影响）：正常 Lead 会话的 `bsim session` 认领不变；view 会话的 typed tools/enter/owner
不变量保持；`bsim trace` 仍能读 view 会话日志做只读回放；任何 `mode:"view"` 的既有案件不被静默改 owner。

## 复现

```sh
export DSH_HOME=$PWD/runtime/harness-home
pnpm -s exec tsx runtime/e2e/probes/campaign-view-write.ts   # 建 view-ws 案件 + mode:view 会话，并打印 SID
# 或手工：
#   1) bsim init --workspace <ws> ...
#   2) RPC session/create + POST /bizsim/session/enter {mode:"view"}
#   3) 确认 logs/view-sessions/<sid>.json 存在且 mode=view
node packages/bizsim-pack/scripts/bsim/cli.mjs session <run> --id <sid>
node -e 'console.log(require(process.argv[1]+"/state.json").session_id)' <run>   # 输出 <sid>（不应发生）
```

最小判定：同一 sid 的 view 标记文件存在，且 `state.session_id` 被写成该 sid。

## 本该红的检查

- `tests/lib/host/host-session-link.spec.ts` 覆盖了“host 自动链接跳过 view 会话”，
  但 `tests/lib/evidence/*` / `tests/cli/*` 里 `bsim session` 的用例都不含 view 标记；
- “owner 写入者必须与 view 判定一致”没有跨层断言（host 半与 lib/CLI 半各测各的）；
- 升级把 view 会话做成 Cases 主路径，但验收只覆盖了 host 自动链接这一条。

## 修复编组

- 编组: cluster (`session-case-binding-and-ownership`)
- 共同契约: 会话 owner 写入必须与 host `view-sessions` 标记一致：只读 view 会话永远不能成为案件 owner（无论是 host 自动链接、`session/enter` 还是 CLI `bsim session`）。
- 同组: BUG-793、BUG-794、BUG-799、BUG-803、BUG-804
- 不并组: BUG-801（view 会话的写入围栏，已在 `host-write-fence-completeness` 解决）

## 修好判据

- 永久回归: `tests/cli/surface.e2e.ts` :: bsim session refuses a session marked as a read-only view
- 必须保持绿色：正常会话认领、`bsim trace` 对 view 日志的只读回放、host 自动链接的跳过、`enter` 的 view 语义。

## 红绿证据

### 问题定位

- 根因：`attachSession`（`bsim session` 唯一 owner 写入入口）从未检查宿主持久化的只读 viewer 标记文件 `$DSH_HOME/logs/view-sessions/<sessionId>.json`，导致只读 view 会话可通过 CLI 被写入 `state.session_id`。
- 修复：`packages/bizsim-pack/src/lib/trace.ts` 的 `attachSession` 通过 `assertNotHostViewSession(lookup.home, sessionId)` 检查只读 view 标记文件，若存在或不可读则拒绝写入 owner。

### 验证

````sh
npx vitest run tests/cli/surface.e2e.ts -t "bsim session refuses a session marked as a read-only view"
````

- 先红: `npx vitest run tests/cli/surface.e2e.ts -t "bsim session refuses a session marked as a read-only view"`（未校验 `view-sessions` 时退出 0 且写入 `session_id`，FAIL）
- 后绿: 恢复修复后同命令 PASS（`surface.e2e.ts` 30/30 全绿）
- 变异: `pnpm backlog:prove-red BUG-802-view-session-can-own-case`（移除 `attachSession` 中 `assertNotHostViewSession` 调用，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -158,7 +158,6 @@ export function attachSession(runDir: string, sessionId: string, options: Attach
   // (session-link.ts), which linked pack-mismatched cases automatically (BUG-773).
   assertAgentPack(runDir)
   const lookup = describeSessionLookup(sessionId)
-  assertNotHostViewSession(lookup.home, sessionId)
   if (lookup.home && !lookup.log) {
     throw new Error(
       `session log not found under ${lookup.sessions} for ${sessionId}; refusing to link an unverified session`,
````

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts`（`attachSession`，owner 唯一写入点）·
`packages/bizsim-pack/src/host/workspace.ts`（`markHostViewSession`/`isHostViewSession`）·
`packages/bizsim-pack/src/host/session-link.ts`（host 路径的跳过逻辑）·
`packages/bizsim-pack/scripts/bsim/commands/`（`bsim session`）·
`tests/lib/host/host-session-link.spec.ts` · `tests/cli/surface.e2e.ts`。
