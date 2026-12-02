---
status: 修就绪
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-358: bsim restore and purge move or delete a bundle without taking the writer lock

## 症状

<!-- 观察到的输出 vs 契约要求的输出；引用被违反的 spec/CHARTER/test 行。不在此处诊断。 -->

## 根因

**触发**：`bsim restore` 或 `bsim purge` 与一个持锁 writer 并发。

**机制**：`case-archive.mjs::restoreCase` 与 `purgeCase` 走同一个 `withCaseMove`，但既不像 writer 那样调 `state.mjs::withLock`，也不像 BUG-344 修好后的 `archiveCase` 那样把 rename/删除放进锁里。`purgeCase` 直接 `removePathForce(source, { recursive: true })`：一个正在提交的 writer 会在删除中途失去它的 `state.json`/`DECISIONS.md`，而 `purge` 不需要任何锁证据。

**症状**：restore 把 bundle 搬走后 writer 落到幽灵目录；purge 在提交窗口里删掉一半权威状态。

**边界**：`--to` 改名、sidecar 校验、目标非空拒绝必须保持；未持锁时的顺序操作不受影响。

**证伪**：反向补丁把 `withLock` 撤掉，持锁期间 restore/purge 必须重新变成即时成功。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **并发入口**：`tests/cli/concurrency.e2e.mjs` 只覆盖 writer × writer 与 writer × archive，没有 writer × restore/purge 的交错。
- **粒度一致**：`withCaseMove` 是三个命令共用的移动骨架，但锁只加在 `archiveCase` 的调用点上；骨架本身没有"移动必须持锁"的断言。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract（与 BUG-344 同一把锁、同一契约家族，但 BUG-344 的 change 只覆盖 archive；本卡独立落地，落地后把 `run/protocol` 的 "A case move joins the writer lock" 从 archive 收窄的措辞扩到 restore/purge）
- 同组: none
- 不并组: BUG-344-archive-moves-bundle-without-holding-lock: 已归档，本卡是它的同族另一半，不能改已归档的 change
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: restore and purge wait for a live writer lock
- 边界: `tests/lib/case/case-archive.spec.mjs` 的 restore/purge 既有用例必须保持绿。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
