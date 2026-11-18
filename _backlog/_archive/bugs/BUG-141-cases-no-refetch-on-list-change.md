---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:287448af-256b-4f00-9f79-ab33073ca2e3
review_note: backlog:prove-red BUG-141 RED then GREEN (not ok 1 - a workspace list update refetches the cases rows); independent review PASS WITH FINDINGS (shared cluster patches, a fake-React suite in .e2e) — both fixed: minimal per-card hunks and the Cases client tests in tests/contracts/cockpit-cases-client.spec.mjs; the deltas keep every existing scenario; verify:fast PASS
---

# BUG-141: the cases home does not refetch when the workspace list changes under the same paths

## 症状

`Cases` 已经拿到一行 `case-a`（phase `intake`）。workspace list 发出更新（同一
workspace path，run 的 phase 变成 `framed`），`useCases` 的订阅让组件重渲染，
但 `/bizsim/cases` **没有再次请求**；页面继续显示旧 phase/question。Cases 契约
要求 home 显示每个 run 的 phase 和 question
（`openspec/specs/cockpit/spec.md`，“The cockpit has a cases home”）。

## 根因

[store.mjs](../../packages/bizsim-pack/src/client/store.mjs) 的 `useCases` 订阅
`list.subscribe` 只 `setVersion(v+1)`；`version` 的值没有进入 fetch effect 的依赖，
effect 仍是 `[key, refresh]`，`key` 是 workspace **路径**的 join。路径不变
（phase/question 变、run 增删）时 effect 不重跑。owner：
`packages/bizsim-pack/src/client/store.mjs`。boundary：真正切换 workspace 时仍要
刷新；`refresh` 按钮仍有效；dedupe/50 路径上限不变。证伪：list 更新后
`/bizsim/cases` 再请求一次并显示新 phase，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-client-r39.mjs` 的
`cases-no-refetch-on-list-change`：初始 `caseCalls=1`；触发 list 订阅后再
`settle`，`caseCalls` 仍是 1，rows 仍是旧 phase。探针挂载真 `dsh-bizsim-cases`
tab。

## 本该红的检查

`cockpit-cases.e2e.mjs` 覆盖初始加载、坏 row、session link，但没有覆盖“同一
workspace 的 list 更新（phase/question）”后的 refetch；`Cases` 的 refresh 按钮是
手动的，不是契约的自动更新。

## 修复编组

- 编组: cluster
- 共同契约: a list or form keeps its last good face: a workspace-list revision refetches the cases rows, a failed refresh keeps the rows it already had, a failed save still hands the pending locale off, and a read a save superseded never overwrites it.
- 同组: BUG-145-cases-error-hides-last-rows, BUG-160-settings-locale-starved-by-failed-save, BUG-161-settings-read-after-save-stale
- 不并组: BUG-140/144/162/163 是 projection store 与 Decision view（已归档）；本组是 cases 列表与 settings 表单的刷新/提交顺序。

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `a workspace list update refetches the cases rows`
  同时保持初始加载、路径切换、50 路径上限、坏 row 降级、refresh 按钮。

## 红绿证据

- 先红: `node --test --test-name-pattern="a workspace list update refetches the cases rows" tests/contracts/cockpit-cases-client.spec.mjs` -> 同一 path 集合下的 list 更新只重渲染，不再请求 `/bizsim/cases`
- 后绿: 同一命令 -> pass；两个文件相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-141-cases-no-refetch-on-list-change`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index 2c20915..512c9c3 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -263,5 +263,5 @@ import { MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
           });
         return function () { alive = false; };
-      }, [key, refresh, version[0]]);
+      }, [key, refresh]);
       return { view: view, items: items, paths: paths, snapshot: snapshot };
     }
```

## 修复关联

fixed by `cockpit-cases-settings-freshness`；落地 `src/client/store.mjs` 的 `useCases`（effect 依赖加入 list revision），回归在 `tests/contracts/cockpit-cases-client.spec.mjs`。

本卡的补丁只包含 reintroduce 自己症状的最小 hunk（141: `useCases` 依赖；145: cases 错误分支；160: save 的 locale 调度；161: read 的 writeSeq 守卫）。
