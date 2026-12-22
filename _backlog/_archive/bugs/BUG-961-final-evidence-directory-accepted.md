---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-961-final-evidence-directory-accepted → RED then GREEN（反向补丁见下）。
---

# BUG-961: Final gate accepts a directory named evidence.md as named evidence

## 症状

在真实 seeded quick_review case 的 `FINAL.md` Evidence map `evidence` 单元格写 `work/evidence.md`。路径完全缺失时 final gate 正确失败 `FINAL names evidence work/evidence.md, which does not exist in the case`；同名普通文件存在时通过。把普通文件替换成**同名目录**后，`fs.stat(...).isDirectory()` 为 true，但真实 `runGate(runDir,'final')` 仍返回 `ok:true, errors:[]`。目录不是可读的证据文件，用户却得到 named evidence 已存在的 PASS。

违反 [FINAL contract：每个被命名的 evidence file 必须在 case 内存在](../../openspec/specs/artifacts/decision-brief/spec.md#L36-L42) 以及 [required artifact 为目录时 gate 必须以 “is a directory, not a regular file” 失败](../../openspec/specs/run/gates/spec.md#L153-L160)。本卡仅证明 final gate 的文件种类判定错误，不声称目录内容被读入 FINAL 或造成任意文件访问。

## 根因

`gates/final.ts` 的 named-evidence 循环只调 `files.exists(path.join(runDir,file))`，而 `exists` 按 `statSync` 只证明路径可抵达，目录也为真。它没像其它 artifact 消费者一样用 `files.kind(path)==='file'` 或 `requireFile` 来验证常规文件、拒绝目录/特殊件。由此目录通过“每 named evidence file exists”。

边界：baseline 未命名证据文件仍通过；真正 missing 路径必须继续报不存在；普通可读文件必须通过；修复应只接受 case 内真正 regular file，并保留 containment/symlink 规则。不要误把 `exists` 改为对所有 `work/` 路径要求普通文件而破坏其它合法引用。路径 `work/evidence.md/` 是故意选择的合法文件名式样本为目录，不影响 root state。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、helper 的 `ensureBrief`/`writeBasis`/`writeFinal`、真实 ledger `appendDecision(candidate_disposition adopt)`，对 Evidence map 的 evidence 单元格逐次改为 missing、regular file、同名 directory，并调用实际 `runGate(runDir,'final')`：

```sh
node --import tsx runtime/tmp/round4-hunt/readers2/probe-final-evidence-directory.ts
```

`runtime/tmp/round4-hunt/readers2/probe-final-evidence-directory.out.txt` 与 `runtime/tmp/round4-hunt/readers2/lead-final-evidence-directory.log` 一致：

```text
baseline (no named file)        ok=true
missing evidence path           ok=false "FINAL names evidence work/evidence.md, which does not exist in the case"
regular evidence file           ok=true
directory named evidence.md     isDirectory=true, ok=true, errors=[]
```

该探针在隔离临时 state 上只推进 phase 到 reviewed 以运行 final gate，并保留独立 missing/file/目录对照；没有真实用户数据或产品编辑，未声称 publish 成功。

## 本该红的检查

**缺失检查面：文件种类断言**。最终报告 gate 测试覆盖缺失的 named evidence，却只用普通文件作为存在的正控；未用同名目录／非普通件检验 `exists` 被误当“file exists”。回归应断言目录和特殊件不是证据文件并明确报类型，missing/file/目录三态分开断言；保留其它 final 引用规则。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL rejects a directory named as evidence`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL rejects a directory named as evidence` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-961-final-evidence-directory-accepted` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 2ab8ccaa..4607f5c1 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -144,11 +144,8 @@ function referenceErrors(runDir: string, text: string): string[] {
       errors.push(`FINAL names evidence ${file}, which is not case-relative`)
       continue
     }
-    const evidencePath = path.join(runDir, file)
-    if (!files.exists(evidencePath)) {
+    if (!files.exists(path.join(runDir, file))) {
       errors.push(`FINAL names evidence ${file}, which does not exist in the case`)
-    } else if (files.kind(evidencePath) !== 'file') {
-      errors.push(`FINAL names evidence ${file}, which is not a regular file`)
     }
   }
   return errors
@@ -171,6 +168,7 @@ function checkSourceMap(text: string, statuses: ReadonlyMap<string, string>, err
     return
   }
   const c0 = columns[0] ?? -1
+  const c2 = columns[2] ?? -1
   for (const cells of rows) {
     const claim = cells[c0] ?? ''
     if (!claim) errors.push('FINAL Evidence map row has no claim')
@@ -178,7 +176,7 @@ function checkSourceMap(text: string, statuses: ReadonlyMap<string, string>, err
     if (cells.slice(1).every(cell => !cell.trim())) {
       errors.push(`FINAL Evidence map row "${claim || '?'}" names no basis, judgment, decision, or evidence`)
     }
-    const dids = [...new Set(cells.flatMap(cell => [...cell.matchAll(/D-\d+/g)].map(match => match[0])))]
+    const dids = [...new Set([...(cells[c2] ?? '').matchAll(/D-\d+/g)].map(match => match[0]))]
     checkDids(dids, statuses, errors, `FINAL source map ${claim || '?'}`)
   }
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts` 的 named-evidence 检查，应使用 `packages/bizsim-pack/src/lib/read.ts` 的 `caseFiles.kind`/`requireFile` 语义；同域 final 读取已采用常规文件检查可作对照。fix change: `2026-12-22-round4-contract-truth-remediation`。
