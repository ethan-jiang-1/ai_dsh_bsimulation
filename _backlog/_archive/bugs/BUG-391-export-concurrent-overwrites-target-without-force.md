---
status: 已修
opened: 2026-12-03
severity: P2
fix: case-copy-lock-filter-and-export-excl
review: agent
reviewed: 2026-12-02
reviewer: subagent:ffe3b405-d618-459d-b526-7323196f27a1
review_note: independent review PASS; backlog:prove-red BUG-391-export-concurrent-overwrites-target-without-force RED then GREEN
---

# BUG-391: Concurrent bsim export --out <same> without --force all exit 0 and silently overwrite each other via lstat+renameSync race

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。

## 症状

并发运行 4 个**不带 `--force`** 的 `bsim export <case> --out <same-tar>` 进程，**4/4 进程全部 `exit 0`**，后完成者通过 POSIX `renameSync` 静默覆盖先完成者的导出包，未返回拒绝错误（`export target exists: <target>; pass --force to replace it`）。

预期行为出处：`packages/bizsim-pack/src/lib/case-ops.mjs`（`!force && !allowOverwrite` 不得覆盖已存在目标）；作战卡 C6 Oracle（恰好 1 个成功，失败方拿到可读错误）。

## 根因

- **trigger**：多个进程并发执行不带 `--force` 的 `bsim export <case> --out <same-tar>`。
- **mechanism**：`packages/bizsim-pack/src/lib/case-ops.mjs::withExternalCaseOutput` 仅在执行前用 `lstatOrNull(target)` 检查目标不存在，随后 `case-export.mjs` 调用 `case-tar.mjs::writeTar` 直接通过 `fs.renameSync(tmp, file)` 落盘；POSIX `renameSync` 会静默覆盖并发先落地的文件，导致多个非 `--force` 导出全部返回 `exit 0` 且后写覆盖先写。
- **owner**：`packages/bizsim-pack/src/lib/case-ops.mjs::withExternalCaseOutput`/`writeAtomicOutput`（非覆盖模式使用原子 `fs.linkSync(tmp, target)`，捕获 `EEXIST` 返回可读拒绝）、`packages/bizsim-pack/src/lib/case-tar.mjs`（抽离 `buildTar`）、`packages/bizsim-pack/src/lib/case-export.mjs`（经 `withExternalCaseOutput` 的 `write` 通道原子落盘）。
- **boundary**：带 `--force` 的导出与 `allowOverwrite: true` 的 `bsim pack --out` 仍使用 `renameSync` 原子覆盖；串行非 `--force` 导出已存在目标仍报 `export target exists`。
- **falsifier**：反向补丁撤回 `writeAtomicOutput` 的 `exclusive` (`linkSync`) 分支并恢复直接 `writeTar` (`renameSync`)，并发 4 进程非 `--force` 导出回归立即出现多个 `exit 0` 变红。

## 复现

```sh
node --test --test-name-pattern="concurrent export without --force succeeds once and refuses overwrites atomically" tests/cli/export.e2e.mjs
```

## 本该红的检查

- **space**：`tests/cli/export.e2e.mjs` 仅测串行二次导出拒覆盖，未测并发导出到同一目标路径。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-390-adopt-fails-on-locked-source-and-leaks-reclaim-files
- 同组: BUG-390-adopt-fails-on-locked-source-and-leaks-reclaim-files, BUG-391-export-concurrent-overwrites-target-without-force
- 不并组: BUG-384/386/388/389 (CLI `withLock` commands archived in `cli-writer-lock-and-toctou`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/export.e2e.mjs :: concurrent export without --force succeeds once and refuses overwrites atomically
- 边界保持绿：带 `--force` 的 `bsim export` 与 `bsim pack --out` 覆盖回归保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="concurrent export without --force succeeds once and refuses overwrites atomically" tests/cli/export.e2e.mjs` -> FAIL (`AssertionError: Missing expected exception (/export target exists/)` — non-force `withExternalCaseOutput` overwrote winner via `renameSync`)
- 后绿: 同一命令 -> pass (1/1); 6 套 case/adopt/export/tar/pack 套件 67/67 pass
- 变异: `pnpm backlog:prove-red BUG-391-export-concurrent-overwrites-target-without-force`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-ops.mjs
+++ b/packages/bizsim-pack/src/lib/case-ops.mjs
@@ -357,29 +357,12 @@ function assertNoOutputParentSymlinks(target, label) {
   }
 }
 
-/**
- * @param {string} target
- * @param {string | Buffer} content
- * @param {{ exclusive?: boolean, existsMessage?: string | null }} [options]
- */
-function writeAtomicOutput(target, content, { exclusive = false, existsMessage = null } = {}) {
+function writeAtomicOutput(target, content) {
   const parent = path.dirname(target);
   const tmp = path.join(parent, `.${path.basename(target)}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`);
   try {
     fs.writeFileSync(tmp, content, Buffer.isBuffer(content) ? { mode: 0o600 } : { encoding: 'utf8', mode: 0o600 });
-    fs.chmodSync(tmp, 0o600);
-    if (exclusive) {
-      try {
-        fs.linkSync(tmp, target);
-      } catch (error) {
-        if (error?.code === 'EEXIST') {
-          throw new Error(existsMessage ?? `output exists: ${target}; pass --force to replace it`);
-        }
-        throw error;
-      }
-    } else {
-      fs.renameSync(tmp, target);
-    }
+    fs.renameSync(tmp, target);
   } finally {
     fs.rmSync(tmp, { force: true });
   }
```

## 修复关联

- 修复 change：`case-copy-lock-filter-and-export-excl`
- 落地系统路径：`packages/bizsim-pack/src/lib/case-ops.mjs`、`packages/bizsim-pack/src/lib/case-tar.mjs`、`packages/bizsim-pack/src/lib/case-export.mjs`
- 回归测试：`tests/cli/export.e2e.mjs`、`tests/lib/case/case-export.spec.mjs`、`tests/lib/case/case-tar.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`exportCase` 不再绕过 `withExternalCaseOutput` 自行 `writeTar`（`renameSync`），改由 `withExternalCaseOutput` 统一通过 `exclusive` (`linkSync`) 原子发布非覆盖目标，彻底消除并发无 `--force` 导出静默覆盖竞态。
