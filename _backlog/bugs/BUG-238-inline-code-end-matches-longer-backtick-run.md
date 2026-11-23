---
status: 修就绪
opened: 2026-11-23
severity: P2
fix: none
---

# BUG-238: document.mjs inlineCodeEnd 匹配更长反引号前缀导致 G21/G10 行内代码提前闭合

## 症状

当 G21 HTML 注释内的行内代码以 `N` 个反引号开启、并在内部包含 `M > N` 个连续反引号时（例如 `` <!-- ``a ``` --> `` --> ``），`inlineCodeEnd` 把 `M` 的前 `N` 个反引号当成闭合符，导致剩余反引号变成未闭合的 1-反引号区间，进而使原本处于代码区间内的 `-->` 提前闭合整段注释，泄露后续标题/表格（例如 `## Should Be Hidden`）。

违反契约（`openspec/specs/run-gates/spec.md` `Inline code hides a comment close` & `docs/design/85-artifact-grammar.md` G21）：
- CommonMark 中 `N` 个反引号开启的行内代码区间只能由**恰好 `N` 个**连续反引号关闭；代码区间内的 `-->` 必须被隐藏。

## 根因

- **trigger**：`N` 个反引号开启的行内代码区间内部出现长度不等于 `N`（尤其更长 `M > N`）的反引号序列。
- **mechanism**：`packages/bizsim-pack/src/lib/document.mjs` 的 `inlineCodeEnd(line, start)` 使用 `line.indexOf('`'.repeat(run), start + run)` 查找闭合，未校验匹配位置前后是否相邻反引号（也未跳过完整连续反引号串），将长度大于 `N` 的反引号前缀误认作闭合定界符。
- **owner**：`packages/bizsim-pack/src/lib/document.mjs`（`inlineCodeEnd`）。
- **boundary**：等长闭合（`N === M`）以及无合法等长闭合时保持原状 literal text（全部 G1–G21 既有语料与 M17 mutant 必须继续通过）。
- **falsifier**：修正 `inlineCodeEnd` 按“完整连续反引号 run 长度严格等于 `run`”匹配后，上述样本注释不再提前闭合，内部 `## Should Be Hidden` 保持不可见。

## 复现

```sh
node --input-type=module -e "
import { parseDocument } from './packages/bizsim-pack/src/lib/document.mjs';
console.log(parseDocument('<!-- \`\`a \`\`\` --> \`\` -->\n## Should Be Hidden\n-->').sections.map(s => s.name));
"
# 观察输出: [ 'Should Be Hidden' ]
# 期望输出: []
```

## 本该红的检查

none: 组合测试与 M17 只覆盖了单/双反引号普通情形，未覆盖“N 个反引号内嵌套 M > N 个反引号”的 CommonMark 定界符长度精确匹配规则。

## 修复编组

- 编组: solo
- 不并组: 与 `BUG-231`（`scanStructure` 多行状态流）同在 `document.mjs`，但属于 `inlineCodeEnd` 行内定界符长度匹配独立函数机制。

## 修好判据

- 永久回归: `tests/lib/gates/grammar-combinatorial.spec.mjs` :: `inlineCodeEnd matches only exact-length backtick runs`
- boundary: `tests/lib/gates/grammar-corpus.spec.mjs`、`grammar-combinatorial.spec.mjs` 与 `M17` mutant 全部通过。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-238-inline-code-end-matches-longer-backtick-run`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/src/lib/document.mjs`、`tests/lib/gates/grammar-combinatorial.spec.mjs`
