---
status: 已修
opened: 2026-11-18
severity: P2
fix: evidence-vs-prose
review: agent
reviewed: 2026-11-18
reviewer: subagent:bb2e293f-55f0-4054-a2ff-1a8a2dfb2e9f
review_note: backlog:prove-red BUG-117 RED then GREEN (not ok 1 - a card's diff-fenced evidence patch is not resolved as prose); independent review PASS WITH FINDINGS (unclosed opener swallowed prose, ~~~diff unhandled) — both fixed in c26cd2b; verify:fast PASS
---

# BUG-117: docs-links resolves a card's diff-fenced evidence patch as prose

## 症状

一张卡的红绿证据用 ```diff 围栏存反向补丁；补丁的上下文/变更行里会出现 Markdown 链接
（例如 pack README 指向 `scaffold/AGENTS.md` 的相对 Markdown 链接），这些链接的**基准是
被补丁修改的文件**，不是卡所在的目录。

[checks/gates/docs-links.mjs](../../checks/gates/docs-links.mjs) 对整个 Markdown 文本跑
链接/内联路径解析，包括 ```diff 围栏内部。于是 `verify` 在卡上报
`BUG-108-…md -> missing scaffold/AGENTS.md`（从 `_backlog/bugs/` 解析），尽管补丁本身
`git apply` 完全正常、被改文件里的相对链接也正确。

同一个缺陷在 `#development` 片段链接上先出现过一次；当时的临时处理是把 README 的链接
改成散文——那只是绕过，下一张改文档的卡仍会踩。

## 根因

Trigger：一张卡（或 change 记录）的 ```diff 围栏里含相对 Markdown 链接或路径 token。
Mechanism：`checkDocsLinks` 先读整份 Markdown，再对全文跑 Markdown 链接正则与反引号 token
正则；它没有"围栏是数据、不是散文"的概念，所以补丁里的链接按卡的位置解析。Owner：
`checks/gates/docs-links.mjs`。

Boundary：围栏外的链接/token 仍按原规则解析；其它语言的围栏（```sh 等）里的路径仍被检查
（命令示例里的死路径是真实缺陷）；archive 的历史豁免不变。Falsifier：同一条死链在
```diff 围栏内不报、在散文里仍报，这个观察就不成立。

## 复现

复现即永久回归（避免本卡自己带一条死链）：

```sh
node --test --test-name-pattern="a card's diff-fenced evidence patch is not resolved as prose" tests/checks/gates/repo-gates.test.mjs
```

用例建一张临时卡：正文一条死链 + 一个 ```diff 块，块内上下文行写 pack-relative 链接
（`scaffold/AGENTS.md`、`scaffold/NODES.md`）。Observed（修复前）：块内链接按卡目录解析，
报 `missing scaffold/AGENTS.md`；Expected：块内链接不解析，正文死链仍红，`~` 围栏与
未闭合围栏按散文处理（只能多报）。

## 本该红的检查

`docs-links` 自己。漏的是**类型**：它把"补丁数据"当成"散文链接"。既有的 archive 豁免已经
承认"历史不是 live carrier"，这里缺的是同一区分的另一半。

## 修复编组

- 编组: solo
- 不并组: BUG-116 是卡的证据**解析器**（读补丁的围栏）；本卡是链接门禁**扫描范围**（哪些文本算散文）。同一类"证据 vs 散文"，owner 与症状不同。

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `a card's diff-fenced evidence patch is not resolved as prose`
  同时保持：围栏外的死链仍红；```sh 围栏里的死路径仍红；archive 指向豁免不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="a card's diff-fenced evidence patch is not resolved as prose" tests/checks/gates/repo-gates.test.mjs` -> patch 里的相对链接按卡目录解析，报 `missing scaffold/AGENTS.md`
- 后绿: 同一命令 -> pass；`node --test tests/checks/gates/repo-gates.test.mjs` 41 pass；`install-guidance` 卡的 README 反向补丁不再让 `docs-links` 红
- 变异: `pnpm backlog:prove-red BUG-117-docs-links-diff-fence-prose`（反向补丁见下）

```diff
diff --git b/checks/gates/docs-links.mjs a/checks/gates/docs-links.mjs
index 0f1f648..9a193b9 100644
--- b/checks/gates/docs-links.mjs
+++ a/checks/gates/docs-links.mjs
@@ -102,36 +102,6 @@ function resolves(candidate) {
   return globFiles(candidate).length > 0;
 }
 
-/**
- * Drop ```diff (or ~~~diff) blocks before the prose scan. A reverse patch is stored
- * data: its links are relative to the files it reverts, not to the document that
- * carries it (a card's evidence block). Other fences stay scanned — a command
- * example that names a dead path is a real claim (BUG-117). An opener without its
- * own closing fence is not stripped: the text is then scanned as prose, which can
- * only add an error, never hide one.
- */
-function withoutDiffFences(text) {
-  const lines = String(text).split('\n');
-  const out = [];
-  for (let i = 0; i < lines.length; i += 1) {
-    const open = /^(`{3,}|~{3,})diff[ \t]*$/.exec(lines[i]);
-    if (!open) {
-      out.push(lines[i]);
-      continue;
-    }
-    const fence = open[1];
-    const close = new RegExp(`^${fence[0]}{${fence.length},}[ \\t]*$`);
-    let j = i + 1;
-    while (j < lines.length && !close.test(lines[j])) j += 1;
-    if (j >= lines.length) {
-      out.push(lines[i]);
-      continue;
-    }
-    i = j;
-  }
-  return out.join('\n');
-}
-
 /** Generated or local-only trees: a doc may name them even when a clone is empty. */
 const LOCAL_ONLY = ['runtime/', 'runs/', '_dist/', 'node_modules/', '.git/'];
 
@@ -202,7 +172,7 @@ export function checkDocsLinks(root) {
     // returns backslashes on Windows, which would silently lapse them.
     const rel = path.relative(root, file).split(path.sep).join('/');
     if (rel.startsWith('openspec/changes/archive/') || rel.startsWith('_backlog/_archive/')) continue;
-    const text = withoutDiffFences(fs.readFileSync(file, 'utf8'));
+    const text = fs.readFileSync(file, 'utf8');
     const re = /\]\(([^)]+)\)/g;
     let match;
     while ((match = re.exec(text))) {
```

## 修复关联

fixed by `evidence-vs-prose`；落地 `checks/gates/docs-links.mjs`（扫描前去掉 ```diff 围栏块），回归在 `tests/checks/gates/repo-gates.test.mjs`。

评审后又补：未闭合的 ```diff 开头不剥离（按散文扫描，只能多报不会漏报）、`~~~diff` 同等处理。同类位置：散文链接、非 diff 围栏（```sh 命令里的死路径）、archive 豁免都不变；`install-guidance`（BUG-108）的 README 反向补丁是这次修复的直接受益者。A 的 packed-doc 检查会采用同一规则。
