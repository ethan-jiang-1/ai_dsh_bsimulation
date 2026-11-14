# Proposal: bug-red-green-evidence

## Why

A bug can be closed with no system change: `已落修` only requires `fix` non-none,
and the card gate checks a `- 永久回归:` string (P0/P1 only, title presence). A
test that already passes on the broken tree, or a single “先红后绿” sentence, is
accepted. The 2026-11-14 exploratory wave exposed this: 23 cards moved
`修就绪 → 已落修 → 已修`; most regressions did run red first, but three were
written after the fix, and the evidence lines were batch-filled with one claim.
Intent:
[`2026-11-14-bug-fix-red-green-evidence`](../../../../_backlog/issues/2026-11-14-bug-fix-red-green-evidence.md).

## 可观察断言

- 入口: `pnpm backlog:prove-red <bug-card>` and `pnpm backlog:move <bug-card> --status 已落修`.
- 看到: `prove-red` prints `RED` with the reverse patch applied and `GREEN` on the clean tree; the move refuses a card without `## 红绿证据`.
- 反例: remove the `redGreenErrors` call from `guardBugLanded`, or delete the `git apply` step from `prove-red`; the new check tests go red.

## What Changes

- The bug template gains `## 红绿证据` with `先红`, `后绿`, `变异`, and a fenced
  reverse `diff`.
- `pnpm backlog:prove-red <card>` applies the recorded reverse patch in a
  throwaway worktree, runs the card's `- 永久回归: <file> :: <title>` test,
  requires it to fail, then runs the same test on the clean tree and requires it
  to pass.
- `backlog:move --status 已落修` and `pnpm openspec:check` require the evidence
  section, a permanent-regression line for **every** severity, and a system path
  in `## 修复关联`; a card-only or test-only green claim is not enough.
- `已修` review requires the reviewer to run `prove-red` and record `RED`/`GREEN`.
- `fix: direct` is retired: every bug names a fix change. One change may carry
  several bugs with the same root cause/domain (`--carried`); each bug keeps its
  own red→green evidence, and the change is archived with the primary card before
  the carried cards close.
- Root `AGENTS.md`, `_backlog/AGENTS.md`, and `docs/testing.md`
  state the invariant and the command.
- 明确不做：re-grading archived cards; signed provenance; changing product
  behavior or any `openspec/specs/` capability; making `prove-red` mandatory
  inside the `move` command (it stays an explicit reviewer step so the move
  remains keyless and fast).

## Capabilities

### New Capabilities

- none: this is repository process/tooling, not product behavior.

### Modified Capabilities

- none: `skip_specs: true`; no observable product contract changes.

## Impact

- Owner files: `checks/backlog/templates/bug.md`, `checks/backlog/card.mjs`,
  `checks/backlog/move.mjs`, `checks/backlog/prove-red.mjs`,
  `checks/openspec/new-change.mjs`, `checks/gates/openspec.mjs`,
  `tests/checks/backlog-*.test.mjs`, `tests/checks/new-change.test.mjs`,
  `AGENTS.md`, `_backlog/AGENTS.md`, `openspec/AGENTS.md`,
  `_backlog/methods/issues-to-openspec.md`, `docs/testing.md`.
- Compatibility: cards opened before this change keep their section as history;
  only live `已落修`/`已修` transitions and new cards are gated.
- Acceptance: the new check tests, a manual `prove-red` on a real card, and
  `pnpm test`/`pnpm verify:fast`.

## Decomposition

- source_issue: `2026-11-14-bug-fix-red-green-evidence`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one process contract with one detector and one command.
- not_split_because: the gate, template, and command must land together; a gate
  without the command is only prose.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `_backlog` bug lifecycle + its checks
- seam: gate
- bounded question: What must a bug prove before it leaves `修就绪`?
- adjacent contracts: `checks/quality` landing evidence, `docs/testing.md`
  red-first rule, `bug-guard-loop`'s `## 本该红的检查`.
- evidence seam: check tests for the parser/guard/command; one real
  `prove-red` run on a landed card.
- not in scope: product behavior, archived-card rewriting, signed logs.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `redGreenErrors` in `checks/backlog/card.mjs`, enforced by
  `guardBugLanded` and `checks/gates/openspec.mjs`
- discovery entry: `pnpm backlog:move <bug> --status 已落修`
- earliest capture layer: the bug template / `backlog:new`
