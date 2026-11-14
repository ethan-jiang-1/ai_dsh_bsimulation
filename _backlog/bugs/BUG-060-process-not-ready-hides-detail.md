---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-cockpit-client-state
---

# BUG-060: Process 在 not_ready 时丢弃已取到的 phase/gates

## 症状

Process 页先返回 `not_ready` box，即使它已经取到 `detail=process`：

```text
process calls: [ '/bizsim/projection?session=...', '...&detail=process' ]
visible process text: 过程case-a未就绪现在简报还没准备好FINAL
shows a phase id "intake": false
shows the check "check:intake": false
```

一个 fresh v9 run 在 brief 写出来前，Process 页看不到 phase rail/gates/checks。

## 根因

`packages/bizsim-pack/src/client/surfaces/process.mjs:44-47` 在判断
`p.readiness.state === 'not_ready'` 时直接返回 StateBox，早于 `detail`/phase 的
渲染；`useProcess` 仍无条件 fetch detail，造成网络和 UI 的不一致。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-process-not-ready.mjs
```

## 本该红的检查

Process 测试只覆盖 ready run 的 detail；没有“not_ready 但 process detail 可取”的
断言。cockpit spec:289/320 对 Process 没有 readiness 例外；not_ready 的特别要求
在 Brief（:226-228）。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` ::
  `a not-ready run still shows the fetched phase rail and checks`。
- Process 的 not_ready 分支不能 early-return；可以显示 readiness banner + phase
  rail/gates，或不要 fetch detail；两者必须一致。

## 修复关联

- 期望 `fix: direct`（Process 渲染分支）。
- oracle：`openspec/specs/cockpit/spec.md:289`/`:320`（Process 文档）、`:226-228`
  （not_ready 是 Brief 的规则）。
