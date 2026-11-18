# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/gates/grammar-corpus.spec.mjs` :: `HTML comments cannot satisfy required content`
- [x] 1.2 `tests/lib/method/document.spec.mjs` :: `a level-1 heading ends a level-2 section`
- [x] 1.3 `tests/lib/method/document.spec.mjs` :: `a cell ending in an escaped pipe keeps the pipe`
- [x] 1.4 `tests/lib/method/document.spec.mjs` :: `a commented-out heading is invisible to G8 and table ownership`
- [x] 1.5 `tests/lib/gates/artifact-gates.spec.mjs` :: `a required ## section is not satisfied by a deeper heading`

## 2. Implementation

- [x] 2.1 `document.mjs`: `G21` + `scanComments` with a parallel `visible[]`
- [x] 2.2 `document.mjs`: heading, table, key, label, and header scans use `visible`
- [x] 2.3 `document.mjs`: all headings bound sections; level-exact `findSection`
- [x] 2.4 `document.mjs`: `splitRow` keeps an escaped trailing pipe
- [x] 2.5 `md.mjs`: line/content/body reads use `visible`
- [x] 2.6 `docs/design/85-artifact-grammar.md`: G21, level, H1 boundary, escaped pipe

## 3. Sighting

- [x] 3.1 Real entry: the merged spec is produced by the normal archive path
- [x] 3.2 Falsifier: restore any one parser behavior; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-164/175/176/182/183
- [x] 4.3 `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, `pnpm test`

## Delivery Record

- 外部行为: the artifact grammar sees only visible structure — an HTML comment region is invisible to sections, tables, keys, and content (an unclosed one fails naming `G21`); a required `##` section is matched at its level and ends at the next heading of level ≤ its own, including `#`; and a table cell ending in `\|` keeps its pipe.
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/md.mjs`, `docs/design/85-artifact-grammar.md`, `tests/lib/method/document.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the five tests run by name before the fix (all red) and after (all green); `pnpm test:spec` (77 files), `pnpm test:e2e` (47 files), `pnpm test:census` (175 suites); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-164/175/176/182/183.
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs` :: `HTML comments cannot satisfy required content`; `tests/lib/method/document.spec.mjs` :: `a level-1 heading ends a level-2 section`, `a cell ending in an escaped pipe keeps the pipe`, `a commented-out heading is invisible to G8 and table ownership`; `tests/lib/gates/artifact-gates.spec.mjs` :: `a required ## section is not satisfied by a deeper heading`.
- 先红检查: before the fix a commented Basis Items table passed the basis gate; `## Open gaps` + `# Appendix` prose read as content; `### Basis Items` satisfied the required `##`; `splitRow('| a | b \|')` returned `b \`; a commented heading was a section and a table owner.
- 未执行的检查: full `pnpm verify` (including `pack-install`) at the branch close; no L1-L4 face (grammar/parser).

## Deviation Register

- deviation: a generic `findSection(name)` (no level) still raises G8 for an ambiguous deeper heading, because the existing G8 test reads `Details` generically; the gates themselves pass `##`-prefixed names and get the exact-level rule.
