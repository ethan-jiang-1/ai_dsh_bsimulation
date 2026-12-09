# Proposal: docs-command-and-artifact-truth

## Why

The shipped manual prints an uninstall command the CLI rejects; the release doc
promises a CHANGELOG the tarball does not carry; two docs still claim there is no
`lib/` build while the artifact is a prebuilt bundle; the publish contract counts
25 hidden rows where the patch disables 28; the status section names 0.5.5 as the
last tagged release although 0.5.6 is tagged; the pack README's doctor check exits
1; the run book prints `bsim digest`/`bsim calc` without a run directory; the
release docs run bare `pnpm pack`; one README link is retired; the distribution
contract hides the one profile-patch write; and two pages name a "BizSim Cockpit"
label the client never renders. One family: **every printed command and value must
be executable or match the artifact.**

## 可观察断言

- 入口: the shipped `_dist/安装手册.md`, `README.md`, and `docs/distribution/*`.
- 看到: the manual's uninstall runs; the tarball file list names CHANGELOG; the
  artifact form is stated once and correctly; the row count matches the patch; the
  last tag is 0.5.6; the doctor check includes `--workspace`; digest/calc carry the
  run directory; pack runs from the pack directory; no dead link; the contract
  records the legacy-rows write; the install sign names the BizSim tab.
- 反例: revert the doc patch and `docs-truth.spec.ts` fails on every card.

## What Changes

- Correct the twelve statements above in the manual, README, release,
  pack-conformance, run-playbook, contract, and the pack README/package files.
- Add a `docs-truth` contract suite that reads the printed commands and values
  and fails when they drift from the tree.
- 明确不做：不改运行时行为，不改 `vendor/dsh/`，不重写与本组事实无关的文档叙述。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: the release/install carriers name the real artifact,
  row count, tag, and commands.

## Impact

- Owner files: `_dist/安装手册.md`, `README.md`,
  `docs/distribution/{contract,pack-conformance,release,run-playbook}.md`,
  `packages/bizsim-pack/README.md`, `packages/bizsim-pack/package.json`,
  `tests/contracts/docs-truth.spec.ts`, `checks/test/suite-census.json`.
- Compatibility: documentation and the tarball file list only; no runtime behavior.
- Acceptance: `pnpm openspec:check`, `pnpm test:spec`, `pnpm verify:fast`,
  `pnpm backlog:prove-red` per card.

## Decomposition

- source_issue: `BUG-675-manual-uninstall-command-requires-home`
- change_count: 1
- this_change: none
- carried_issues: `BUG-676-tarball-missing-changelog`,
  `BUG-677-pack-conformance-no-lib-claim`,
  `BUG-678-pack-readme-contradicts-lib-build`,
  `BUG-679-pack-conformance-hidden-row-count`,
  `BUG-680-readme-last-tagged-release-wrong`,
  `BUG-681-pack-readme-doctor-check-fails`,
  `BUG-682-run-playbook-digest-needs-run-dir`,
  `BUG-683-release-doc-pnpm-pack-root`,
  `BUG-684-pack-readme-dead-decisions-link`,
  `BUG-685-distribution-contract-hides-legacy-rows-write`,
  `BUG-686-readme-cockpit-label-not-rendered`
- why_this_many: one contract family — printed commands and values match the tree.
- not_split_because: a single docs-truth suite covers all twelve assertions and a
  per-item split would re-open the same carriers.
- landing_order: `docs-command-and-artifact-truth`

## Change Focus

- primary owner: `docs/distribution/`
- seam: distribution
- bounded question: Which printed commands/values disagree with the shipped tree,
  and can one suite keep them true?
- adjacent contracts: `docs/distribution/contract.md`, README install signs.
- evidence seam: `tests/contracts/docs-truth.spec.ts` (12 tests).
- not in scope: runtime behavior, the manual's prose outside these facts.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: documentation-only change; closeout review is recorded.

## Routing

- class: contract
- single home: `docs/distribution/`
- discovery entry: the printed commands in the manual / README / run book
- earliest capture layer: the docs-truth contract suite
