# Proposal: observable-done

## Why

The shape check asks whether the sections exist and the fields are filled, not
whether anyone saw the change work. The 2026-11-13 experiment
(`_backlog/_archive/research/2026-11-13-why-bugs-escape/2026-11-13-schema-experiment.md`)
ran two fresh agents on the same task: both were honest, but the v1 record could
say `实际跑了什么: 无` and the v2 draft could say `证据坐标: Not collected` and
both pass a non-empty check. "Non-empty" is not the predicate; "collected" is.

## 可观察断言

- 入口: a change created by `pnpm openspec:new` — its `proposal.md` and `tasks.md`
- 看到: the proposal has `## 可观察断言` with `入口`/`看到`/`反例`, and the Delivery
  Record has `证据坐标`/`先红检查`; leaving any of them blank fails `pnpm openspec:check`
- 反例: remove `## 可观察断言` from a `x-schema-rev: 2` change, or write
  `Not collected` with every task checked; the two negative fixtures must go red

## What Changes

- `templates/proposal.md`: a `## 可观察断言` section (入口 / 看到 / 反例).
- `templates/tasks.md`: a fixed Sighting group (real entry + falsifier) and two
  Delivery Record fields (证据坐标 / 先红检查).
- `new-change.mjs`: a new change declares `x-schema-rev: 2`.
- `checkChangeShape`: for `x-schema-rev: 2`, the claim and the two proof fields are
  required; when every task is checked, `实际跑了什么` / `证据坐标` / `先红检查`
  may not start with `not collected`, `未采集`, `planned`, `not run`, `无`.
- 明确不做：does not re-grade v1 changes or the archive; no rename; no jsdom; no
  product code.

## Capabilities

### New Capabilities

- none: the change shapes the change artifact; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `openspec/schemas/bizsim/templates/proposal.md`,
  `openspec/schemas/bizsim/templates/tasks.md`, `checks/openspec/new-change.mjs`,
  `checks/gates/openspec.mjs`, `tests/checks/openspec-flow.test.mjs`,
  `openspec/AGENTS.md`.
- Compatibility: `x-schema-rev: 2` is the cutover; changes without it are judged by
  the old shape, so the archive and any in-flight v1 change stay green.
- Acceptance: the negative fixtures fail and name the field; the positive
  fixture passes; a v1 change still passes without the new section.

## Decomposition

- source_issue: `2026-11-13-observable-done`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one artifact shape — the template fields, the wrapper that marks
  the revision, and the check that reads them; one review.
- not_split_because: template, marker and check must land together or a new
  change is unreadable by the check (or the check fails every old change).
- landing_order: `observable-done`

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: can a change claim completion without naming where it was
  seen and what would go red?
- adjacent contracts: `openspec/AGENTS.md` lifecycle; the card's acceptance.
- evidence seam: `tests/checks/openspec-flow.test.mjs`
- not in scope: product behavior, client coverage, the bug-card rule.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: the `pnpm openspec:check` error line
- earliest capture layer: `checkChangeShape`
