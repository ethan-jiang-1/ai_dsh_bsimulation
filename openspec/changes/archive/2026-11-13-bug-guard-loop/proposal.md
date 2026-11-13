# Proposal: bug-guard-loop

## Why

A bug fix proves the hole is plugged; it does not add discrimination. The 26
bug cards opened on 2026-11-12/13 have `## 根因` and `## 修好判据`, but none asks
"which check should have been red?" — so three surfaces recurred within 8–9 days
(doctor skill-root, `init` validating after it wrote, the coverage gate's scope).
The research's conclusion was that a reminder is read and forgotten; only a
space in the template plus a gate makes "not answering" cost something.

## 可观察断言

- 入口: a P1 bug card opened from 2026-11-13 moves to `修就绪` / `已落修` and
  `pnpm openspec:check` runs.
- 看到: a card without `## 本该红的检查` fails with `missing 本该红的检查`; a
  fixed card without `- 永久回归: <file> :: <title>` fails; a line that points at
  a missing file or a title the file does not contain fails; a complete card
  passes. Cards opened before 2026-11-13 are not re-graded.
- 反例: create a temp P1 card with `status: 修就绪` and no section; `checkCardShape`
  reports both the missing section and the empty content. Add the section and the
  test passes; point the permanent line at tests/gone.spec.mjs and it reports
  `does not exist`.

## What Changes

- `checks/backlog/templates/bug.md`: add `## 本该红的检查` and a
  `- 永久回归: <file> :: <title>` line in `## 修好判据`.
- `checks/gates/openspec.mjs`: cards opened from `2026-11-13` must have the
  section; P0/P1 need its content at `修就绪`/`已落修`; `已落修` needs the
  permanent-regression line, validated against the file and the test title
  (`direct: <reason>` is the declared escape).
- `tests/checks/openspec-flow.test.mjs`: the missing-section red, the complete
  card green, the missing file/title red, `direct:` with and without a reason,
  and the pre-date exemption.
- `_backlog/AGENTS.md`: one line in the Guards section.
- 明确不做：no backfill of the 36 archived cards; no full P2 enforcement; no new
  regression for the three recurrences (they already have one, cited below).

## Capabilities

### New Capabilities

- none: the change shapes the intent ledger; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/backlog/templates/bug.md`, `checks/gates/openspec.mjs`,
  `tests/checks/openspec-flow.test.mjs`, `_backlog/AGENTS.md`.
- Compatibility: only P0/P1 cards opened from 2026-11-13; archived cards and old
  history are untouched. The three regressions that already exist are cited, not
  duplicated:
  - doctor: `tests/cli/setup.e2e.mjs` (`FAIL skill-root`, `no preset role`);
  - init: `tests/cli/case-creation.e2e.mjs :: init refuses an invalid question before creating a run set`;
  - coverage: `tests/lib/gates/posture.spec.mjs`.
- Acceptance: the three test cases above and the full suite.

## Decomposition

- source_issue: `2026-11-13-bug-guard-loop`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the template, the gate, its negatives, and the manual line are
  one contract; a template without a gate is prose, a gate without a template
  surprises the next card.
- not_split_because: the question and the cost of not answering must land
  together, or the field becomes an essay prompt.
- landing_order: `bug-guard-loop`

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: does every new P0/P1 bug card name the check that should
  have been red, and does its fix name a regression that exists?
- adjacent contracts: the bug template; `_backlog/AGENTS.md`; the card lifecycle.
- evidence seam: `tests/checks/openspec-flow.test.mjs`.
- not in scope: backfilling history; P2 enforcement; new tests for the three
  recurrences.
- triggered policies: none: process/tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: `pnpm openspec:check` on a bug card
- earliest capture layer: `checkCardShape` (pure, temp fixtures)
