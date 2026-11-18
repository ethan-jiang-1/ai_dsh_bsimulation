# Proposal: packed-doc-flag-paths

## Why

The packed-document rule (BUG-106/107) rejects a repository-only path in a shipped
Markdown document when it appears as a bare token, a link target, or inside a command
token whose boundary is whitespace, a bracket, or a quote:

```
`bsim pack --out=docs/x.md`     ← accepted: the boundary before docs/ is `=`
`bsim pack --out: docs/x.md`    ← accepted: the boundary is `:`
```

A flag assignment is a normal way for a CLI to carry a path, so a shipped README can tell
an installed reader to write into a checkout path that does not exist, and the artifact
gate stays green. Card: [`BUG-129`](../../../_backlog/bugs/BUG-129-artifact-packed-doc-flag.md).

## 可观察断言

- 入口: `pnpm verify` (`pack-artifact`) and `pnpm test:checks`.
- 看到: a packed document naming `docs/…` (or another repository root) after `=` or `:` in
  a backticked command is an error; a URL, a pack-relative token, and a ```diff block
  stay clean.
- 反例: restore the whitespace-only boundary class; the named regression goes red.

## What Changes

- `checks/release/artifact.mjs`: `REPO_ONLY_ANY`'s boundary class gains `=` and `:`, so a
  flag-shaped repository path is a claim like prose.
- One regression in `tests/checks/release/artifact-clean.test.mjs`.
- 明确不做：changing the repository-root list, the token grammar, the diff-fence rule, or
  the URL exemption.

## Capabilities

### New Capabilities

- none: it widens an existing predicate's boundary.

### Modified Capabilities

- none: the distribution requirement already says a packed document must not name the
  repository by a checkout path (`skip_specs`: gate predicate and test).

## Impact

- Owner files: `checks/release/artifact.mjs`, `tests/checks/release/artifact-clean.test.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every currently clean packed document stays clean (the new boundaries are
  flag syntax, and the two shipped documents are checked by `checkPackArtifact`); a URL
  after `=` is still skipped by the scheme check.
- Acceptance: the regression red before the change and green after; `pnpm test:checks`,
  `pnpm verify:fast`, `prove-red` for the card.

## Decomposition

- source_issue: `BUG-129-artifact-packed-doc-flag`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one boundary class in one predicate.
- not_split_because: the alternatives (a second tokenizer, a full shell parse) are unnecessary for flag syntax.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `REPO_ONLY_ANY` in `checks/release/artifact.mjs`
- seam: distribution
- bounded question: Which token boundaries still leave a repository path unclaimed?
- adjacent contracts: the packed-document rule, the diff-fence rule, the URL exemption.
- evidence seam: `artifactViolations` with a flag-shaped document.
- not in scope: the root list, the token grammar, or the URL exemption.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `REPO_ONLY_ANY` in `checks/release/artifact.mjs`
- discovery entry: `pnpm verify` (`pack-artifact`)
- earliest capture layer: the token boundary
