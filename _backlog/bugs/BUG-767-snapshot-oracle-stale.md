---
status: 调查中
opened: 2026-12-14
severity: P1
fix: none
family: none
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

- 永久回归: `tests/evidence/snapshot-scenarios.e2e.ts` :: `lead-bsim-init: replays keylessly and satisfies its manifest`
- 边界: 其他场景 oracle 不变；scaffold 的独立编辑仍允许。

## 修复关联

`snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`、`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`、`tools/evidence/project-session.ts`、`tests/evidence/snapshot-scenarios.e2e.ts`。
