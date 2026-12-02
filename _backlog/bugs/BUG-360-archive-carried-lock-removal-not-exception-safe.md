---
status: 修就绪
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-360: a throw between the archive rename and the carried-lock removal leaves a locked archive

## 症状

<!-- 观察到的输出 vs 契约要求的输出；引用被违反的 spec/CHARTER/test 行。不在此处诊断。 -->

## 根因

**触发**：archive rename 成功之后、删除 `target/.bsim.lock` 之前抛错（rollback 失败的 rethrow，或 `removePathForce` 自身抛错）。

**机制**：`case-archive.mjs::archiveCase` 在 rename 之后用 `pathExists` + `removePathForce` 删随包搬走的锁，但没有放在 `finally` 里；这条路径抛错时命令失败而锁留在归档副本里。`withLock` 的 finally 只看 `<source>/.bsim.lock`（已不存在），不会兜底。

**症状**：归档已完成但副本带锁，`restore`/`purge` 看到"带锁的归档"；只能靠 stale 回收自愈。

**边界**：正常路径不得多删；删除必须仍只作用于本次搬走的那把锁。

**证伪**：反向补丁把删除移出 finally，故障注入用例必须红。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

**故障注入**：archive 的删除步骤没有可注入的 seam，测试只能靠真实抛错；没有 `deps` 参数可用。
- **清理位置**：删除没有放进 `finally`，也没有断言"归档副本无锁"在所有退出路径成立。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-358-restore-purge-bypass-writer-lock（同一把锁的生命周期：谁移动、谁持有、谁清理）
- 同组: BUG-358-restore-purge-bypass-writer-lock（primary）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/case/case-archive.spec.mjs :: a throwing carried-lock removal still leaves no lock in the archive
- 边界: 正常归档路径单测必须保持绿；`--to` 与符号链接源不受影响。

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
