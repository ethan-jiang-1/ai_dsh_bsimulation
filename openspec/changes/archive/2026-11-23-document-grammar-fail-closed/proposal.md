# Proposal: document-grammar-fail-closed

## Why

- `BUG-231`: `scanStructure` in `packages/bizsim-pack/src/lib/document.mjs` closed a multiline HTML comment without re-running `stripComments` on the trailing text of that line (`--> <!-- ...`), and closed fenced code blocks on any line with trailing info text (` ```not-closing`), leaking commented/fenced headings as visible structure.
- `BUG-238`: `inlineCodeEnd` used `indexOf(delim)` without requiring an exact-length run, letting `M > N` backticks inside an `N`-backtick code span prematurely close the span and expose `-->` inside `G21` HTML comments.
- `BUG-244`: `parseDocument` checked raw `lines[index - 1]` instead of comment-stripped `visible[index - 1]` when detecting table starts, dropping real tables immediately after a commented-out pipe line, and started the `G11` column-width loop at row `2`, ignoring mismatched delimiter rows (`cells[1]`).
- Shared contract: `document.mjs` is the single Markdown artifact grammar channel (CHARTER §12, G4/G9/G10/G11/G21) and must fail closed on all three structural boundary conditions.

## 可观察断言

- 入口: `parseDocument` / `sectionTable` (`packages/bizsim-pack/src/lib/document.mjs`, `md.mjs`) 与 `bsim check` 门禁
- 看到: 多行注释闭合行续开注释与带文本围栏不泄露结构、`inlineCodeEnd` 仅按等长反引号闭合、注释行紧接的真表格完整可见、分隔行列数不匹配报 `G11`。
- 反例: 若回退 `document.mjs` 中的任一修复，`grammar-combinatorial.spec.mjs` 或 `document.spec.mjs` 对应回归用例立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/document.mjs`:
  - `inlineCodeEnd`: match only exact-length backtick runs (skipping shorter or longer runs).
  - `scanStructure`: require `[ \t]*$` trailing whitespace for closing fences (`openFence`), and feed the post-`-->` slice of a closing comment line back through `stripComments`.
  - `parseDocument`: check `visible[index - 1]` (not `lines[index - 1]`) for table continuation and start `G11` width checking at `row = 1` (the delimiter row).
- `tests/lib/gates/grammar-combinatorial.spec.mjs` & `tests/lib/method/document.spec.mjs`: add per-card permanent regressions and boundary assertions.
- 明确不做：不重写完整 CommonMark 状态机或引入外部依赖/Fuzz 框架（文法 Fuzz 另行立项）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: enforce exact backtick-run inline code bounds, CommonMark whitespace-only closing fences, same-line comment reopen stripping, comment-stripped table start detection, and `G11` delimiter row width checks in `document.mjs`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-combinatorial.spec.mjs`, `tests/lib/method/document.spec.mjs`
- Compatibility: strictly strengthens G4/G9/G10/G11/G21 conformance; valid tables, comments, and trailing-whitespace closing fences remain unchanged.
- Acceptance: `node --test tests/lib/gates/grammar-combinatorial.spec.mjs tests/lib/method/document.spec.mjs`, `pnpm test:mutants`, `pnpm backlog:prove-red` for `BUG-231`/`BUG-244`/`BUG-238`.

## Decomposition

- source_issue: `BUG-231-document-comment-reopen-and-fence-close`
- change_count: 1
- this_change: none
- carried_issues: `BUG-244-parse-document-table-comment-and-delimiter-width`, `BUG-238-inline-code-end-matches-longer-backtick-run`
- why_this_many: one contract family: CHARTER §12 single artifact grammar parser (`document.mjs`) fail-closed lexing/scanning (`G4/G9/G10/G11/G21`); 3 cards, 1 landing.
- not_split_because: `inlineCodeEnd` feeds `commentClose`/`stripComments`, which feeds `scanStructure` (`visible[]`), which feeds `parseDocument` table scanning in the same module.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.mjs`
- seam: gate
- bounded question: Does `document.mjs` stay fail-closed under comment reopen, trailing-text fence lines, mismatched backtick runs, commented pipe precursors, and mismatched delimiter row widths?
- adjacent contracts: `md.mjs` (`sectionTable`, `hasSection`), all gate modules (`basis`, `sources`, `structure`, `scenario`, `assessment`, `panel`, `final`).
- evidence seam: `tests/lib/gates/grammar-combinatorial.spec.mjs`, `tests/lib/method/document.spec.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`.
- not in scope: full CommonMark parser rewrite or property fuzzing framework.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.mjs`
- discovery entry: `tests/lib/gates/grammar-combinatorial.spec.mjs`, `tests/lib/method/document.spec.mjs`
- earliest capture layer: `tests/lib/gates/grammar-combinatorial.spec.mjs`, `tests/lib/method/document.spec.mjs` (`spec`)
