---
status: 修就绪
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-359: a writer or a second archive that loses the bundle to an archive gets a raw ENOENT, not a readable refusal

## 症状

<!-- 观察到的输出 vs 契约要求的输出；引用被违反的 spec/CHARTER/test 行。不在此处诊断。 -->

## 根因

**触发**：writer 或第二个 `bsim archive` 在目标 bundle 已被搬走后继续写入。

**机制**：`state.mjs::withLock` 在 `fs.writeFileSync(lock, token, { wx })` 失败时依赖 `readLockToken(lock)` 判断锁主；bundle 已被 rename 走时 `<run>/.bsim.lock` 的父目录不存在，`open` 抛裸 `ENOENT … open '<run>/.bsim.lock'`。`readState` 同样抛 `state.json missing in <run>`。两者都不说"案例已被归档"，也不指向 `<runs>/.archive`。

**症状**：并发失败方看到 `ENOENT` 而不是"这个 case 已被归档，去 `.archive` 找"。

**边界**：真正的缺文件错误（从未存在过的 run）必须保持现状；只有"路径在操作中途消失"这一格需要可读化。

**证伪**：反向补丁把错误映射撤掉，回归必须红。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

**并发入口**：`tests/cli/concurrency.e2e.mjs` 的 archive × writer 用例只断言归档成功，没有断言失败方的文案。
- **可读性**：`state.mjs::readState` / `withLock` 的错误没有分类，`ENOENT` 与"案例已归档"无法区分。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: a writer whose bundle was archived gets a readable refusal, not ENOENT
- 边界: 从未存在过的 run 仍报 `not found`；正常写入路径不受影响。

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
