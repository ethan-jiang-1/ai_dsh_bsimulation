---
status: 已修
opened: 2026-12-14
severity: P1
fix: scenario-oracle-freshness
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer1
review_note: backlog:prove-red BUG-767-snapshot-oracle-stale RED (the workspace comparison is byte-sensitive) then GREEN; pnpm test 303 files/2848 tests and pnpm verify 32 gates green; reviewer1 APPROVE
---

# BUG-767: pnpm test is red at HEAD: the lead-bsim-init oracle still carries the pre-change OPERATIONS.md

## 症状

在干净 HEAD（fbeed115，`git status` 为空）上运行完整 `pnpm test`：

~~~text
FAIL tests/evidence/snapshot-scenarios.e2e.ts > lead-bsim-init: replays keylessly and satisfies its manifest
FAIL tests/evidence/snapshot-scenarios.e2e.ts > the workspace comparison is byte-sensitive
  - runs/case-auth-test/reference/OPERATIONS.md differs:
    expected: "needs public research, draft `research/plan.json` …"
    harvested: "needs public research, prepare the plan file outside the case … bsim research plan <run> --file <file> …"
Test Files 1 failed | 302 passed (303)
Tests      2 failed | 2844 passed (2846)
~~~

`pnpm verify`（32 gates）与 `pnpm test:spec` 都是绿的，所以本地/CI 的必跑 lane 红在 e2e。

## 根因

`18d32a30` 改了 `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` 的 research 段落，却没有重新投影 `snapshots/session/lead-bsim-init/workspace.expected/…/reference/OPERATIONS.md`。场景以整棵树为 oracle（逐字节比较），所以 scaffold 的任一改动都必须同步重投影；当前没有 gate 在 scaffold 变化时强制重投影，`pnpm verify` 也不跑 e2e 场景。

## 复现

~~~sh
pnpm test
# 或
pnpm exec vitest run --config vitest.config.ts --project node tests/evidence/snapshot-scenarios.e2e.ts
# 2 failed
diff snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md \
     packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
# 只有 research 段落不同
~~~

## 本该红的检查

gate-space：scaffold 变化 → 提交的 scenario oracle 重投影之间没有红面；`pnpm verify` 的 surface 快照只覆盖 preset/skill 目录字节，不覆盖 e2e 场景世界。

## 修复编组

- 编组: solo
- 不并组: BUG-764（迁移 grammar，不同 owner）

## 修好判据

- 永久回归: `tests/evidence/snapshot-scenarios.e2e.ts` :: `the workspace comparison is byte-sensitive (negative control: one character in the expectation)`
  （`lead-bsim-init` 那条用例名由 `${scenario.name}: …` 生成、无法逐字匹配，故用同一契约的逐字用例：它在 `the control starts green` 处先断言 oracle 相等）
- 边界: 其他场景 oracle 不变；scaffold 的独立编辑仍允许。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/evidence/snapshot-scenarios.e2e.ts` -> `2 failed | 2 passed`，`lead-bsim-init: replays keylessly and satisfies its manifest`（及其 `the workspace comparison is byte-sensitive`）都红在 `the control starts green`，报出 `runs/case-auth-test/reference/OPERATIONS.md` 的 research 段落 diff；该红在 HEAD 上先于本次修复存在，不是为本修复新写
- 后绿: 同一命令 -> `4 passed`；`pnpm test:evidence` -> 7 files / 23 tests passed
- 变异: `pnpm backlog:prove-red BUG-767-snapshot-oracle-stale`（反向补丁见下：把 oracle 那一份退回过期段落）；另把 `tools/dev/pre-push.ts` 的 `SCAFFOLD_PATH` 分支 stash 掉后，`tests/checks/dev/pre-push.test.ts :: a scaffold template move replays the recorded-session oracles` 由 14 passed 变为 `1 failed`（`the scaffold lane must replay the oracles it just invalidated`），恢复后 14 passed

```diff
diff --git b/snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md a/snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md
index 90bdcb81..50d3c0a6 100644
--- b/snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md
+++ a/snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md
@@ -11,10 +11,9 @@ assumptions, branches, or backlog.
 
 - H0: fill `frame/GOAL.md`, write the exact question in `RUN.md`, record
   `frame_run confirm`; then advance to `framed`. If a decision-critical fact
-  needs public research, prepare the plan file outside the case and write it
-  with `bsim research plan <run> --file <file>` (at H0 or once `B-*` ids exist
-  in `basis`, before `basis_authorize`), then record `research approve` after
-  human approval. Do not fetch before approval.
+  needs public research, draft `research/plan.json` (at H0 or once `B-*` ids
+  exist in `basis`, before `basis_authorize`) and record `research approve`
+  after human approval. Do not fetch before approval.
 - Basis: record `basis_authorize approve --digest <bsim digest>`; then advance to
   `simulated`.
 - H1: record `review_route finalize|candidates|stop`; `stop` stays reviewed.
```

## 修复关联

`snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`（由 `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` 重投影）、`tools/dev/pre-push.ts`（`SCAFFOLD_PATH`/`PACK_SCAFFOLD_COMMANDS`）、`package.json`（`test:evidence`）、`tests/checks/dev/pre-push.test.ts`。永久回归仍是既有的 `tests/evidence/snapshot-scenarios.e2e.ts`，不是本次改动文件。
