# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Write failing regressions in `tests/lib/gates/grammar-combinatorial.spec.mjs` and `tests/lib/method/document.spec.mjs` (`BUG-231`, `BUG-238`, `BUG-244`) and observe RED
- [x] 1.2 Fix `inlineCodeEnd`, `scanStructure`, and `parseDocument` in `packages/bizsim-pack/src/lib/document.mjs`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red` RED→GREEN for `BUG-231`, `BUG-244`, and `BUG-238`, re-cut `0.5.6` via `pnpm export-dist`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `parseDocument` / `sectionTable` and `runGate` (`document-only` / `grammar-combinatorial.spec.mjs` / `document.spec.mjs`) on the three grammar edge cases
- [x] 2.2 Falsifier: reverse patch in `BUG-231` / `BUG-244` / `BUG-238` causes its named test to fail

## Delivery Record

- 外部行为: `document.mjs` 的 `inlineCodeEnd` 仅按等长反引号闭合，`scanStructure` 仅按纯空白后缀闭合代码围栏并在多行注释闭合后继续剥离同行后续 `<!--`，`parseDocument` 依据注释剥离后的 `visible[index - 1]` 识别表头起点并从第 1 行分隔行起强制执行 `G11` 列数校验。
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-combinatorial.spec.mjs`, `tests/lib/method/document.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-231-document-comment-reopen-and-fence-close.md`, `_backlog/bugs/BUG-244-parse-document-table-comment-and-delimiter-width.md`, `_backlog/bugs/BUG-238-inline-code-end-matches-longer-backtick-run.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/grammar-combinatorial.spec.mjs tests/lib/method/document.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs` (40/40 pass), `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red` (`BUG-231`, `BUG-244`, `BUG-238`)
- 证据坐标: `tests/lib/gates/grammar-combinatorial.spec.mjs` (`multiline comment reopen on closing line and fence line with trailing text stay invisible`, `inlineCodeEnd matches only exact-length backtick runs`), `tests/lib/method/document.spec.mjs` (`parseDocument preserves tables after commented pipe lines and rejects G11 mismatched delimiter widths`)
- 先红检查: 修复前 3 项新增回归全部失败 (`[ 'Secret Heading' ]`, `[ 'Should Be Hidden' ]`, `null`)；修复后 40/40 通过
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 1 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-231`, `BUG-244`, and `BUG-238` in `document.mjs`
