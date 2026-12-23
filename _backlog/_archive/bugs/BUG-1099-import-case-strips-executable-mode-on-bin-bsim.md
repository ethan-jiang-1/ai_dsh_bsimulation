---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1099-import-case-strips-executable-mode-on-bin-bsim -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1099: importCase hardcodes 0o644 and strips executable bit from bin/bsim

## 症状

Every case restored via `exportCase` → `importCase` loses the executable permission bit on `bin/bsim` (`0o755 → 0o644`), breaking `./bin/bsim`.

## 根因

`packages/bizsim-pack/src/lib/case-export.ts` (`importCase`) hardcodes `const mode = 0o644` for every extracted entry instead of preserving executable mode on `bin/bsim`. Boundary: regular data files remain `0o644`.

## 复现

`initRun` → `exportCase` → `importCase`:
- `bin/bsim` mode before/after: `755 -> 644`.

## 本该红的检查

缺少 `exportCase` → `importCase` 往返可执行位测试（RE-31 Roundtrip PBT）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `preserves executable mode on bin/bsim across exportCase and importCase`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "preserves executable mode on bin/bsim across exportCase and importCase" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1099-import-case-strips-executable-mode-on-bin-bsim` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/case-export.ts a/packages/bizsim-pack/src/lib/case-export.ts
index 58ae8446..673b760d 100644
--- b/packages/bizsim-pack/src/lib/case-export.ts
+++ a/packages/bizsim-pack/src/lib/case-export.ts
@@ -1,6 +1,5 @@
 import path from 'node:path'
 import crypto from 'node:crypto'
-import { RUN_CLI_SCRIPT } from './init.ts'
 import { isSessionLogName } from './session-log.ts'
 import {
   collectCaseFiles,
@@ -243,8 +242,8 @@ export function importCase(archiveFile: string, targetDir: string): { readonly t
             const basename = path.posix.basename(file.path)
             if (isSessionLogName(basename) || /^session\.jsonl(?:\.zstd)?$/.test(basename)) continue
             const filePath = path.join(staging, file.path)
+            const mode = 0o644
             const data = file.path === 'state.json' ? importedStateData : (entries.get(file.path) ?? Buffer.alloc(0))
-            const mode = file.path === 'bin/bsim' && data.equals(Buffer.from(RUN_CLI_SCRIPT, 'utf8')) ? 0o755 : 0o644
             writeKernelFile(filePath, data, mode)
           }
         },
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-export.ts` (`importCase`)
- 来源：Round 7 Hunter #3。
