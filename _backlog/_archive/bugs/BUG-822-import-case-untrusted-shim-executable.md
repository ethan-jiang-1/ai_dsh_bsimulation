---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-untrusted-case-containment
family: untrusted-case-containment
review: agent
reviewed: 2026-12-20
reviewer: subagent:containment-reviewer
review_note: backlog:prove-red BUG-822-import-case-untrusted-shim-executable RED then GREEN; independent review subagent:containment-reviewer APPROVED
---

# BUG-822: `importCase` 解压不可信 `0o755` 的 `bin/bsim` 并允许夹带 `session.v4.jsonl`

## 症状

外部导入 Case 归档不得夹带可执行垫片或伪造本地会话日志证据。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`importCase` 未剥离可执行权限位且未剔除 `session.v4.jsonl`，导入后直接执行 `bin/bsim` 输出 `INJECTED_SHIM`。

定位：[case-export.ts](../../packages/bizsim-pack/src/lib/case-export.ts#L153)（`importCase`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C3` — 路径包含性、归档导入与恢复。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-13 [P0] mode=0o755 execOutput="INJECTED_SHIM" sessionLogExtracted=true`。
```

## 本该红的检查

- 现有 containment / archive 负测未覆盖这个路径（内部 symlink + `..`、导入可执行位、重叠 ZIP、NFC/NFD 撞名）；因此旧实现没有被断言拦住。
- 修就绪时须先在建议泳道（`tests/cli/lifecycle.e2e.ts / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Case and archive boundaries are enforced canonically: untrusted pathnames or archive entries may not escape their target root, plant executable or session evidence, or collide under Unicode normalization.
- 同组: BUG-821-symlink-dotdot-containment-read-escape, BUG-822-import-case-untrusted-shim-executable, BUG-829-restore-case-escape-and-nfd-tar-collision
- 不并组: BUG-823..828（bounded-untrusted-parsing）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: importCase strips executable bits and refuses embedded session logs
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 importCase 成功、bin/bsim mode 0o755 可执行，且 session.v4.jsonl 被抽出；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-822-import-case-untrusted-shim-executable` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/case-export.ts b/packages/bizsim-pack/src/lib/case-export.ts
index d89ccd2f..d2f23822 100644
--- a/packages/bizsim-pack/src/lib/case-export.ts
+++ b/packages/bizsim-pack/src/lib/case-export.ts
@@ -216,10 +216,8 @@ export function importCase(archiveFile: string, targetDir: string): { readonly t
         { target: resolvedTarget, prefix: `.${path.basename(resolvedTarget)}.import-`, replaceEmptyTarget: targetExists },
         (staging) => {
           for (const file of manifest.files) {
-            const basename = path.posix.basename(file.path)
-            if (isSessionLogName(basename) || /^session\.jsonl(?:\.zstd)?$/.test(basename)) continue
             const filePath = path.join(staging, file.path)
-            const mode = 0o644
+            const mode = file.path === 'bin/bsim' ? 0o755 : 0o644
             const data = file.path === 'state.json' ? importedStateData : (entries.get(file.path) ?? Buffer.alloc(0))
             writeKernelFile(filePath, data, mode)
           }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[case-export.ts](../../packages/bizsim-pack/src/lib/case-export.ts#L153)（`importCase`）
- 永久回归落点：`tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: importCase strips executable bits and refuses embedded session logs
