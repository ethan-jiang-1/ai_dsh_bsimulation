---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-061: publish 的 receipt seq 可以对应另一个文件的 presented 事件

## 症状

publish 的 receipt 只要 `seq` 对上一个 `deliverables/presented` 事件，就能通过，
即使该事件呈现的是**另一个文件**：

```text
accept-pack 0
published accepted_working_view
```

测试里 session log 的 `seq:7` 事件是 `deliverables/DRAFT.md`，`logs/present.jsonl`
的 receipt 写 `path: deliverables/FINAL.md` + `seq:7`；publish 仍接受。

## 根因

`packages/bizsim-pack/src/lib/publish.mjs` 的 `reconciles`：

```js
if (!Number.isInteger(receipt?.seq) || !event) return false;
if (String(event?.type) !== 'deliverables/presented') return false;
const callId = ...;
return !(receipt.call_id && callId && receipt.call_id !== callId);
```

只校验 type/seq/call_id，没有校验 `event.data.files` 是否包含 receipt 的
`deliverables/FINAL.md`。`findPresentReceipt` 只校验 receipt 自己的 path，不校验
log 事件的文件。

## 复现

```sh
# 从 closed_unpublished run 副本开始；accept-pack 当前 pack
# session log: seq 7 = deliverables/presented files:[deliverables/DRAFT.md]
# logs/present.jsonl: seq 7, path deliverables/FINAL.md
node -e "import('./packages/bizsim-pack/src/lib/publish.mjs').then(m=>m.publishRun(run))"
# => published accepted_working_view
```

## 本该红的检查

publish 测试覆盖 receipt seq/call_id 不匹配、无 receipt、log 不可读；没有
“receipt path FINAL + log 事件另一个文件”的负例。

## 修好判据

- 永久回归: `tests/lib/gates/publish.spec.mjs` ::
  `a receipt must reconcile with a presented FINAL, not any presented file`。
- `reconciles` 还要解析 `event.data.files`，至少一个路径的 realpath 等于
  `runDir/deliverables/FINAL.md`；否则 fail，不写状态。
- 保留 seq/call_id 兼容与 receipt-only 的既有设计。

## 修复关联

- 期望 `fix: direct`（publish receipt reconciliation）。
- oracle：`openspec/specs/run-protocol/spec.md` 的 publish/present 要求；
  `deliverables/presented` 的 FINAL 语义。
- 证据（2026-11-14，direct）: `tests/lib/gates/publish.spec.mjs` :: a receipt must reconcile with a presented FINAL, not any presented file 先红后绿；`pnpm test` 全lane通过。
