---
status: 已修
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1116-hygiene-ls-files-quotepath-skips-non-ascii RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1116: checkHygiene runs git ls-files without -z and silently skips non-ASCII tracked files

## 症状

Tracked non-ASCII files (including live `_dist/安装手册.md` in this repo!) are returned C-quoted by `git ls-files` (`"_dist/\345\256\211..."`). `fs.statSync` throws `ENOENT` and silently `continue`s, skipping size, `HOME_PATH`, `SESSION_ID`, `CRLF`, link, and prefix checks.

## 根因

`checks/gates/hygiene.ts` (`checkHygiene`) calls `git(root, ["ls-files"])` without `-z` or `-c core.quotePath=false`. Boundary: ASCII tracked paths keep existing checks.

## 复现

Put `leaked <HOME>/secret` in `_dist/安装手册.md` and `spaces file.md` in a temp repo:
- `checkHygiene(d)` flags `spaces file.md` only; `_dist/安装手册.md` is completely skipped.

## 本该红的检查

`hygiene` 门禁测试未包含非 ASCII 跟踪路径（如中文文件名）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.ts` :: `checks non-ASCII tracked files using git ls-files -z`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "checks non-ASCII tracked files using git ls-files -z" tests/checks/gates/repo-gates.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1116-hygiene-ls-files-quotepath-skips-non-ascii`（反向补丁见下）

```diff
diff --git b/checks/gates/hygiene.ts a/checks/gates/hygiene.ts
index c017f93a..5d0c3bae 100644
--- b/checks/gates/hygiene.ts
+++ a/checks/gates/hygiene.ts
@@ -278,7 +278,7 @@ export function checkHygiene(root: string): { ok: boolean; errors: string[]; war
     return { ok: errors.length === 0, errors, warnings: ['no .git; tracked-file scan skipped'] }
   }
 
-  const files = git(root, ['-c', 'core.quotePath=false', 'ls-files', '-z']).split('\0').filter(Boolean)
+  const files = git(root, ['ls-files']).split('\n').filter(Boolean)
   const largeFiles: string[] = []
   let ingestFixtureBytes = 0
   for (const rel of files) {
```

## 修复关联

- `tests/checks/gates/repo-gates.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/gates/hygiene.ts` (`checkHygiene`)
- 来源：Round 7 Hunter #5（RE-51 路径规范化绕过审计）。
