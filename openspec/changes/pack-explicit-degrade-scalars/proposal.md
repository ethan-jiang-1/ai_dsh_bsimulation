# Proposal: pack-explicit-degrade-scalars

## Why

`bsim pack` promises one page that degrades explicitly when the brief is incomplete or gate-rejected. Two defects broke that: `renderDecisionPack` kept only the validation errors matching `/single line/` and reported `degraded: false` for an empty, enum-invalid, or placeholder brief (BUG-742), and a rendered scalar kept a leading Markdown block marker, so a case value like `- Injected` or `# Injected` injected a bullet or heading into the page.

## 可观察断言

- 入口: `bsim pack <run>` / `bsim pack <run> --json` on a case whose `assessment/DECISION.json` is `{}`, carries an illegal enum, or a `TBD` placeholder.
- 看到: `degraded: true` with the validation errors named, the page still renders, and no scalar value starts a heading, quote, or bullet; a legal value that merely begins with a comparison sign (`>50%`) is unchanged.
- 反例: restoring the `single line` filter reports a clean page for an empty brief, and restoring the fold-without-strip keeps `- Injected`.

## What Changes

- `renderDecisionPack` degrades on every `validateBrief` error and carries those errors rather than the `single line` subset.
- `scalar()` folds line breaks and strips leading block syntax (`#`, `> `, `-`/`*`/`+`, ordered-list, fence) after a whitespace boundary, so `>50%` and `-10%` stay literal.
- The pack fixture now authors a gate-valid brief, and the tests that mutate it assert the honest `degraded: true`.
- 明确不做: no change to the page's blocks, the copy table, or the appendices; no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack.ts`, `tests/lib/delivery/pack.e2e.ts`
- Compatibility: a valid brief still renders `degraded: false`; appendices that are missing or malformed still degrade only their row; the CLI's exit codes are unchanged.
- Acceptance: `tests/lib/delivery/pack.e2e.ts` (the named regression and the corrected fixtures), the delivery/contract suites, `pnpm backlog:prove-red BUG-742`.

## Decomposition

- source_issue: `BUG-742-bsim-pack-silently-hides-brief-errors-and-leaves-block-markers`
- change_count: 1
- this_change: `pack-explicit-degrade-scalars`
- carried_issues: none
- why_this_many: one contract (the page degrades explicitly and a scalar cannot inject structure) and one owner (`pack.ts`).
- not_split_because: both defects are the page's honesty; one renderer decides it.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack.ts`
- seam: ui
- bounded question: does the pack tell the truth about an invalid brief, and can a scalar inject page structure?
- adjacent contracts: `artifacts/decision-brief` degrade + rendering rules
- evidence seam: `renderDecisionPack` over real briefs (`tests/lib/delivery/pack.e2e.ts`)
- not in scope: the brief schema, the appendices' content, the CLI flags
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/pack.ts`
- discovery entry: `bsim pack`
- earliest capture layer: renderer (`tests/lib/delivery/pack.e2e.ts`)
