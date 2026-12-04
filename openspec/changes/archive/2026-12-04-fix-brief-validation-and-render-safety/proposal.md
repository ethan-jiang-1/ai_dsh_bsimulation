# Proposal: fix-brief-validation-and-render-safety

<!-- If this change records a durable decision, add one row to docs/reference/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

## Why

Three gaps split `DECISION.json` validation (`packages/bizsim-pack/src/lib/brief-core.mjs`) and marked-region rendering (`packages/bizsim-pack/src/lib/brief-render.mjs`):
1. `validatePlaceholders` recursively checks every leaf string with `isPlaceholderText`, misclassifying the schema enum `instrument.validation.conditions[].status: "pending"` as a placeholder (`BUG-498`).
2. `checkScalarLines` only blocks CR/LF, allowing unescaped `<!--` / `-->` delimiters in brief scalars to corrupt `<!-- bizsim:brief:end -->` during `writeBrief`, while `writeBrief` does not re-verify region closure before committing (`BUG-507`).
3. `validateChange` coerces objects via `String(item[key])` (`{}` -> `"[object Object]"`), `validateAgainst` omits required-field validation inside object entries of `dissent`/`red_team`, and `validateProvenance` does not check `source_iteration`/`source_basis_digest` against run state (`BUG-508`).

## 可观察断言

- 入口: `validateBrief` / `writeBrief` / `bsim brief --write` / `bsim gate brief`
- 看到: `conditions[].status: "pending"` validates cleanly, scalar HTML comment delimiters (`<!--` / `-->`) are rejected before touching managed markdown regions, and object `change[].effect`, empty `{}` in `against`, and stale `provenance.source_iteration` fail `validateBrief` with named field paths.
- 反例: reverting the path guard on `conditions[].status`, HTML comment delimiter guard / `readRegion(replaced)` check, or `validateChange`/`validateAgainst`/`validateProvenance` guards causes the regression tests in `tests/lib/gates/brief.e2e.mjs` to fail RED.

## What Changes

- Exempt `instrument.validation.conditions[].status` (excluding literal `"status"`) from placeholder detection in `validatePlaceholders` while keeping `"pending"` banned in free-text fields (`BUG-498`).
- Reject `<!--` and `-->` in `checkScalarLines` and re-check `readRegion(replaced) !== null` inside `writeBrief` before atomic commit (`BUG-507`).
- Require non-empty string (`variable`/`unit`/`period`) or finite/text (`effect`) in `validateChange`, required `lens`/`claim|dissent` & `failure_mode|kill_criterion|criterion` fields in `validateAgainst`, and optional `state` freshness verification in `validateProvenance` passed from `writeBrief` and `brief-readiness` (`BUG-508`).
- 明确不做：不改变 legacy v1-v8 豁免语义，也不改变自由文本字段禁止 `"pending"` 占位词的门禁规则。

## Capabilities

### New Capabilities

- none: existing capability owns decision-brief validation and marked-region rendering.

### Modified Capabilities

- none: skip-specs bug-fix hardening structured condition status, HTML comment delimiters, and provenance freshness.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/brief-readiness.mjs`
- Compatibility: preserves legacy `against.dissent[].dissent` / `against.red_team[].criterion` and nullable `provenance.source_basis_digest` before basis freeze.
- Acceptance: `tests/lib/gates/brief.e2e.mjs`, brief/cockpit/delivery/defensive suites, `pnpm typecheck`, `pnpm verify:fast`, and `pnpm backlog:prove-red` pass.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-498-brief-core-rejects-condition-status-pending-as-placeholder`
- change_count: 1
- this_change: `fix-brief-validation-and-render-safety`
- carried_issues: `BUG-507-brief-render-html-comment-in-decision-json-bricks-final-and-assessment`, `BUG-508-brief-core-accepts-object-effect-empty-against-and-stale-iteration`
- why_this_many: single `artifacts/decision-brief` validation & marked-region rendering contract family centered in `brief-core.mjs` / `brief-render.mjs` / `brief-readiness.mjs`.
- not_split_because: all three bugs sit in `validateBrief` and `writeBrief`, sharing one schema/structural validator boundary and regression suite.
- landing_order: 1. `validateBrief` schema, placeholder & provenance checks; 2. `writeBrief` & `brief-readiness` wiring; 3. regression tests in `tests/lib/gates/brief.e2e.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-core.mjs`
- seam: gate
- bounded question: Does `DECISION.json` validation accept legal condition enums while rejecting HTML comment breakouts, non-scalar/empty struct rows, and stale `source_iteration` before managed markdown regions are rewritten?
- adjacent contracts: `artifacts/decision-brief::Brief rendering is deterministic, grammar-safe, and normalized`, `artifacts/decision-brief::The brief writer commits all documents or none`
- evidence seam: `validateBrief` / `writeBrief` / `briefStatus`
- not in scope: free-text placeholder lists (`document.mjs`) or decision-pack markdown folding (`pack.mjs`).
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/brief-core.mjs`
- discovery entry: `tests/lib/gates/brief.e2e.mjs`
- earliest capture layer: `.e2e.mjs` (`validateBrief` + `writeBrief`)
