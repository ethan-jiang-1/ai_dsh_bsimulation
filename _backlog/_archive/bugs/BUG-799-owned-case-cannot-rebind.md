---
status: 已修
opened: 2026-12-16
severity: P1
fix: session-case-binding-and-ownership
family: session-case-binding
review: agent
reviewed: 2026-12-16
reviewer: subagent:ff09b97c-13fa-4647-9e0b-a72afe93e922
review_note: backlog:prove-red RED -> GREEN (an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind)
---

# BUG-799: 案件被已结束/归档的 owner 会话永久占用：新会话 session/enter 被 400 拒绝，产品无接管路径

## 症状

案件 `state.json` 的 `session_id` 一旦写入，就**没有任何受支持的路径**把它转交给新会话：

```text
# case-c1-typed 的 owner 是 session-b5544932…（已结束）
$ POST /bizsim/session/enter {"sessionId":"session-d6761770…","run":"…/case-c1-typed","mode":"bind"}
{"error":"run …/case-c1-typed is already linked to session-b5544932-…; refusing to bind session-d6761770-…"}
status: 400
```

- `bsim session <run> --id <新会话>` 同样拒绝（先要求新会话有自己的 `workspace-root/change`，再叠加 owner 检查）；
- `bizsim_enter_case` 的工具侧同样按 `sessionOwnerOf(target) !== sessionId` 拒绝（「already bound to another session」）；
- CLI 没有 `--force`/`--rebind`/`--reset-owner`；`bsim accept-pack`、`bsim rerun`、`bsim advance` 都不动 `session_id`；
  唯一能清掉它的是 `bsim migrate-case` 到**另一个目录**（我实测迁移后 `session_id: null`），但那是换案件，不是接管。

后果是常见的用户序列直接变成死路：

1. 用户重开应用（会话都不在内存里）→ 打开一个有 pending 决策的案件 → 得到只读 reviewer 会话；
2. 点页面推荐的「在新建对话中继续回答」→ 新会话（**不绑定**，见 BUG-793）；
3. 即使绑定，也会被 owner 检查 400 拒绝（本卡）；
4. 若用户先「归档会话」了原 owner，案件就永久归属一个不再可用的会话。

页面对此没有任何提示：工作台只说「这个会话还没有打开案件」，不说明案件已被另一个（不可用）会话占用。

## 根因

owner 写入是单向的（`attachSession` 在会话证明 cwd 后写 `state.session_id`），而“谁能写案件”的判据一律是
`sessionOwnerOf(run) === sessionId`：

- `packages/bizsim-pack/src/host/workspace.ts` 的 `validateEnterTarget`/`enterSession`（400 的来源）；
- `packages/bizsim-pack/src/host/workspace.ts` 的 `resolveCaseEntryRun`（`bizsim_enter_case` 的拒绝）；
- `packages/bizsim-pack/src/lib/trace.ts` 的 `attachSession`（`bsim session` 的拒绝）。

这些检查本身是 R-019/R-020 的正确围栏（不能让第二个会话抢写）。缺的是**生命周期出口**：
owner 会话被归档/删除/永久不可用时，产品没有「显式接管」（带审计、需人类确认、只对已结束会话生效）的路径。
`retirePriorViewers` 会主动 `archiveSession` 掉空白 viewer，说明归档会话是产品鼓励的操作——
但它恰好会制造这种永久归属。

边界（必须不受影响）：两个**活跃**会话之间不得互相抢写；bind 仍然必须 fail-closed；
viewer（只读）路径与 owner 已结束的只读回放不得被破坏；`bsim migrate-case` 的清链语义不变。

## 复现

```sh
export DSH_HOME=$PWD/runtime/harness-home
RUN=$PWD/runtime/e2e/c1-ws/runs/case-c1-typed     # 任意 state.session_id 非空、且该会话已结束的案件
node -e 'console.log(require(process.argv[1]+"/state.json").session_id)' "$RUN"
# 起一个全新会话（RPC 或页面），然后：
curl -b <cookie> -X POST http://127.0.0.1:3132/bizsim/session/enter \
  -H 'content-type: application/json' \
  -d "{\"sessionId\":\"<new-session>\",\"run\":\"$RUN\",\"mode\":\"bind\"}"
# 现网：400 already linked to <owner>; refusing to bind
node packages/bizsim-pack/scripts/bsim/cli.mjs session "$RUN" --id <new-session>
# 现网：拒绝（no workspace-root/change，随后还有 owner 检查）
node packages/bizsim-pack/scripts/bsim/cli.mjs --help | grep -i "rebind\|force\|owner"   # 无
```

要证明“无法接管”，只需确认：`enterSession`、`resolveCaseEntryRun`、`attachSession` 三处都用严格相等比较
owner，而 CLI/客户端没有任何命令会清空 `state.session_id`（`migrate-case` 除外，它换目录）。

## 本该红的检查

- `tests/lib/host/host-workspace.spec.ts` 覆盖了「第二个会话 bind 被拒」，没有覆盖
  「owner 会话已结束/已归档时，产品是否有受支持的接管路径」；
- 升级验收走的是单会话 happy path，没有走“归档原会话 → 重新打开 → 继续”的用户序列；
- `tests/cli/` 的会话命令矩阵不含 owner 转移场景。

## 修复编组

- 编组: cluster (`session-case-binding-and-ownership`)
- 共同契约: 案件 owner 生命周期必须有出口：当记录的 owner 会话已结束/归档/不可解析时，支持显式 `takeover` 接管并留审计日志；活跃 running owner 仍严格拒绝二绑。
- 同组: BUG-793、BUG-794、BUG-802、BUG-803、BUG-804
- 不并组: BUG-795/798（pack 版本漂移与旧 shim 恢复）

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.ts` :: an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind
- 必须保持绿色：活跃 owner 的 400 fail-closed、viewer 只读、`bsim session` 的 cwd 证明、`migrate-case` 的清链语义。

## 红绿证据

### 问题定位

- 根因：`validateEnterTarget` 与 `attachSession` 只要看到非空外人 `session_id` 就无条件拒绝，已结束或已归档的 owner 会话无法在宿主 `/bizsim/session/enter` 或 CLI `bsim session` 上被显式接管，也不留接管审计记录。
- 修复：`packages/bizsim-pack/src/host/workspace.ts`、`packages/bizsim-pack/src/cockpit/routes.ts`、`packages/bizsim-pack/src/lib/trace.ts` 与 `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` 增加 `takeover` / `--takeover`：当目标 run 原 owner 已非活跃运行态（非 live / 已归档）时允许显式接管并写入 `journal.md` 审计；若原 owner 仍在运行则继续拒绝。

### 验证

````sh
npx vitest run tests/lib/host/host-workspace.spec.ts -t "an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind"
````

- 先红: `npx vitest run tests/lib/host/host-workspace.spec.ts -t "an archived owner session can be superseded by an explicit takeover while a live owner still refuses a second bind"`（未支持 `takeover` 时返回 `already linked`，FAIL）
- 后绿: 恢复修复后同命令 PASS（`host-workspace.spec.ts` 28/28 全绿）
- 变异: `pnpm backlog:prove-red BUG-799-owned-case-cannot-rebind`（禁用 `validateEnterTarget` 中的 `allowedTakeover`，确认 RED → GREEN）

### 最小逆向补丁

````diff
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -656,7 +656,7 @@ function validateEnterTarget(
     const lookup = describeSessionLookup(owner)
     const requested = describeSessionLookup(sessionId)
     const stale = lookup.home !== null && lookup.log === null && requested.log !== null
-    const allowedTakeover = takeover && !isLiveOwnerAgent(ctx, owner)
+    const allowedTakeover = false
     if (!stale && !allowedTakeover) {
       const why = takeover && isLiveOwnerAgent(ctx, owner)
         ? `run ${run} is owned by live session ${owner}; refusing takeover by ${sessionId}`
````

## 修复关联

`packages/bizsim-pack/src/host/workspace.ts`（`validateEnterTarget`/`enterSession`/`resolveCaseEntryRun`/`sessionOwnerOf`）·
`packages/bizsim-pack/src/lib/trace.ts`（`attachSession`）·
`packages/bizsim-pack/src/host/session-link.ts`（owner 写入与 `session.link.refused`）·
`packages/bizsim-pack/src/cockpit/routes.ts`（`/bizsim/session/enter` 的 400 呈现）·
`packages/bizsim-pack/scripts/bsim/commands/`（会话命令）·
`tests/lib/host/host-workspace.spec.ts`。
