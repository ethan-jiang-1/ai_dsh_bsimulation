---
status: 已修
opened: 2026-11-13
severity: P1
fix: session-open-view
review: agent
reviewed: 2026-11-13
reviewer: agent:deepseek-v4.1-flash
review_note: Independent closeout review of the view-mode seam: the route accepts mode=view and sets the directory without changing the owner; the Cases open path sends view for a linked row and bind otherwise; the bind refusal stays 400. Targeted tests 64 pass; verify:fast 15 gates PASS; the only pre-archive full-suite failure is status-audit waiting for this archive, and the post-archive rerun is in the change record.
---

# BUG-039: Cases 打开已绑定案件会因 owner guard 失败

## 症状

Cases 列表的「打开」对一个已经记录 `state.session_id` 的案件会失败：

```text
run .../case-a is already linked to session-owner-0001; refusing to bind session-new
```

`openCase` 每次都新建 Lead session，然后 `POST /bizsim/session/enter` 把新
session 绑到该 run。D122 的 owner guard 正确地拒绝了这次重绑，于是「打开」这个
主操作对所有已绑定案件都不可用；修复前同一路径会静默把 owner 改成新 session
（即 `session-binding-ownership` 修掉的抢走路径），所以不能简单回退 guard。

## 根因

- [`openCase`](../../../packages/bizsim-pack/src/client/parts/52-surfaces-actions.js#L1)
  不区分 run 是否已有 owner，总是发 bind 请求；
- [`openSelected`](../../../packages/bizsim-pack/src/client/parts/51-surfaces-cases.js#L267)
  没把 `item.row.session === 'linked'` 传给 `openCase`；
- [`enterSession`](../../../packages/bizsim-pack/src/host/workspace.mjs#L114) 只有
  bind 语义，没有「只把 working directory 指到 run、不改 owner」的只读路径。

## 复现

1. `freshRun()`，`mutateState` 设 `session_id = session-owner-0001`；
2. 第二个 live session 调 `enterSession({ sessionId: 'session-second-0002',
   run })` → `{ error: /already linked/ }`，route 400（正确）；
3. 客户端对同一 run 调 `openCase` → 同样 400，Cases「打开」失败。

证据：`tests/lib/cockpit/cockpit.test.mjs :: session/enter answers a foreign owner
with 400 and binds nothing`；`tests/contracts/cockpit-client.test.mjs ::
opening an owned case asks the host for a view, not a rebind`（修复后）。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 未覆盖 `openCase` 对已绑定 `session === 'linked'` 案件必须发 `mode: 'view'` 而非 rebind 的契约。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: opening an owned case asks the host for a view, not a rebind

- `POST /bizsim/session/enter` 接受 `mode: view`：把 live session 的 working
  directory 指到 run，供 projection 读取；不改变 `state.session_id`，不调用
  `attachSession`；默认 `mode` 仍是 `bind`，仍然拒绝不同 owner。
- `openCase` 对 `row.session === 'linked'` 的案件发 `mode: view`；未绑定案件仍发
  `bind`（首个 session 正常绑定）。
- 测试：route view 200 + owner 不变；client 对 linked row 发 view、对 unlinked
  row 发 bind；bind 负例仍是 400；`pnpm test` / `verify:fast` 绿。
- 不改 D122 的 owner 语义，不新增 state 字段，不给 bind 加 force。

## 修复关联

- change: `session-open-view`（contract）：host route 的 view 模式 + client
  Cases 打开路径；与 D122 的 bind 拒绝共存。
- 来源：`session-binding-ownership` 的 closeout review；owner：`cockpit` bind
  route + Cases 打开路径。
