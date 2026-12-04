# Proposal: fix-artifact-grammar-and-gate-fail-closed

## Why

Four grammar and fail-closed defects allowed malformed Markdown artifacts or gate inputs to either mis-parse or silently misreport errors: (1) `scanStructure` (`lib/document.mjs`) treated CommonMark inline triple-backtick spans like ```` ```foo``` ```` at column 0 as unclosed fenced blocks (BUG-494); (2) `compassErrors`/`compassValue` (`lib/gates/structure.mjs`) used LF-only matching and ignored missing `## Question` on CRLF `CURRENT.md` (BUG-495); (3) `planSubjects` (`lib/gates/plan.mjs`) swallowed `DECISIONS.md` `GrammarError` and misreported `'needs an active candidate'` (BUG-500); and (4) `checkDerivedV6` (`lib/gates/scenario.mjs`) crashed with `TypeError` when `model.derived` contained `null` or primitive elements (BUG-505).

## 可观察断言

- 入口: `parseDocument` (`lib/document.mjs`), `checkStructure` (`lib/gates/structure.mjs`), `checkPlan` (`lib/gates/plan.mjs`), `checkScenario` (`lib/gates/scenario.mjs`)
- 看到: 行首单行 ```` ```foo``` ```` 按正文处理不再误报 G4；CRLF 与删除 `## Question` 的 `CURRENT.md` 必报 `Question mismatch`；损坏的 `DECISIONS.md` 在 `checkPlan` 明确报出账本错误；`model.derived` 含非对象元素时 `checkScenario` 返回结构化错误 `derived[i] must be an object`。
- 反例: 若回退任一修复，`document.spec.mjs`、`artifact-gates.spec.mjs`、`candidate-plan.e2e.mjs`、`scenario.spec.mjs` 对应测试立即转红。

## What Changes

- Disallow backticks in backtick fence info strings in `scanStructure` (`lib/document.mjs`) per CommonMark.
- Normalize lines via `normalizeLines` and require `## Question` presence/parity in `compassErrors`/`compassValue` (`lib/gates/structure.mjs`).
- Propagate `comparisonSet` parse/grammar errors in `planSubjects` (`lib/gates/plan.mjs`) into `checkPlan` errors before active-candidate checks.
- Guard `model.derived` items with `isRecord` in `checkDerivedV6` (`lib/gates/scenario.mjs`).
- 明确不做：不改变多行围栏语法或 `~~~` 围栏语义；不改变 `basis`/`panel`/`assessment` 表格逻辑。

## Capabilities

### New Capabilities

- none: existing capability `run/gates` already owns Markdown artifact parsing and fail-closed gate diagnostics.

### Modified Capabilities

- none: skip-specs bug-fix hardening grammar and fail-closed gate diagnostics (`x-conforms-to: run/gates::Artifact grammar parses document structure fail-closed`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`
- Compatibility: backward-compatible for valid LF/CRLF Markdown artifacts; malformed `DECISIONS.md` and `model.derived` now produce explicit gate errors.
- Acceptance: `document.spec.mjs`, `grammar-corpus.spec.mjs`, `grammar-combinatorial.spec.mjs`, `artifact-gates.spec.mjs`, `candidate-plan.e2e.mjs`, `scenario.spec.mjs`, `gates.spec.mjs`, `defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x4.

## Decomposition

- source_issue: `BUG-494-document-inline-triple-backtick-span-triggers-unclosed-g4-fence`
- change_count: 1
- this_change: fix-artifact-grammar-and-gate-fail-closed
- carried_issues: `BUG-495-structure-gate-crlf-current-md-skips-question-mismatch`, `BUG-500-plan-gate-swallows-decisions-md-grammar-error`, `BUG-505-scenario-gate-crashes-on-null-derived-entry`
- why_this_many: All four share the `run/gates` fail-closed artifact parsing and gate validation contract across `lib/document.mjs` and `lib/gates/{structure,plan,scenario}.mjs`.
- not_split_because: They reinforce one cohesive grammar + fail-closed gate contract (`parseDocument` & per-gate fail-closed reporting).
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/{structure,plan,scenario}.mjs`
- seam: gate
- bounded question: Do Markdown scanning and structure/plan/scenario gates handle CommonMark inline backticks, CRLF line endings, corrupt ledgers, and non-object `derived` entries fail-closed?
- adjacent contracts: `normalizeLines` (`lib/document.mjs`), `isRecord` (`lib/value.mjs`)
- evidence seam: `document.spec.mjs`, `artifact-gates.spec.mjs`, `candidate-plan.e2e.mjs`, `scenario.spec.mjs`
- not in scope: `research.mjs`, `assessment.mjs`, `basis.mjs`, `panel.mjs`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/gates/spec.md`
- discovery entry: `lib/document.mjs` (`scanStructure`), `lib/gates/{structure,plan,scenario}.mjs`
- earliest capture layer: `document.spec.mjs`, `artifact-gates.spec.mjs`, `candidate-plan.e2e.mjs`, `scenario.spec.mjs`
