# Proposal: read-result-and-catch-linter

## Why

Across the 42 post-single-owner defects (`BUG-184..225`), 7 stemmed directly from silent error collapse — swallowing `GrammarError`, `SyntaxError`, `EACCES`, or top-level `null` JSON inside broad `catch` blocks and treating all failure modes identically as "missing". On HEAD `8ea6188c`, 110 product modules still contain 45 unguarded `catch` blocks returning `null`/`false`/`[]`/`{}` without checking `error.code` or `GrammarError` (notably `caseFiles.stat` in `packages/bizsim-pack/src/lib/read.mjs`), plus 8 raw `JSON.parse(...).prop` property dereferences that crash with bare `TypeError` when a file parses to JSON `null`.

Card: [`2026-11-23-result-types-strict-null-and-reachability`](../../../_backlog/issues/2026-11-23-result-types-strict-null-and-reachability.md).

## 可观察断言

- 入口: `packages/bizsim-pack/src/lib/read.mjs` (`caseFiles.stat`, `readTextResult`, `readJsonObject`), `bsim check` / cockpit / HITL callers, and `pnpm verify` (`document-only`).
- 看到: `readTextResult` and `readJsonObject` return discriminated `ReadResult` objects (`ok | absent | escaped | corrupt | unreadable`), `caseFiles.stat` returns `null` only on `ENOENT` and propagates `GrammarError` (`G17`/`G18`), bare `JSON.parse(...).prop` top-level dereferences are eliminated, and `document-only` enforces `no-silent-error-collapse` and `no-unchecked-json-deref` across all product files with `0` unreasoned violations.
- 反例: reading through a symlinked `FINAL.md`/`BASIS.md` via `caseFiles.stat`, dereferencing JSON `null` in `final.mjs`/`pack.mjs`/`process.mjs`/`projection.mjs`, or introducing an unguarded `catch { return null; }` / `JSON.parse(x).prop` without a reasoned `// bizsim-lint-allow` exemption fails the unit suites, `document-only`, and wiring mutants.

## What Changes

- `packages/bizsim-pack/src/lib/read.mjs`: export discriminated `ReadResult` helpers (`readTextResult`, `readJsonObject` rejecting `null`/array/non-object JSON) and fix `caseFiles.stat` so only `ENOENT` returns `null` while `GrammarError` (`G17`/`G18`) propagates.
- `packages/bizsim-pack/src/` and `packages/bizsim-pack/scripts/bsim/`: audit and close all 45 unguarded `catch -> null/false/[]/{}` blocks and 8 direct `JSON.parse(...).prop` dereferences (`cockpit/process.mjs`, `cockpit/projection.mjs`, `lib/gates/final.mjs`, `lib/pack.mjs`, `lib/init.mjs`, `hitl/`, `lib/publish.mjs`, `lib/trace.mjs`, etc.) by routing optional/JSON reads through `ReadResult`/`readJsonObject` or explicit `error?.code` inspection (or reasoned `bizsim-lint-allow` only for genuine best-effort cleanup).
- `checks/gates/document-only.mjs`: add AST rules `no-silent-error-collapse` and `no-unchecked-json-deref` honoring line-level reasoned `// bizsim-lint-allow <rule>: <reason>` exemptions and stale/missing-reason checks.
- `tests/checks/gates/document-only.test.mjs`, a new read-result spec under `tests/lib/method/`, and `checks/mutants/run.mjs`: add red-before-fix tests and wiring mutants covering `caseFiles.stat` `G18` propagation, `readJsonObject`, and both new linter rules.
- 明确不做：enabling `strictNullChecks` ratchet or `@typedef` branded path types (Change 2/3 `strict-null-brand-ratchet`), building cross-consumer reachability / legacy-home fixtures (Change 3/3 `reachability-and-dirty-home`), or adopting Zod/Ajv.

## Capabilities

### New Capabilities

- none: `run-protocol` and `run-gates` already own read/containment contracts and repository AST linter enforcement.

### Modified Capabilities

- `run-protocol`: case and JSON readers expose discriminated `ReadResult` statuses (`ok | absent | escaped | corrupt | unreadable`), propagate `GrammarError` (`G17`/`G18`) out of `caseFiles.stat`, and avoid unsafe top-level `JSON.parse(...).prop` dereferences.
- `run-gates`: `document-only` AST linter enforces `no-silent-error-collapse` and `no-unchecked-json-deref` across product files with reasoned line-level exemption validation.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/{read,check,init,navigation,pack,present-receipt,publish,state,trace,workspace,case-create,case-ops,gates/final}.mjs`, `packages/bizsim-pack/src/{hitl/answers,hitl/egress,host/session-link,host/workspace,cockpit/cases,cockpit/process,cockpit/projection,cockpit/routes,client/surfaces/actions}.mjs`, `packages/bizsim-pack/src/client/client.js`, `packages/bizsim-pack/scripts/bsim/{env,commands/doctor}.mjs`, `checks/gates/document-only.mjs`, `tests/lib/method/read.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut).
- Compatibility: valid missing files (`ENOENT`) keep returning `null` or `absent` as expected; corrupt JSON, non-object JSON (`null`/`[]`), and symlink/containment escapes (`G17`/`G18`) fail explicitly or report structured errors instead of masquerading as missing.
- Acceptance: AC1, AC2, AC3, and Change 1/3 portion of AC7 from `2026-11-23-result-types-strict-null-and-reachability`.

## Decomposition

- source_issue: `2026-11-23-result-types-strict-null-and-reachability`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: Change 1/3 establishes `ReadResult`/`readJsonObject` and AST enforcement (`no-silent-error-collapse`, `no-unchecked-json-deref`); Change 2/3 layers `strictNullChecks` ratchets and branded types cleanly on top; Change 3/3 adds `skip_specs: true` bidirectional reachability and legacy-home matrices.
- not_split_because: `ReadResult`/`readJsonObject`, the 45 broad-catch closures, the 8 bare JSON deref closures, and the two AST enforcement rules share one error-classification contract and must pass together under `pnpm verify`.
- landing_order: `read-result-and-catch-linter` (1/3) -> `strict-null-brand-ratchet` (2/3) -> `reachability-and-dirty-home` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/read.mjs` (and `checks/gates/document-only.mjs`)
- seam: gate
- bounded question: Does routing fallible/JSON reads through discriminated `ReadResult`/`readJsonObject` and closing unguarded catch/JSON-deref sites under two AST rules stop symlink escapes and JSON corruption from silently collapsing into absent?
- adjacent contracts: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `checks/mutants/run.mjs`.
- evidence seam: `pnpm verify`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs`.
- not in scope: `STRICT_FILES` `strictNullChecks` ratchet (2/3), bidirectional reachability / `legacy-homes` fixtures (3/3).
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/read.mjs` + `checks/gates/document-only.mjs`
- discovery entry: `caseFiles.stat`, `readTextResult`, `readJsonObject`, and `document-only` gate
- earliest capture layer: `document-only` static AST rules before commit
