---
status: 修就绪
opened: 2026-11-30
severity: P2
fix: unbound-projection-reads-empty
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

boundary：已绑定会话的投影必须原样返回（内容、字段、刷新事件都不变）；`no-run` 这个 code 仍需保留，
供旧客户端识别（`helpers.mjs` 的兜底不能删）；run-set-as-workspace 的拒绝路径不受影响；
Cockpit 在没有任何案子时仍要渲染空态而不是崩溃。

证伪：若同一个未绑定会话在服务端改成返回 200 空投影后，客户端仍每 2 秒触发一次 404 或仍记 warn，
则"路由把稳态当错误"这条机制不成立。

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

（待 `已落修` 时填：先红、后绿、变异 + 反向补丁。）

## 修复关联

（待 `已落修` 时填：fix change + 系统路径。）
