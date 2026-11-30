---
status: 已修
opened: 2026-11-30
severity: P2
fix: unbound-projection-reads-empty
review: agent
reviewed: 2026-11-30
reviewer: subagent:d3395ae0-c9d1-4fbc-af43-1bb8fdbe1d55
review_note: backlog:prove-red: RED (not ok 1 - an unbound session reads a 200 empty projection and writes no warn) then GREEN (same case passes). APPROVE by subagent:d3395ae0; 5 nits reviewed as non-blocking, none required a change.
---

# BUG-329: an unbound session gets a 404 projection error every 2 seconds

## 症状

### 现场

2026-11-30 的这场评估（会话 `session-196d17c9-…`，workspace
`~/Documents/deepseek-harness/default-bsim-workspace`，此时还没有建案）：
右栏 Cockpit 每 2 秒拉一次投影，宿主每 2 秒回一个 404，并把每一次都写成 `warn`：

```text
runtime/harness-home/logs/bizsim-host.jsonl
{"ts":"…","level":"warn","name":"bizsim:cockpit","data":{"kind":"cockpit.error","method":"GET",
 "path":"/bizsim/projection","status":404,"code":"no-run","error":"no run bound to this session"}}
```

- 条数：**511 条** `"code":"no-run"`（同一文件里 `/bizsim/projection` 的 404 共 513 条）；
- 起止：`2026-11-28T14:03:51Z` → `2026-11-30T12:02:00Z`（两天，仍在继续）；
- 间隔即轮询周期：`packages/bizsim-pack/src/client/constants.mjs` 的 `POLL_MS = 2000`；
- 这是该日志里最大的单一噪声源（其余全部非投影错误合计约 10 条）。

用户看不到 404（客户端把它映射成"没有案子"），但**宿主日志被它淹没**——而这个日志正是
`probe:trajectory` 与事后取证用的那本账。

### 契约 vs 实际

`openspec/specs/cockpit/projection/spec.md`：

> The host SHALL serve one read-only projection route (`/bizsim/projection`) returning run state,
> readiness, brief, ask, and `FINAL` availability without mutating case files. **Unbound sessions
> SHALL read as empty (never an error and never projecting an unrelated single run).**

实际：未绑定的会话读到的是 `404 {"code":"no-run"}`，并逐次记 warn —— 既不是 empty，也明确是 error。
客户端只能自己兜底：`packages/bizsim-pack/src/client/helpers.mjs` 把 `no-run` 转成 `{ kind: 'no-case' }`，
`store.mjs` 再把 `current.data` 置空。也就是说，契约要求的"空投影"目前由客户端反向推导出来，
服务端从未按契约回答过。

## 根因

已定性（源码机制 + 真实入口双确认）。`packages/bizsim-pack/src/cockpit/routes.mjs` 的
`projectionRoute` 在解析不到绑定的 run 时（`if (!run)` 分支）直接
`send(res, 404, { error: 'no run bound to this session', code: 'no-run' })`，把"这个会话
还没有案子"的稳态当成资源不存在；而同文件 `observeRouteErrors` 对**每一个 ≥400** 的路由响应
都调用 `emitHostTrace(ctx, 'bizsim:cockpit', 'warn', …)`。客户端
`packages/bizsim-pack/src/client/constants.mjs` 的 `POLL_MS = 2000` 驱动右栏每 2 秒拉一次
投影，于是每个未建案的会话以每 2 秒一条 warn 的速度写宿主日志。契约
`openspec/specs/cockpit/projection/spec.md` 明文要求 "Unbound sessions SHALL read as empty
(never an error and never projecting an unrelated single run)"——服务端从未按契约回答过：
空态目前由客户端 `helpers.mjs` 把 404 `no-run` 反推成 `{kind:'no-case'}` 补出来的。

- **触发**：会话没有任何绑定 run（尚未建案），Cockpit 右栏挂载并按 2s 轮询 `/bizsim/projection`。
- **机制**：路由把稳态空读当 4xx + 日志观察层把一切 4xx 记 warn ⇒ 稳态噪声；两处都在 pack 侧。
- **boundary**：已绑定会话的投影字节/字段不变；`not-a-run`（run 参数存在但不是 run bundle）与
  `run-set-as-workspace` 拒绝路径仍是 4xx；`/bizsim/final` 的 no-run 是 on-demand、不在轮询路径上，保持不变；
  客户端对旧宿主 404 `no-run` 的兜底保留。
- **证伪**：把 `if (!run)` 改回 404（反向补丁），永久回归"an unbound session reads a 200 empty
  projection and writes no warn"必须红。

## 复现

1. `bash tools/dev/gui.sh --json`，开一个还没有 run 的会话（空 workspace，发一句话即可，不必建案）。
2. `tail -f runtime/harness-home/logs/bizsim-host.jsonl | grep no-run` —— 每 2 秒一条 `status: 404`。
3. 直接打路由：`curl -s "http://127.0.0.1:3132/bizsim/projection?token=…" -i` → `HTTP/1.1 404`
   + `{"error":"no run bound to this session","code":"no-run"}`。
4. 计数：`grep -c '"code":"no-run"' runtime/harness-home/logs/bizsim-host.jsonl`。
5. 复核（2026-11-30 20:39 Asia/Shanghai，宿主仍在运行）：无 query 直接打路由 →
   `HTTP/1.1 404` + `{"error":"no run bound to this session","code":"no-run"}`——
   稳态即错，与契约"read as empty"相悖。

## 本该红的检查

`tests/lib/cockpit/routes-adversarial.spec.mjs` 与 `tests/contracts/cockpit-client.spec.mjs`（投影只读、未绑定读空）没有把"未绑定必须是 200 空投影"
断言在**路由响应**上；host 侧的日志策略也没有"稳态不得 warn"的断言。这是**类型**缺口：
客户端测了兜底，没人测服务端的契约面。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-325 同为"未绑定/挂起"态的交互问题，但契约不同（一个是提问路由，一个是投影路由）。

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.mjs` :: an unbound session reads a 200 empty projection and writes no warn
- boundary: 已绑定会话的投影字节/字段不变；`not-a-run` 与 `run-set-as-workspace` 仍是 4xx；`/bizsim/final` 不变；客户端 `no-run` 兜底保留（`helpers.mjs`，供旧宿主）；200 空体经 `projectionState` 归为 `no-case`，Brief 空态照常渲染、auto-bind 对 200 空体同样生效。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern "an unbound session reads a 200 empty projection and writes no warn" tests/lib/cockpit/routes-adversarial.spec.mjs`（实现前）→ `not ok 1 - an unbound session reads a 200 empty projection and writes no warn`，证据 `expected: 200 / actual: 404`；同批实现前红的还有 `tests/contracts/cockpit-client.spec.mjs :: a 200 empty projection reads as no-case and the session stays a passive miss`、`tests/lib/cockpit/cockpit.e2e.mjs :: session-scoped projection reads an empty 200 no-run projection for an unbound session in a single-run workspace`、`tests/lib/cockpit/cockpit-cases.e2e.mjs :: a read route distinguishes no case from a path that is not a run`。
- 后绿: 实现后同 4 套件全绿；`pnpm test:spec`（101 files）与 `pnpm test:e2e`（56 files）全绿；`pnpm test` 222 files / 1977 cases，仅 `tests/checks/release/` 两条 release 镜像用例因 artifact 未重切红（`pnpm export-dist` 重切后绿）。
- 变异: `pnpm backlog:prove-red BUG-329-projection-unbound-session-404-poll`（反向补丁见下——重引入 404 后永久回归必须红）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 1e8edb1a..7cd046e4 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -76,10 +76,9 @@ function projectionRoute(req, res) {
   const run = runFrom(req);
   const detail = url.searchParams.get('detail');
   if (!run) {
-    // The session has no case yet. That is an empty read, not a failure: a
-    // steady state answers 200 empty (BUG-329) so the poll logs no warn.
-    // `no-run` stays the shared token; an old host still says it as a 404.
-    send(res, 200, { code: 'no-run', run: null });
+    // The session has no case yet. That is an empty state, not a failure, and the
+    // client can only tell the difference if the refusal says so.
+    send(res, 404, { error: 'no run bound to this session', code: 'no-run' });
     return;
   }
   if (!isRunDir(run)) {
```

## 修复关联

- fix: `unbound-projection-reads-empty`
- 系统路径: `packages/bizsim-pack/src/cockpit/routes.mjs`（`projectionRoute` 的 `!run` 分支回 200 空体）、`packages/bizsim-pack/src/client/helpers.mjs`（`projectionState` 在 ready 前识别空体）、`packages/bizsim-pack/src/client/store.mjs`（passive 会话缓存 miss）、`packages/bizsim-pack/src/client/surfaces/brief.mjs`（auto-bind 判据改 no-case 且保每轮重试）、`packages/bizsim-pack/client/client.js`（重建）
- 同类扫过: 全仓 `no-run` 引用面扫过——`/bizsim/final` 的 no-run 是 on-demand 读取、不在轮询噪声机制上（保持 404，boundary 已声明）；`session/enter` 与 `enterSession` 的 `no run bound` 是 POST/CLI 拒绝语义（错误路径，理应 4xx）；观察层 `observeRouteErrors` 不动——真错误（not-a-run、run-set、5xx）仍逐条记 warn，`tests/lib/host/host-trace-log.spec.mjs` 改用 not-a-run 触发继续钉住该面。
