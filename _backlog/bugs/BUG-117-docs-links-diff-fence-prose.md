---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: evidence-vs-prose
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

在一次性副本里建一张卡：

```sh
printf '## 症状

[dead](gone.md)

```diff
--- a/x.md
+++ b/x.md
@@ -1 +1 @@
-[p](pack-relative.md)
+[q](also-relative.md)
```
' > /tmp/card.md
```

把它放到 `_backlog/bugs/` 下再跑 `checkDocsLinks`：Observed 两条缺失（`gone.md` 与
`pack-relative.md`）；Expected 只有 `gone.md`。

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

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/docs-links.mjs`。修法：在链接/内联 token 扫描前去掉 ```diff
围栏块（`^```diff…^```$`），其它围栏与散文照旧；A 的 packed-doc 检查采用同一规则。
