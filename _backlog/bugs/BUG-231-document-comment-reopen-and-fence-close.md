---
status: 修就绪
opened: 2026-11-23
severity: P1
fix: none
---

# BUG-231: document.mjs 多行注释闭合行续开注释及带文本围栏提前闭合

## 症状

`parseDocument` 在以下两种 Markdown 构造下会把本应不可见的注释或代码围栏内容泄露为可见文档结构（标题/表格/键值）：
1. **多行 HTML 注释闭合行续开第二段注释**：
   ```markdown
   <!-- start
   end --> <!-- hidden
   ## Secret Heading
   -->
   ```
   `parseDocument` 产出可见 section `## Secret Heading`，且忽略孤立的 `-->` 而不报 `G21`。
2. **代码围栏内出现带非空后缀的 ` ``` ` 行**：
   ````markdown
   ```markdown
   ```not-closing-has-info
   ## Should Be Fenced
   ```
   ```
   ````
   `parseDocument` 在第 2 行提前闭合外层围栏，导致第 3 行的 `## Should Be Fenced` 逃逸为可见 section。

违反契约（`docs/design/85-artifact-grammar.md` G4、G9、G21 & `openspec/specs/run-gates/spec.md`）：
- `G4`: 闭合围栏不能携带非空白 info 文本（CommonMark 规范）。
- `G9`: Fenced content is not structure。
- `G21`: An HTML comment region (`<!-- … -->`) is invisible... An unclosed comment makes the document malformed。

## 根因

- **trigger**：多行 HTML 注释闭合 `-->` 之后在同一行续开 `<!--`，或围栏代码块内出现以 ` ``` ` 开头但后面跟有非空白文本的行。
- **mechanism**：`packages/bizsim-pack/src/lib/document.mjs` 中 `scanStructure` 在 `inComment` 分支找到 `end = commentClose(line)` 后，直接赋值 `visible[index] = line.slice(end + 3); inComment = false;`，未对闭合后的尾部切片再走 `stripComments`（从而丢失后续新开的 `<!--` 状态与剥离）；而在 `openFence` 分支用 `/^\s*(`{3,}|~{3,})(.*)$/` 判定闭合，未要求捕获组 `(.*)` 仅含空白，使带 info 字符的反引号行被误判为闭合围栏。
- **owner**：`packages/bizsim-pack/src/lib/document.mjs`（`scanStructure`）。
- **boundary**：现有 `tests/lib/gates/grammar-corpus.spec.mjs`、`grammar-combinatorial.spec.mjs`、`tests/fixtures/grammar/` 与全部 M1–M7、M11、M17 变异测试必须继续全部通过；含尾随空格的合法闭合围栏（如 ```` ```   ````）仍正常闭合。
- **falsifier**：修正 `inComment` 尾段重入 `stripComments` 并在 `openFence` 闭合正则要求后缀仅为 `[ \t]*$` 后，上述两份样本均不再泄露任何可见 section。

## 复现

```sh
node --input-type=module -e "
import { parseDocument } from './packages/bizsim-pack/src/lib/document.mjs';
console.log(parseDocument('<!-- start\nend --> <!-- hidden\n## Secret Heading\n-->').sections.map(s => s.name));
console.log(parseDocument('\`\`\`markdown\n\`\`\`not-closing-has-info\n## Should Be Fenced\n\`\`\`\n\`\`\`').sections.map(s => s.name));
"
# 观察输出: [ 'Secret Heading' ] 与 [ 'Should Be Fenced' ]
# 期望输出: [] 与 []
```

## 本该红的检查

1. **文法测试语料面（`tests/lib/gates/grammar-combinatorial.spec.mjs`）**：当前组合语料覆盖了单行注释内含行内代码、`-->` 在行内代码内，但未覆盖“多行注释闭合行再续开 `<!--`”及“围栏内部含带文本的 ` ``` ` 行”；调研中规划的“词法状态机重构 + 文法 Fuzz”尚未实施。

## 修复编组

- 编组: solo
- 不并组: 属于 `document.mjs` 唯一文法解析通道内部状态机边界，其他门禁均已禁止自行解析 Markdown。

## 修好判据

- 永久回归: `tests/lib/gates/grammar-combinatorial.spec.mjs` :: `multiline comment reopen on closing line and fence line with trailing text stay invisible`
- boundary: `tests/lib/gates/grammar-corpus.spec.mjs`、`tests/lib/gates/grammar-combinatorial.spec.mjs` 与 `pnpm test:mutants` 全部通过。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-231-document-comment-reopen-and-fence-close`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/src/lib/document.mjs`、`tests/lib/gates/grammar-combinatorial.spec.mjs`
