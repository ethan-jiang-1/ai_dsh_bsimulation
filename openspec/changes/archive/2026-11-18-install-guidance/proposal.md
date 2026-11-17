# Proposal: install-guidance

## Why

Two user-facing install surfaces lead with the development install:

- `packages/bizsim-pack/README.md`'s `## Install (DSH-native, three commands)` block
  starts with `source tools/dev/env.sh` and uses `pnpm dsh` for every step. That README
  ships in the tarball (npm always packs the pack's `README.md`); a user who installed
  `dsh` has no `tools/dev/env.sh`, and `pnpm dsh` is not their entry — the installed entry
  is `dsh --profile …`. The checkout-only qualifier comes *after* the command block.
- `bsim setup`'s removed-flag hints name only the development form: the `--link` row says
  "use `dsh plugin --profile <p> add link:<pack>` for a development profile" and never
  names the supported user install (a tarball or a registry spec). The real no-row error
  already names the Plugins page and `add <spec>`, so the defect is the hint, not that
  error.

Both are the same rule: **user-facing install guidance names the supported user install
first; a development install is labelled as development-only.** The pack README is a
published carrier; the CLI hint is the runtime's help surface.

Cards: [`BUG-108`](../../../_backlog/bugs/BUG-108-pack-readme-install-dev-commands.md)
(primary), [`BUG-115`](../../../_backlog/bugs/BUG-115-setup-dev-link-advice.md).

## 可观察断言

- 入口: `pnpm test:checks` (`install-literals`) and the two files as shipped.
- 看到: the pack README's Install section uses `dsh` and `dsh plugin --profile … add
  <tarball-or-registry>`; the checkout commands live in a separate `## Development`
  section that says "from this checkout". `bsim setup`'s `--link` hint names the user
  install and marks `link:` development-only.
- 反例: restore `source tools/dev/env.sh` inside the Install block, or the `link:`-only
  hint; the named regression goes red.

## What Changes

- `packages/bizsim-pack/README.md`: the Install block is user-first (`dsh …
  --from-default-profile web`, `dsh plugin --profile … add <spec>`, `dsh --profile …`); the
  checkout commands move to a `## Development` section labelled "from this checkout", and
  the repo-only manual reference becomes a repository URL.
- `scripts/bsim/commands/setup.mjs`: the removed-flag hints name the supported install and
  mark `link:` as a development checkout install; the no-row error keeps the Plugins page
  and `add <spec>` guidance.
- `checks/gates/release.mjs`: two pure predicates (`packInstallBlockProblems`,
  `setupHintProblems`) so the rule is testable without a tarball.
- Tests in `install-literals.test.mjs`: the two named regressions.
- 明确不做：changing `bsim setup`'s behavior (it still never installs), the release facts,
  or the manual `_dist/安装手册.md` (it already shows the user form).

## Capabilities

### New Capabilities

- none: documentation and a CLI message; the runtime behavior is unchanged.

### Modified Capabilities

- none: the install surface's wording becomes consistent with the supported lifecycle
  (`skip_specs`: README, CLI text, release predicates, tests).

## Impact

- Owner files: `packages/bizsim-pack/README.md`,
  `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `checks/gates/release.mjs`,
  `tests/checks/release/install-literals.test.mjs`, `checks/test/suite-census.json`, plus
  the release re-cut after the pack text changes.
- Compatibility: `bsim setup` behavior, `--json` output, the release facts, and the manual
  are unchanged; only the README install block and the CLI hint text change.
- Acceptance: the two regressions red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` per card.

## Decomposition

- source_issue: `BUG-108-pack-readme-install-dev-commands`
- change_count: 1
- this_change: none
- carried_issues: `BUG-115-setup-dev-link-advice`
- why_this_many: one rule (user-facing install guidance names the supported install; dev is labelled) in two user-facing surfaces.
- not_split_because: the README block and the CLI hint are the same sentence in two carriers; splitting would let one keep the dev-first form.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `packages/bizsim-pack/README.md` + `scripts/bsim/commands/setup.mjs`
- seam: distribution
- bounded question: What does a user-facing install instruction say when the product also has a development install?
- adjacent contracts: the published README carrier, `bsim setup`'s no-row error, the manual.
- evidence seam: `tests/checks/release/install-literals.test.mjs` over the two carriers.
- not in scope: changing setup's behavior, the release facts, or the manual.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the published pack README's install section and `setup.mjs`'s removed-flag hints
- discovery entry: `pnpm test:checks` (`install-literals`) and `bsim setup --link`
- earliest capture layer: the README install block and the CLI hint table
