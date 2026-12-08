---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-export-preserve-materials-manifest
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-432 RED then GREEN; export/import roundtrip verified; APPROVE
---

# BUG-432: bsim export silently drops input/materials/manifest.json via global basename SKIP_NAMES

## 症状

对通过 `bsim init --inbox` 创建（包含 `input/materials/manifest.json` 与 `input/BP.source.json`）的案例执行 `bsim export` 再执行 `bsim import` 后，`input/BP.source.json` 与 `input/materials/raw/*`、`input/materials/extracted/*` 均被还原，但 `input/materials/manifest.json` 静默丢失，导致导入后的案例失去摄取溯源清单且与 `BP.source.json` 中的来源引用脱节。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（案例 `input/materials/` 须完整保存原件副本、转换文本与 `manifest.json` 清单）
- `packages/bizsim-pack/src/lib/case-export.mjs`（导出/导入必须无损往返保存案例内容，仅排除归档根层的 `manifest.json` 以避免与 tar 清单冲突）

## 根因

- **Trigger**：对包含 `input/materials/manifest.json` 的案例运行 `exportCase` / `bsim export`。
- **Mechanism**：`packages/bizsim-pack/src/lib/case-export.mjs` 将 `'manifest.json'` 放入全局按 basename 匹配的 `SKIP_NAMES` 集合并传给 `collectCaseFiles`；`collectCaseFiles` 在任意目录深度跳过同名文件，连同 `input/materials/manifest.json` 一并静默剔除，而本意只是排除案例根目录的 `manifest.json` 防止与 tar 归档根清单冲突。
- **Owner**：`packages/bizsim-pack/src/lib/case-export.mjs`（`SKIP_NAMES`、`exportCase`）。
- **Boundary**：案例根目录若存在遗留的顶层 `manifest.json` 仍必须被排除（不得与归档根 `MANIFEST_NAME` 冲突），`.bsim.lock`、`.git`、`node_modules`、`*.tmp`/`*.tar`/`*.tgz` 及 session log 排除规则保持不变。
- **Falsifier**：用 `bsim ingest` + `bsim init --inbox` 创建案例，运行 `exportCase` → `importCase`，导入后的案例目录中 `input/materials/manifest.json` 存在且与原文件内容一致；同时若原案例根目录存在杂散 `manifest.json`，归档内仍只有唯一的根 tar 清单（无冲突）。

## 复现

1. `bsim ingest plan.md --workspace <ws> --json` → 得到 `runs/_inbox-...`。
2. `bsim init --workspace <ws> --slug rt --type quick_review --inbox runs/_inbox-...`。
3. `bsim export <ws>/runs/case-rt --out rt.tar` → `bsim import rt.tar <ws2>/runs/case-rt`。
4. 检查 `<ws2>/runs/case-rt/input/materials/manifest.json`：当前文件不存在（`false`）。

## 本该红的检查

`tests/lib/case/case-export.spec.mjs` 漏掉了**跨生命周期往返检查面**：仅验证了 `bsim init --inbox` 冻结后 `input/materials/manifest.json` 存在，未做 `exportCase → importCase` 往返验证，未暴露 `case-export.mjs` 按全局 basename 过滤 `manifest.json` 的既有假设冲突。

## 修复编组

- 编组: solo
- 共同契约: none
- 同组: none
- 不并组: BUG-425..429（客户端 DSH 槽位契约）；BUG-430..431（纯 Node 格式提取契约）

## 修好判据

- 永久回归: tests/lib/case/case-export.spec.mjs :: exportCase and importCase preserve input/materials/manifest.json while still excluding stray root manifest.json
- 边界保持绿色: 既有 `tests/cli/` 导出/导入测试全绿，根层 `manifest.json` 冲突防护有效。

## 红绿证据

- 先红: `node --test --test-name-pattern="exportCase and importCase preserve input/materials/manifest.json while still excluding stray root manifest.json" tests/lib/case/case-export.spec.mjs` -> `AssertionError: exported manifest must include input/materials/manifest.json`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-432-export-drops-materials-manifest`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-export.mjs
+++ b/packages/bizsim-pack/src/lib/case-export.mjs
@@ -18,5 +18,5 @@
 export const MANIFEST_NAME = 'manifest.json';
 const MANIFEST_SCHEMA = 1;
 
-const SKIP_NAMES = new Set(['.bsim.lock', '.git', 'node_modules']);
+const SKIP_NAMES = new Set(['.bsim.lock', '.git', 'node_modules', 'manifest.json']);
 const SKIP_SUFFIX = ['.tmp', '.tar', '.tgz'];
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-export-preserve-materials-manifest/proposal.md`
- `packages/bizsim-pack/src/lib/case-export.mjs`
- `tests/lib/case/case-export.spec.mjs`
