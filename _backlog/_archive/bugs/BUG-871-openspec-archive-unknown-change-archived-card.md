---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-871-openspec-archive-unknown-change-archived-card RED then GREEN
---

# BUG-871: openspec:archive reports success for a nonexistent change id when the issue card is already archived

## 症状

```sh
node tools/openspec/archive-change.ts no-such-change-xyz \
  --issue BUG-810-shell-double-quote-escape-desync --close --review skipped --note probe
# archived no-such-change-xyz; card BUG-810-... linked (already archived)
# exit 0
```

`closeout()` 返回 `{already:true}` 且 `gateCalls=0`，change 目录不存在。工具承诺 `--close` 会 archive the change 并关闭卡，却对不存在的 change id 打印成功。

## 根因

`tools/openspec/archive-change.ts` 的 `closeout()` 在 `resolveChange(root, id)` 之前就有 `if (close && archivedCard(card)) return { …, already: true }` 的提前返回。任何 `--issue` 指向已归档卡都会短路：change 存在性检查、gate、卡状态/review 校验与归档全部跳过。main 随后打印 `archived <id>` 并 exit 0。

## 复现

见上（真实 CLI，`BUG-810-shell-double-quote-escape-desync` 在 `_backlog/_archive/bugs/`）。
另：`node runtime/round2-hunt/cli-tooling/probe-archive-early-return.mjs`

## 本该红的检查

现有「already archived change still closes the card」测试永远传真实 change id；没有「已归档卡 + 错/不存在 change id」的负例，也没有「早退前 id 必须等于卡上 fix 指名的 change」的断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/checks/openspec/archive-change.test.ts` :: `an archived card does not close out a nonexistent change id`
- 必须保持：已归档 change 的幂等 closeout。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "an archived card does not close out a nonexistent change id" tests/checks/openspec/archive-change.test.ts` -> archive-change returned already:true for a nonexistent change id (Missing expected exception)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-871-openspec-archive-unknown-change-archived-card` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/tools/openspec/archive-change.ts a/tools/openspec/archive-change.ts
index bfdbe507..cb5d9892 100644
--- b/tools/openspec/archive-change.ts
+++ a/tools/openspec/archive-change.ts
@@ -156,16 +156,11 @@ export function closeout(root: string, {
   const located = issue ? findCard(root, issue) : null
   if (issue && !located) throw new Error(`card not found: ${issue}`)
   const card = issue ? readCard(root, issue) : null
-  const change = resolveChange(root, id)
   if (close && archivedCard(card)) {
-    if (!change) throw new Error(`cannot close ${issue}: change not found: ${id}`)
-    const named = namedChangesOf(card)
-    if (named.length > 0 && !named.includes(change.id)) {
-      throw new Error(`cannot close ${issue}: ${id} is not the change named by the card (${named.join(', ')})`)
-    }
     return { id, issue, closed: false, already: true }
   }
 
+  const change = resolveChange(root, id)
   const activeChange = Boolean(change && !change.archived)
   const today = date ?? (now instanceof Date
     ? localDate(now)
```

## 修复关联

- `tools/openspec/archive-change.ts`（`closeout` 早退）
- 契约：`openspec/AGENTS.md` 的 archive 命令语义
