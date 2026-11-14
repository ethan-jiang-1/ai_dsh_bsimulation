---
status: 已结
opened: 2026-11-14
type: Task
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Process contract reviewed: redGreenErrors gate + prove-red check run in tests (RED in a throwaway worktree, GREEN clean); full test/check lanes and verify:fast pass.
---

# Issue: Bug fixes require reproducible red→green evidence

## 问题与期望结果

A bug can move `修就绪 → 已落修 → 已修` with no system change, with a test that
already passes on the broken tree, or with a single “先红后绿” sentence. It can
also bypass OpenSpec entirely through `fix: direct`. Every bug fix must land
through a fix change; one change may carry several bugs whose root cause or
problem domain is the same. The bug
gate only checks that a `- 永久回归:` line exists for P0/P1 and that its title
appears in a test file; P2 has no such requirement, and no state requires a red
run to be shown. A batch of 23 exploratory bugs was closed this way in one wave;
most regressions did run red first, but three were written after the fix, and
the evidence lines were batch-filled with the same claim. The desired outcome is
one contract: **a fix is a reproducible red→green, not a status transition.**

## 当前情况

- `checks/backlog/move.mjs` `guardBugLanded` only requires `fix` non-none.
- `checks/gates/openspec.mjs` requires `- 永久回归: <file> :: <title>` only for
  P0/P1, and only checks that the title string exists.
- `## 本该红的检查` asks which check should have been red; it does not require
  the check to be red now or to be reproducible.
- `checks/quality/coverage-baseline.json`/`landingEvidenceErrors` already stop a
  bookkeeping-only issue landing (system path + collected evidence). The bug
  side has no equivalent.
- The repository already has mutation practice (`runtime/tmp/explore/mutant-tree`,
  the `bug-guard-loop` change); it is not a gate.

## 未决问题

- none: the enforcement level was decided as B (shape gate + `backlog:prove-red`).

## 下一步

- One `skip_specs` change: template + parser + move/gate guards + the
  `backlog:prove-red` command + docs; then archive this card with it.

## 方案与取舍

- **B (chosen): shape gate + a re-runnable mutation command.** The card records
  `先红`/`后绿` and a reverse patch; `pnpm backlog:prove-red <card>` applies the
  patch in a throwaway worktree, runs the named regression, requires RED, then
  runs it on the clean tree and requires GREEN. The gate requires the section,
  the fields, the patch, a permanent-regression line for every severity, and a
  system path in `修复关联`; the reviewer must run `prove-red` and record it.
- **A (lost): shape gate + reviewer re-runs by hand.** Cheaper, but the exact
  failure here was a reviewer/agent claiming a run; no command means no
  reproducible check.
- **C (lost): B in two changes.** Leaves a window where the old loophole stays;
  the tooling is small enough for one change.
- **Keep `fix: direct` (lost):** it is the bypass that let a batch of cards move
  without any OpenSpec carrier. Test/tooling-only bug fixes use a `skip_specs`
  change instead.
- 明确不做：re-grading archived cards; a signed provenance system; changing
  product behavior or any `openspec/specs/` capability.

## 验收标准

- `pnpm backlog:prove-red <card>` on a landed bug prints `RED` for the patched
  tree and `GREEN` for the clean tree; a card with no patch or no regression
  test fails before moving anything.
- `已落修` refuses `fix: direct`; a bug names a fix change. Two bugs with the
  same root cause/domain can name one change, the second as `--carried`.
- `backlog:move <bug> --status 已落修` refuses a card without `## 红绿证据`
  (fields + `diff` block), a `- 永久回归:` line, and a system path in
  `## 修复关联`.
- `pnpm openspec:check`/`pnpm verify:fast` fail the same card in the repo gate.
- The bug template ships the section; root `AGENTS.md`, `_backlog/AGENTS.md`,
  `CHARTER.md`, and `docs/testing.md` state the invariant and the command.
- Existing archived cards are history and are not re-graded.

## Change map

- change_count: 1
- changes: `2026-11-14-bug-red-green-evidence`
- carried_by: none
- why_this_many: one process contract with one detector and one command.
- not_split_because: the gate, the template, and the command must land together;
  a gate without the command is only prose.
- landing_order: 1/1

## 落地关联

- change: `2026-11-14-bug-red-green-evidence` (archived 2026-11-14)
