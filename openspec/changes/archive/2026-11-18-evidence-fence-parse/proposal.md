# Proposal: evidence-fence-parse

## Why

`pnpm backlog:prove-red` reads a card's reverse patch from the ```diff block under
`## 红绿证据`. The parser (`tools/backlog/card.mjs::redGreenEvidence`) finds the block
with a non-anchored, non-greedy regex `/```diff\r?\n([\s\S]*?)```/`, so the closing
fence is *any* three backticks — including the ones inside a patch line that quotes a
code block, such as ` ```sh` or `-```sh`.

A fix that edits a fenced code block therefore cannot be proven: the patch truncates at
the first inner fence, and `git apply` reports `corrupt patch`. Measured on
`BUG-108` (the pack README's Install block): the card's reverse patch applies by hand
but `prove-red` fails with `corrupt patch at line 13`. The card tooling test set never
had a patch containing a fence line, so the sub-string close was never observed.

Card: [`BUG-116`](../../../_backlog/bugs/BUG-116-evidence-fence-truncation.md).

## 可观察断言

- 入口: `pnpm backlog:prove-red` on a card whose reverse patch contains a fenced line.
- 看到: the patch is read whole (through the card's own closing fence) and applies; the
  named test goes RED under it and GREEN without it.
- 反例: restore the sub-string close; the named regression (a patch with ` ```sh ` in
  its context) truncates and its `git apply` fails.

## What Changes

- `tools/backlog/card.mjs::redGreenEvidence`: the closing fence must be a line of its
  own (three backticks plus optional trailing whitespace), so a patch that quotes a
  fenced block stays intact; the `## 红绿证据` section boundary and the three fields are
  unchanged.
- One regression in `tests/checks/backlog/prove-red.test.mjs` that parses a patch with an
  inner ` ```sh ` line and applies it.
- 明确不做：changing the card template, the probe patch format, or `git apply`'s strictness.

## Capabilities

### New Capabilities

- none: card tooling; no product behavior changes.

### Modified Capabilities

- none: the evidence contract already says "the reverse patch is the fix"; this makes the
  reader implement it (`skip_specs`: tools and tests).

## Impact

- Owner files: `tools/backlog/card.mjs`, `tests/checks/backlog/prove-red.test.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every existing card's patch (no inner fence) parses identically; the
  three field extractions and the section boundary are unchanged.
- Acceptance: the named regression red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` for the card.

## Decomposition

- source_issue: `BUG-116-evidence-fence-truncation`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one parser rule in one owner.
- not_split_because: the fence close and the section boundary are one parse.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `redGreenEvidence` in `tools/backlog/card.mjs`
- seam: gate
- bounded question: Where does a card's evidence patch end when the patch itself quotes a code fence?
- adjacent contracts: the `## 红绿证据` section shape, `prove-red`'s patch application.
- evidence seam: `tests/checks/backlog/prove-red.test.mjs` with a fenced-line patch.
- not in scope: the card template, the patch format, or `git apply` flags.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `redGreenEvidence` in `tools/backlog/card.mjs`
- discovery entry: `pnpm backlog:prove-red` and `pnpm test:checks`
- earliest capture layer: the evidence block parser
