---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-write-containment
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-994-writetransaction-duplicate-append-drops-bytes: RED (× writeTransaction preserves all bytes for duplicate append entries targeting one canonical file 6ms) / prove-red BUG-994-writetransaction-duplicate-append-drops-bytes: GREEN (tests/lib/run/transaction-matrix.spec.ts :: writeTransaction preserves all bytes for duplicate append entries targeting one canonical file); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-994: `writeTransaction` silently drops bytes on duplicate `append: true` entries targeting the same canonical file

## 症状

违反 G20 多文件事务原子性与数据完整性契约。当一次 `writeTransaction` 包含两条指向同一规范路径的 `append: true` 条目（例如 `'log.md'` 与 `'./log.md'`）时，事务静默丢弃前一条追加的内容。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/lib/write.ts` 的 `writeTransaction` 在 `entries.map(...)` 阶段对每个条目独立读取磁盘上的 `original` 文本，并据此计算 `entry.append === true ? original + body : body`，既未去重/拒收重复规范目标，也未在同一事务内累积已追加字节。随后按序 `rename` 时，第二条临时文件直接覆盖第一条的追加结果。

boundary：不同规范路径的多条 `append: true` 条目与覆盖写入语义保持不变。

## 复现

```ts
fs.writeFileSync(path.join(wdir, 'log.md'), 'init\n')
writeTransaction(wdir, [
  { file: 'log.md', text: 'first\n', append: true },
  { file: './log.md', text: 'second\n', append: true },
])
```

- Observed: `log.md` 内容为 `"init\nsecond\n"`（`"first\n"` 静默丢失）。
- Expected: `log.md` 内容为 `"init\nfirst\nsecond\n"`，或在提交前显式拒绝重复规范目标。

## 本该红的检查

现有 `writeTransaction` 测试均为互不相同的目标路径，未覆盖别名/重复目标的 `append: true`。

## 修复编组

- 编组: cluster
- 共同契约: `src/lib/write.ts` 的受控写入原语必须与 `assertContainedPath` 及目标规范路径保持一致，不静默丢数据或错误拒绝合法内链。
- 同组: BUG-996

## 修好判据

- 永久回归: tests/lib/run/transaction-matrix.spec.ts :: writeTransaction preserves all bytes for duplicate append entries targeting one canonical file

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/run/transaction-matrix.spec.ts :: writeTransaction preserves all bytes for duplicate append entries targeting one canonical file` 失败（见 `pnpm backlog:prove-red BUG-994-writetransaction-duplicate-append-drops-bytes`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-994-writetransaction-duplicate-append-drops-bytes`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/write.ts a/packages/bizsim-pack/src/lib/write.ts
index ef75f785..929c8ae6 100644
--- b/packages/bizsim-pack/src/lib/write.ts
+++ a/packages/bizsim-pack/src/lib/write.ts
@@ -140,9 +140,7 @@ export function writeTransaction(
   assertExistingRootDir(rootDir)
   const rename = deps.rename ?? fs.renameSync
   const rejectSymlinks = deps.rejectSymlinks ?? true
-  const plans: CommitPlan[] = []
-  const pendingAppend = new Map<string, string>()
-  for (const entry of entries) {
+  const plans: CommitPlan[] = entries.map((entry) => {
     const { target, rel } = assertContainedPath(rootDir, entry.file, { rejectSymlinks })
     const stat = fs.existsSync(target) ? fs.statSync(target) : null
     // A directory or a special file where an artifact belongs is the write's
@@ -153,20 +151,17 @@ export function writeTransaction(
     }
     const existed = stat !== null
     const original = existed ? fs.readFileSync(target, 'utf8') : null
-    const prior = pendingAppend.get(target)
     const body = writerText(entry.text)
-    const text = entry.append === true ? `${prior ?? original ?? entry.header ?? ''}${body}` : body
-    pendingAppend.set(target, text)
-    plans.push({
+    return {
       rel,
       file: target,
-      text,
+      text: entry.append === true ? `${original ?? entry.header ?? ''}${body}` : body,
       existed,
       mode: existed ? (stat.mode & 0o777) : 0o600,
       original,
       tmp: '',
-    })
-  }
+    }
+  })
   const temps: string[] = []
   const renamed: CommitPlan[] = []
   let current: CommitPlan | null = null
```

## 修复关联

- `packages/bizsim-pack/src/lib/write.ts`（`writeTransaction`）
- `tests/lib/run/transaction-matrix.spec.ts`
