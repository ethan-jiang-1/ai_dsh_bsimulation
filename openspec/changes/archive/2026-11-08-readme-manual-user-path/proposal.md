# Proposal: readme-manual-user-path

## Why

The root README is 129 lines against a 130-line disclosure budget, but about
half of it is developer, agent, or evidence material, and its first ten lines
explain `distribution`, `pack`, `bundle`, and `profile` before saying what a
user gets. The generated install manual has twelve sections, yet §4.2 lists the
registry form first although npm publication is pending, §4.4 lists the market
before the first launch, §6 starts with `--dump-config`, and §7 starts with the
patch layers. The only currently installable path — a local tarball through the
Plugins page or `dsh plugin add` — is buried between unavailable or optional
options. A user who already uses DSH but has never read this repository cannot
answer the seven questions in five minutes.

The trigger and acceptance history is the [issue](../../../../_backlog/issues/2026-11-08-user-facing-readme-and-install-guide.md).
The sibling Deep Research project closed the same problem on 2026-11-07; this
change applies only the transferable part to this repository.

## What Changes

- Root README becomes the product page: outcome, five-minute install, first
  simulation, artifact tree, troubleshooting, one developer routing line, and a
  compressed `## Status`. Install stays the three host commands; the local
  tarball is the only current path and is marked as such.
- The generated manual keeps its twelve headings (D95) and reorders content
  inside them: local tarball first, Plugins page second, registry and market
  marked "after publication", first-simulation steps in §五, visible install
  signs before `--dump-config` in §六, user settings before patch layers in §七,
  and the development evidence compressed in §十二.
- Both pages define `DSH_HOME` as `${DSH_HOME:-$HOME/.dsh}` before invoking the
  data CLI, so a clean shell does not expand it to `/profiles/...`.
- `docs/guides/66-standalone.md` puts the host three commands before the
  optional `bsim setup` block.
- A new documentation contract test asserts that root README code commands are a
  subset of the manual (with a non-empty assertion), the install triplet order,
  and the `## Status` anchor. `AGENTS.md` receives the new install anchor.
- A D113 line records the durable owner rule: the complete install contract is
  the generated manual; the shortest path is the root README; developer surface
  stays in the existing AGENTS, 60-dev-loop, and 00-index homes.
- Two real page screenshots (first screen and decision brief) go to
  `docs/assets/` with alt text and no token.
- 明确不做：no language switch, no new CONTRIBUTING, no pack README rewrite, no
  distribution spec delta, no runtime or behavior change, no new installer or
  launcher, and no new notes layer.

## Capabilities

### New Capabilities

- none: docs/tooling change (skip_specs)

### Modified Capabilities

- none: docs/tooling change (skip_specs)

## Impact

- Owner files: `README.md`, `checks/release/export-dist.mjs`,
  `_dist/安装手册.md`, `tests/checks/readme-manual-commands.test.mjs`,
  `AGENTS.md`, `docs/guides/66-standalone.md`,
  `docs/guides/68-distribution.md`, `docs/00-index.md`,
  `docs/decisions.md`, `docs/assets/readme-first-screen.png`, and
  `docs/assets/readme-decision-brief.png`.
- Compatibility: no product or runtime behavior changes; the manual headings,
  facts rows, and package facts stay compatible. Install remains the host's
  three commands. The old `README#install-dsh-plugins-page-or-dsh-plugin`
  anchor changes, so `AGENTS.md` is updated in the same diff; no external
  bookmark is known.
- Acceptance: `pnpm verify`, `pnpm test`, and `pnpm openspec:check` green; the
  new command-subset test red first and green after; a cold-read proxy answers
  the seven questions and records gaps; a clean-shell check proves the
  `DSH_HOME` line resolves; screenshots exist without a token.

## Decomposition

- source_issue: `2026-11-08-user-facing-readme-and-install-guide`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the README, generated manual, command contract test, `DSH_HOME` line, and 66 install order must be reconciled in one diff; splitting them creates a transition where one page teaches an unavailable path.
- not_split_because: they are one user install/use surface, not independently observable behaviors; the pack README and a distribution spec delta are explicitly out of scope.
- landing_order: single

## Change Focus

- primary owner: the user install and use surface (root README plus generated manual)
- seam: distribution
- bounded question: which page teaches which install and use path, and which commands must agree across them?
- adjacent contracts: distribution spec, 65-release handoff, 66-standalone, 68-distribution, docs/00-index
- evidence seam: `tests/checks/readme-manual-commands.test.mjs`, `tests/checks/manual-shape.test.mjs`, `tests/checks/manual-facts.test.mjs`, `tests/checks/install-surface.test.mjs`, `tests/contracts/doc-contract.test.mjs`, `pnpm verify`, `pnpm test`
- not in scope: language switch, new CONTRIBUTING, pack README rewrite, distribution spec delta, runtime or behavior changes, screenshots beyond the two real page renders
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the generated manual for the complete install and usage contract; the root README for the shortest path
- discovery entry: README.md
- earliest capture layer: the generated manual template and the README command-subset test
