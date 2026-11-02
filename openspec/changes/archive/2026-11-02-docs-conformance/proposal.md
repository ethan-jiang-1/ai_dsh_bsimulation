# Proposal: docs-conformance

## Why

After the contract and the lifecycle change, the words are aligned but the facts
are not. The same fact still lives in up to five carriers with different
wording: the install triplet (5), the profile name (16), the port (9), the engine
range (8), the run path (24), the uninstall order (7). Eight live docs still say
the `workspace/` → `scaffold/` rename is pending when it is done. The manual is a
260-line template literal whose only gated facts are four rows, and it points at
a `market-index.json` that does not exist. Six live docs cite an archived card or
research note as authority. The archive is 53k lines against 7.7k live lines, and
~87% of it is pure history.

## What Changes

- One home per fact: 68 owns the distribution/lifecycle statements and the
  generated manual; README and pack README keep a short pointer, not a second
  copy. The install triplet, the data CLI path, the uninstall order and the
  baseline are rendered from one fact module.
- Drift retirement: the engine ceiling (2 sites), `private` (1), the `workspace/`
  rename (11 sites), "13 gates" (1), the uninstall row count (2), the first-use
  workspace (2), the T-006/D20 residue (2), the `CHARTER` second-entry owner, and
  the baseline statement (rc.3 reference, rc.2 pin).
- Data card: 67 has no data taxonomy; 80 is the only card; `CONTEXT` and
  `00-index` point at it.
- History: keep `STATUS.md`/`INDEX.md`, the 13 load-bearing changes, the 33
  cited backlog files and the research title pages; remove the uncited issue,
  bug and research bodies; fix the six archive-as-authority citations; correct
  the research index count; fix the retired FAQ path.
- Gates: a manual-shape check (ten sections), a data-card column check (ten
  fields), an install-surface check (no `.bin/bsim`, no dead index step), and an
  archive-citation check (a live page may cite a decision or a current spec, not
  an archived card as the reason).
- 明确不做：不改 run-protocol 行为；不新增 capability；不升级 vendor；不删除
  `docs/decisions.md` 的既有条目、`STATUS.md`/`INDEX.md` 或 load-bearing 记录。

## Capabilities

### New Capabilities

- none: docs/tooling change (skip_specs)

### Modified Capabilities

- none: docs/tooling change (skip_specs)

## Impact

- Owner files: `docs/design/80-case-data.md`, `docs/design/10-architecture.md`,
  `docs/design/50-run-state.md`, `docs/guides/61/62/65/66/67/68`,
  `docs/CONTEXT.md`, `CONTEXT-MAP.md`, `docs/00-index.md`, `docs/evaluation.md`,
  `README.md`, `packages/bizsim-pack/README.md`,
  `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`,
  `checks/release/export-dist.mjs`, `checks/release/manual-facts.mjs`,
  `_backlog/triggers.md`, `_backlog/_archive/**`, `openspec/changes/archive/STATUS.md`,
  `checks/gates/docs-links.mjs`, `checks/terms.mjs`, `docs/spec-trace.md`.
- Compatibility: a reader who bookmarked an archived issue loses the body (the
  card id and its decision remain in git and in `docs/decisions.md`); a document
  that cited that issue now cites the decision. No runtime behavior changes.
- Acceptance: `pnpm verify` and `pnpm test` green; the data card has ten columns
  and no retired taxonomy; the generated manual has the ten sections and no
  `.bin/bsim` or dangling index step; the archive count drops by the uncited
  majority with STATUS/INDEX still resolving; a live citation of an archived
  card fails the new check.

## Decomposition

- source_issue: `2026-11-02-distribution-conformance`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: three review boundaries — contract/vocabulary, lifecycle ownership, docs/history.
- not_split_because: the drift facts and the history citations are the same review pass over the same live carriers; splitting them would scan the corpus twice.
- landing_order: 1/3 → 2/3 → 3/3

## Change Focus

- primary owner: documentation and history consistency
- seam: distribution
- bounded question: which copy of a fact survives, and which history is still cited as authority?
- adjacent contracts: distribution, deployment, run-protocol
- evidence seam: `pnpm verify` (`terms`, `docs-links`, `hygiene`, `openspec`) + `tests/contracts/doc-contract.test.mjs` + `tests/checks/manual-facts.test.mjs`
- not in scope: runtime behavior, spec semantics, vendor pin, npm publish
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the data card (80), 68, and the generated manual
- discovery entry: `docs/00-index.md`
- earliest capture layer: the fact module and the doc-shape tests
