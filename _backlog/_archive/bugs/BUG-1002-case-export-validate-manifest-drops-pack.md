---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-case-archive-tar
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1002-case-export-validate-manifest-drops-pack: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1002: validateManifest in case-export.ts hardcodes pack: null and excluded: [] on import

## 症状

通过 `exportCase` 导出的归档在 `manifest.json` 中携带完整的 `pack` 身份对象与 `excluded` 列表（例如 `pack.name: 'dsh-bizsim-pack'`、`excluded` 长度 8）；但使用 `importCase`（以及 CLI `bsim import <archive.tar> <newRunDir> --json`）导入后，返回的 `manifest.pack` 恒为 `null`、`manifest.excluded` 恒为 `[]`。

这使导入侧的 JSON 输出和库调用方丢失了归档所声明的 pack 来源元数据，与 `bsim export --json` 的契约不一致。

## 根因

Trigger → mechanism → symptom：
- `validateManifest`（`packages/bizsim-pack/src/lib/case-export.ts`）在解析和校验归档内 `manifest.json` 后，构建返回值时硬编码了 `pack: null` 和 `excluded: []`，未保留并校验原始 `manifest.pack` 与 `manifest.excluded`。
- `packages/bizsim-pack/scripts/bsim/commands/export.ts` 的 `importCaseCommand` 直接把 `result.manifest.pack` 序列化进 `--json` 输出，因此始终输出 `"pack": null`。

Owner：`packages/bizsim-pack/src/lib/case-export.ts`（`validateManifest`）。

Boundary：
- 原始 `manifest.json` 中 `pack` 为 `null`（如旧无 pin 案件）时仍应返回 `pack: null`。
- 畸形 `manifest.pack`（非对象或缺失合法字段）或非法 `manifest.excluded`（非字符串数组）应拒绝而非静默丢弃或崩溃。
- `exportCase` 的输出格式与 hash/file-list 校验保持不变。

## 复现

在隔离临时目录用真实 `initRun` 创建 `case-src`，执行 `exportCase(src, { out: tar })`，再执行 `importCase(tar, dst)`，对比两者的 `manifest.pack` 和 `manifest.excluded.length`。

观察输出（`laneC-repro.ts` C-6）：

```text
C-6 OBSERVED: {
  exportedPack: 'dsh-bizsim-pack',
  exportedExcludedLen: 8,
  importedPack: null,
  importedExcludedLen: 0
}
```

预期输出：`importedPack` 保留导出时的 `pack` 对象（`name: 'dsh-bizsim-pack'` 等），`importedExcludedLen` 为 `8`。

## 本该红的检查

**缺失检查面：断言**。`tests/cli/export.e2e.ts` 直接调用 `readTar(out)` 检查导出的 `manifest.json`，未断言 `importCase(...).manifest.pack` 与 `bsim import --json` 输出的 `pack` 字段。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/case-export.spec.ts` :: `importCase preserves validated manifest pack and excluded metadata`
- boundary：`manifest.pack: null` 的归档继续导入成功并返回 `pack: null`；畸形 `pack` 对象被拒绝。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/case/case-export.spec.ts -t "importCase preserves validated manifest pack and excluded metadata"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/case/case-export.spec.ts -t "importCase preserves validated manifest pack and excluded metadata"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1002-case-export-validate-manifest-drops-pack` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/case-export.ts a/packages/bizsim-pack/src/lib/case-export.ts
index 673b760d..d89ccd2f 100644
--- b/packages/bizsim-pack/src/lib/case-export.ts
+++ a/packages/bizsim-pack/src/lib/case-export.ts
@@ -86,29 +86,6 @@ function validateManifest(manifest: unknown): ExportManifest {
     }
     validFiles.push({ path: file.path, bytes: file.bytes, sha256: asText(file.sha256) })
   }
-  let pack: ExportManifest['pack'] = null
-  if (manifest.pack !== undefined && manifest.pack !== null) {
-    if (!isRecord(manifest.pack)
-      || typeof manifest.pack.name !== 'string' || manifest.pack.name.trim() === ''
-      || typeof manifest.pack.version !== 'string' || manifest.pack.version.trim() === ''
-      || typeof manifest.pack.digest !== 'string' || manifest.pack.digest.trim() === '') {
-      throw new Error('manifest pack metadata is malformed')
-    }
-    pack = {
-      name: manifest.pack.name,
-      version: manifest.pack.version,
-      digest: manifest.pack.digest,
-      behaviorDigest: typeof manifest.pack.behaviorDigest === 'string' ? manifest.pack.behaviorDigest : null,
-      assetsDigest: typeof manifest.pack.assetsDigest === 'string' ? manifest.pack.assetsDigest : null,
-    }
-  }
-  let excluded: string[] = []
-  if (manifest.excluded !== undefined) {
-    if (!Array.isArray(manifest.excluded) || manifest.excluded.some((item): boolean => typeof item !== 'string')) {
-      throw new Error('manifest excluded must be an array of strings')
-    }
-    excluded = (manifest.excluded as unknown[]).filter((item): item is string => typeof item === 'string')
-  }
   return {
     schema: manifest.schema,
     kind: manifest.kind,
@@ -119,9 +96,9 @@ function validateManifest(manifest: unknown): ExportManifest {
       run_schema_version: typeof caseRec.run_schema_version === 'number' ? caseRec.run_schema_version : null,
       run_type: asText(caseRec.run_type),
     },
-    pack,
+    pack: null,
     files: validFiles,
-    excluded,
+    excluded: [],
   }
 }
 
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-export.ts`（`validateManifest`、`importCase`）
- `packages/bizsim-pack/scripts/bsim/commands/export.ts`（`importCaseCommand`）
- `tests/lib/case/case-export.spec.ts`
