# Proposal: pack-output-containment

## Why

`bsim pack <case> --out <case>/state.json` overwrote the case's own state with the
rendered Markdown page: the command exited 0, `state.json` became `# 决策包 …`, and
the case was no longer readable by `bsim status` or `bsim check`
([BUG-215](../../../_backlog/bugs/BUG-215-pack-target-inside-case.md)). The
`decision-brief` requirement already states the contract — the command "SHALL write
only `--out` (or stdout) and SHALL NOT write the case" — but `pack.mjs` only
rejected a symlinked leaf. `exportCase` had the inside-case refusal; `pack`
re-implemented the output step and dropped the rule. Two writers, one rule, one
copy missing.

## 可观察断言

- 入口: `bsim pack <case> --out <case>/state.json` (and the same for any other case
  file, or a link that resolves into the case).
- 看到: the command exits non-zero naming the target, nothing is written, and every
  case file is byte-identical; an ordinary path outside the case still writes.
- 反例: remove the `assertOutputOutsideCase` call in `pack.mjs`; the named
  regression `pack --out refuses a target inside the case` goes red and `state.json`
  becomes the Markdown page.

## What Changes

- One `assertOutputOutsideCase(caseDir, target)` in `lib/paths.mjs`: a target is
  refused when it is inside the case lexically *or* after canonicalization.
- `pack.mjs` and `exportCase` both call it; `exportCase`'s local `lexicalInside`
  comparison is deleted (the helper owns the rule).
- The `decision-brief` pack requirement gains a refusal requirement and scenarios.
- 明确不做：no new flag, no `--force` for the case target, no change to the
  rendered page, the stdout mode, `--json`, or `case-export`'s tar format.

## Capabilities

### New Capabilities

- none: `decision-brief` owns the pack command.

### Modified Capabilities

- `decision-brief`: a pack output inside the case is refused before any write.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/pack.mjs`,
  `packages/bizsim-pack/src/lib/paths.mjs`,
  `packages/bizsim-pack/src/lib/case-export.mjs`,
  `tests/cli/commands.spec.mjs`.
- Compatibility: an outside target and the stdout mode behave as before; export's
  inside-case and symlink-leaf refusals keep their existing messages, now including
  a link that resolves back into the case.
- Acceptance: the two named regressions red then green; export's existing
  inside-case and symlink cases stay green.

## Decomposition

- source_issue: `BUG-215-pack-target-inside-case`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract — a renderer's output is never its input case — in
  one guard shared by the two renderers.
- not_split_because: the pack fix and the export sweep are the same rule and one
  diff; splitting would leave two spellings of it.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/paths.mjs` (`assertOutputOutsideCase`), consumed by `pack.mjs`
  and `case-export.mjs`
- seam: state
- bounded question: may a renderer's `--out` write into the case it reads?
- adjacent contracts: the export target rule (same requirement family), the pack
  render (read-only), and the case write layer.
- evidence seam: the real `bsim pack` command.
- not in scope: the page content, `--json`, the tarball format, and a `--force`
  escape hatch.
- triggered policies: `CHARTER.md`, `docs/testing.md` (CLI command-surface evidence).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/paths.mjs` (`assertOutputOutsideCase`)
- discovery entry: `bsim pack`
- earliest capture layer: the output writer, before `mkdir`/`writeFile`
