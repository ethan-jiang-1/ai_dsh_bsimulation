# Proposal: proof-title-identity

## Why

`docs/spec-trace.md` proofs must name a test; the guard checks
`read(file).includes(testName)`. Replacing a proof's test name with `trace gate`
still passes because the string is a substring of several longer titles. A proof
can also be satisfied by a comment or by a different test whose title contains
the string. The trace table is the contract-to-evidence map, so a
wrong-but-substring proof hides an untested requirement.

Contract: "every proof names an existing test" means an exact test title;
`gate:` and `human:` are the only non-title forms.

Source card: [`BUG-090`](../../../_backlog/bugs/BUG-090-spec-trace-substring-proof.md).

## 可观察断言

- 入口: `pnpm openspec:check` and `node --test tests/contracts/spec-trace.spec.mjs` with a proof changed to `:: trace gate`.
- 看到: both report that the proof does not name an exact test title, with the requirement and file; the real title (including punctuation), `gate:`, and `human:` forms stay green.
- 反例: restore the substring `includes` check; the new proof-title test goes red with the doctored proof accepted.

## What Changes

- `checks/gates/openspec.mjs` gains `testTitles` (extract exact `test('...')`
  titles) and `proofTitleErrors` (resolve each trace row's file and require exact
  membership); `checkOpenSpec` calls it.
- `tests/contracts/spec-trace.spec.mjs` imports the shared checker for the real
  table and adds a temp-root `a proof must name a real test title` case covering
  a substring, a comment, an exact title, and the gate/human forms.
- `docs/spec-trace.md` states that a row names an exact `test('...')` title.
- 明确不做：changing requirements, proof rows, gate/human forms, test titles, or
  the run-protocol map.

## Capabilities

### New Capabilities

- none: a dev-gate fix; no product capability changes.

### Modified Capabilities

- none: the proof identity rule already exists; this makes the guard exact.

## Impact

- Owner files: `checks/gates/openspec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`.
- Compatibility: every current proof row uses an exact title and stays green;
  `gate:` and `human:` are unchanged.
- Acceptance: the new proof-title test is red under the substring check and
  green after; `pnpm openspec:check`, `pnpm test:spec`, and `prove-red` for
  BUG-090.

## Decomposition

- source_issue: `BUG-090-spec-trace-substring-proof`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one proof-identity predicate and one owner helper.
- not_split_because: the gate and the trace test must use the same exact-title check.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `proofTitleErrors` / `testTitles` in `checks/gates/openspec.mjs`
- seam: gate
- bounded question: Does a proof name an exact test title, not a substring or a comment?
- adjacent contracts: the helper fence, the run-protocol map, the trace table's requirement coverage.
- evidence seam: `tests/contracts/spec-trace.spec.mjs` temp-row cases plus the real table.
- not in scope: changing requirements, proof rows, test titles, or gate/human forms.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `proofTitleErrors` in `checks/gates/openspec.mjs`
- discovery entry: `pnpm openspec:check` / `node --test tests/contracts/spec-trace.spec.mjs`
- earliest capture layer: the OpenSpec gate and the trace test
