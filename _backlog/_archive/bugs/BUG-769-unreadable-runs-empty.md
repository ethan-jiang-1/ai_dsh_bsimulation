---
status: 已修
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-769-unreadable-runs-empty RED then GREEN (own case, own reverse patch)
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

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-771（research 批准权威）、BUG-766（列表几何）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.ts` :: `an unreadable runs directory renders a degraded row, not the empty state`
- 边界: 真正空 workspace 的空态、notRun 分组不变。

## 红绿证据

- 先红: `joinCases` 把它归成空 workspace，Cases 面渲染「还没有案件」；`pnpm backlog:prove-red BUG-769-unreadable-runs-empty` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/contracts/cockpit-cases-client.spec.ts :: an unreadable runs directory renders a degraded row, not the empty state`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-769-unreadable-runs-empty` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/client/contract/cases.ts a/packages/bizsim-pack/src/client/contract/cases.ts
index 1d238832..d247c865 100644
--- b/packages/bizsim-pack/src/client/contract/cases.ts
+++ a/packages/bizsim-pack/src/client/contract/cases.ts
@@ -60,9 +60,2 @@ export function joinCases(
     }
-    if (row.error) {
-      // A workspace whose run set could not be read is a degraded row, not an
-      // empty one: dropping it here rendered "no cases yet" and offered to start
-      // a new case in a directory that already holds some (BUG-769).
-      cases.push({ workspace: item, row: { path: itemPath, error: row.error } })
-      continue
-    }
     if (row.runs.length > 0) caseWorkspaces[itemPath] = true
```

## 修复关联

`packages/bizsim-pack/src/client/contract/cases.ts`、`packages/bizsim-pack/src/client/cases/cases.tsx`、`tests/contracts/cockpit-cases-client.spec.ts`。
