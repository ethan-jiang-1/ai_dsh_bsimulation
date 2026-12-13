---
status: 调查中
opened: 2026-12-14
severity: P1
fix: none
family: none
---

# BUG-769: A workspace whose runs directory is unreadable renders the 'no cases yet' empty state

## 症状

真实 payload `readCases(['…/ws-unreadable'])` 返回 `{path, isWorkspace:true, runs:[], error:'runs directory is unreadable'}`（其中有一个真实案件，`chmod 000 runs/`）。Cases 面渲染：

~~~text
案件 | 刷新 | 还没有商业推演案件 | 开始一个新推演：新会话 → 贴 BP | 开启第一次商业推演 | 高级：选择本地项目目录 …
~~~

与真正空的 workspace 逐字相同；没有降级提示，还提供「开启第一次商业推演」，诱导用户在新目录里再建一套案件。契约：`openspec/specs/cockpit/projection/spec.md`「One unreadable workspace in a cases batch」要求把它当作降级行；`tests/cli/cross-consumer-dirty-home.e2e.ts` 断言 payload 正确，但客户端丢掉了它。

## 根因

`packages/bizsim-pack/src/client/contract/cases.ts` 把 `{isWorkspace:true, runs:[], error}` 归类为空 workspace，不进入 `cases`/`notRun`；`packages/bizsim-pack/src/client/cases/cases.tsx` 的空态只看 `joined.cases.length === 0`，而 `hasAbnormalEmptyRow` 只在 `joined.notRun` 分支消费。边界：真正的空 workspace、无 workspace、以及正常案件列表不变。

## 复现

~~~sh
node runtime/explore/client-explorer/build-fixtures.ts
TMPDIR=$PWD/runtime/explore/client-explorer/tmp pnpm exec vitest run \
  --config runtime/explore/client-explorer/vitest.config.ts \
  runtime/explore/client-explorer/cases.spec.ts --reporter=verbose
# ### unreadable-runs rendered: … 还没有商业推演案件 …
# ### empty rendered:            … 还没有商业推演案件 …
~~~

## 本该红的检查

gate-space：Cases 面的「降级 workspace」分支；payload 测试覆盖了 `error`，渲染测试没有覆盖。

## 修复编组

- 编组: solo
- 不并组: BUG-770（intake 摘要，不同派生）

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.ts` :: `an unreadable runs directory renders a degraded row, not the empty state`
- 边界: 真正空 workspace 的空态、notRun 分组不变。

## 修复关联

`packages/bizsim-pack/src/client/contract/cases.ts`、`packages/bizsim-pack/src/client/cases/cases.tsx`、`tests/contracts/cockpit-cases-client.spec.ts`。
