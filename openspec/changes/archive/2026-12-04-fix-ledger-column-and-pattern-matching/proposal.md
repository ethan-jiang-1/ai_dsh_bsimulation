# Proposal: fix-ledger-column-and-pattern-matching

## Why

Four ledger and gate checks suffered from positional assumptions or unaligned pattern matching across Markdown/JSON ledgers: (1) `updateSourceReadiness` and `appendSourceRow` (`lib/research.mjs`) hardcoded cell indices `[0]` and `[5]` instead of resolving `table.headers` columns, corrupting `owner` when `## Sources` was reordered (BUG-499); (2) `checkSettlement`/`checkAssessment` (`lib/gates/assessment.mjs`) read `assessment/DECISIONS.md` positionally and accepted bare `'human:'` reviewers with empty names (BUG-501); (3) `checkJsonView`/`checkBasis` (`lib/gates/basis.mjs`) used unanchored `/^B-\d+/` vs `registerRows(..., /^B-\d+$/)` and skipped cross-checking when all MD rows failed ID validation (BUG-491); and (4) `isNoDissent` (`lib/gates/panel.mjs`) failed to strip Markdown bullet prefixes (`- ` / `* `) on `## Dissent`, allowing `- none` / `- 无分歧` to satisfy split verdicts (BUG-492).

## 可观察断言

- 入口: `updateSourceReadiness`/`appendSourceRow` (`lib/research.mjs`), `checkAssessment` (`lib/gates/assessment.mjs`), `checkBasis` (`lib/gates/basis.mjs`), `checkPanel` (`lib/gates/panel.mjs`)
- 看到: 重排列序的 `BASIS.md ## Sources` 与 `assessment/DECISIONS.md` 均按表头准确读写/校验且拒绝裸 `human:` 审阅人；`B-1a` 后缀被拒且 `basis.json` 缺漏条目仍被报告；分歧面板下 `- none` / `- 无分歧` 列表被正确拦截。
- 反例: 若回退上述任一修复，`research.e2e.mjs`、`did-settlement.e2e.mjs`、`sources.spec.mjs`、`gates.spec.mjs` 对应回归用例立即转红。

## What Changes

- Resolve `table.headers` column indices in `updateSourceReadiness` and align `appendSourceRow` cells by header in `lib/research.mjs`.
- Resolve `assessment/DECISIONS.md` table headers via `decisionRegisterTable` / `registerColumn` and require `/^human:\s*\S+/` for human reviewers in `lib/gates/assessment.mjs`.
- Anchor both Basis ID checks with `/^B-\d+$/` and run Markdown/JSON cross-check whenever `table` is present in `lib/gates/basis.mjs`.
- Strip leading bullet markers line-by-line in `isNoDissent` (`lib/gates/panel.mjs`).
- 明确不做：不改变标准默认列顺序的输出兼容与真实的列表型异议内容（如 `- CFO: ...`）。

## Capabilities

### New Capabilities

- none: existing capability `run/gates` (`artifacts/*`) already owns table header resolution and ledger cross-checks.

### Modified Capabilities

- none: skip-specs bug-fix hardening column resolution and pattern anchors (`x-conforms-to: run/gates::Artifact grammar parses document structure fail-closed`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/gates/{assessment,basis,panel}.mjs`
- Compatibility: backward-compatible with standard column orders, legacy v4 3-column `assessment/DECISIONS.md`, and multi-line panel dissent.
- Acceptance: `tests/lib/method/research.e2e.mjs`, `tests/lib/gates/did-settlement.e2e.mjs`, `tests/lib/gates/sources.spec.mjs`, `tests/lib/gates/gates.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x4.

## Decomposition

- source_issue: `BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md`
- change_count: 1
- this_change: fix-ledger-column-and-pattern-matching
- carried_issues: `BUG-501-assessment-gate-positional-columns-and-bare-human-prefix`, `BUG-491-basis-gate-unanchored-id-regex-skips-json-md-crosscheck`, `BUG-492-panel-gate-bullet-none-bypasses-is-no-dissent`
- why_this_many: All four fix table column lookup and token/pattern matching in run ledger & gate checks under `run/gates`.
- not_split_because: They share the same header-indexed table / strict token validation contract across `research`, `assessment`, `basis`, and `panel`.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/gates/{assessment,basis,panel}.mjs`
- seam: gate
- bounded question: Do Markdown table mutations and gate validators resolve columns by header name and match IDs/reviewers/dissent lines without positional or formatting bypasses?
- adjacent contracts: `parseDocument`, `splitRow`, `tableOf` (`packages/bizsim-pack/src/lib/document.mjs`)
- evidence seam: `research.e2e.mjs`, `did-settlement.e2e.mjs`, `sources.spec.mjs`, `gates.spec.mjs`
- not in scope: `DECISION.json` brief validation (`brief-core.mjs`), `decisions.mjs`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/gates/spec.md`
- discovery entry: `lib/research.mjs`, `lib/gates/{assessment,basis,panel}.mjs`
- earliest capture layer: `research.e2e.mjs`, `did-settlement.e2e.mjs`, `sources.spec.mjs`, `gates.spec.mjs`
