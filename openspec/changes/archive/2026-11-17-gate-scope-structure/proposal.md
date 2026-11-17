# Proposal: gate-scope-structure

## Why

Two repository gates decide what they judge with a hand-written path list, and both
lists were narrower than the class they claim to cover:

- `docs-links` scanned 18 named roots. `_dist/安装手册.md` (the one tracked handoff
  file, and the install entry a user reads) was not among them, so a dead path in the
  manual was invisible ([BUG-099](../../../_backlog/bugs/BUG-099-docs-links-install-manual.md)).
  The same omission hid `packages/bizsim-pack/CHANGELOG.md`: its 0.5.4 "Evidence" line
  still names a test at its old `tests/checks/` depth; it moved to
  `tests/checks/release/` ([BUG-102](../../../_backlog/bugs/BUG-102-changelog-dead-test-path.md)).
- `checks/gates/openspec.mjs` reconciled a `Delivery Record.影响面` against a hardcoded
  "core" set: `CHARTER.md`, `packages/bizsim-pack/src/`, `checks/gates/`, `tools/openspec/`,
  `tools/backlog/`, `checks/mutants/`. `checks/release/` (the release verdicts) and
  `tools/release/` (the acts that write the record) were outside it, so a change could
  omit a modified release gate or release act and still pass
  ([BUG-100](../../../_backlog/bugs/BUG-100-openspec-release-core-impact.md)).

Both symptoms are one scope rule broken the same way: a curated **inclusion** list that
must be edited by hand when the class grows, and silence when it is not. The two gates
guard different contracts (link resolvability; verdict/record reconciliation); what they
share is how membership is decided, and that is what this change replaces. The repository's own lesson is
the same one `surface` and `docs-links` already apply elsewhere: a detector that can
only see a list is a detector that drifts. The contract is stated by the gates
themselves — `docs-links` is "the link gate over live carriers", and `openspec`'s
reconciliation is "no omitted core files" — so the repair is to derive scope from the
class (fail-closed) instead of enumerating it (fail-open).

Cards: [`BUG-099`](../../../_backlog/bugs/BUG-099-docs-links-install-manual.md) (primary),
`BUG-100`, `BUG-102`.

## 可观察断言

- 入口: `pnpm verify` (`docs-links`, `openspec`) and `pnpm openspec:check`.
- 看到: a dead path in any live carrier — including `_dist/安装手册.md` and a new
  top-level Markdown tree — turns `docs-links` red; a `Delivery Record.影响面` that
  omits a modified `checks/release/` verdict or a `tools/release/` act turns the
  `openspec` gate red; the real tree stays green.
- 反例: restore either inclusion list; the named regression for that card goes red.

## What Changes

- `checks/gates/docs-links.mjs` discovers carriers by exclusion instead of inclusion:
  every Markdown file except the frozen layer, dot-directories, and the tool/state
  trees (`node_modules`, `vendor`, `runtime`, `runs`). A zero-carrier scan is an error,
  so the new rule cannot pass by finding nothing.
- `checks/gates/openspec.mjs` derives core impact from the maintenance faces instead of
  a path list: `CHARTER.md`, `packages/bizsim-pack/src/`, `checks/`, `tools/`. A new
  judge or operate subdirectory is core by default; the record can still narrow to a
  directory.
- `packages/bizsim-pack/CHANGELOG.md` names the current path of the test it cites.
- Tests: a dead path in the tracked install manual; a `Delivery Record` that omits a
  release gate/act; and a real-tree check that the pack CHANGELOG's test paths resolve.
- 明确不做：rewriting the CHANGELOG's history or its version facts; changing the
  `_dist` release checks (version/tarball/SHA-256/baseline); unifying `terms`'
  carrier list (it judges vocabulary, not paths — a different contract, left as a
  non-member in the design); changing the `影响面` directory-narrowing rule.

## Capabilities

### New Capabilities

- none: repository tooling; no product capability changes.

### Modified Capabilities

- none: the scope rule already exists in each gate's contract; this change applies it
  (`skip_specs`: gates, docs, tests, no `packages/bizsim-pack/src/` code).

## Impact

- Owner files: `checks/gates/docs-links.mjs`, `checks/gates/openspec.mjs`,
  `packages/bizsim-pack/CHANGELOG.md`, `tests/checks/gates/repo-gates.test.mjs`,
  `tests/checks/gates/openspec-flow.test.mjs`, `tests/contracts/doc-contract.spec.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every currently-scanned carrier keeps its verdict and the pack
  CHANGELOG's other facts are unchanged; carriers that were outside the old roots
  (the manual, the pack CHANGELOG, `presets/**/SKILL.md`, `_backlog/AGENTS.md`,
  `CLAUDE.md`) enter the scan and are green (measured: one dead path, now fixed).
  `checks/report/` and `checks/quality/` become core as part of the face (over-inclusion
  accepted), and a `Delivery Record` naming the whole `checks/` face is still rejected
  (narrow to a subdirectory, as for `packages/bizsim-pack/src/`).
- Acceptance: the three named regressions red before the change and green after;
  `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`, and `prove-red` per card.

## Decomposition

- source_issue: `BUG-099-docs-links-install-manual`
- change_count: 1
- this_change: none
- carried_issues: `BUG-100-openspec-release-core-impact`, `BUG-102-changelog-dead-test-path`
- why_this_many: one contract (a gate's scope is the class of live members, discovered by rule, not a hand-maintained list) with two gate owners plus the carrier it exposed; one landing.
- not_split_because: both lists are the same mechanism in two gates, and BUG-102 exists only because the carrier list omitted it; splitting would land the same rule twice.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: carrier discovery in `checks/gates/docs-links.mjs` and the core-impact predicate in `checks/gates/openspec.mjs`
- seam: gate
- bounded question: How does a gate decide which files it judges when the class of files can grow?
- adjacent contracts: the frozen-layer exemption, the `_dist` release checks, `terms`' live-carrier list, the `影响面` directory-narrowing rule.
- evidence seam: `tests/checks/gates/repo-gates.test.mjs` and `tests/checks/gates/openspec-flow.test.mjs` fixtures, plus the real-tree `tests/contracts/doc-contract.spec.mjs` changelog check.
- not in scope: rewriting history (frozen layer, changelog version facts), the `_dist` release gate predicates, unifying the `terms` carrier list, or adding a coverage gate.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the carrier exclusion set in `checks/gates/docs-links.mjs` and the face rule in `checks/gates/openspec.mjs`
- discovery entry: `pnpm verify` (`docs-links`, `openspec`) and `pnpm openspec:check`
- earliest capture layer: the gate's scope predicate
