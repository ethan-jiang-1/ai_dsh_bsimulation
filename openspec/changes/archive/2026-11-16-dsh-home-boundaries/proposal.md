# Proposal: dsh-home-boundaries

## Why

Two home-boundary holes remain after BUG-078:

- with `DSH_HOME` set to a custom home, `dshHomeRoots()` returns exactly one
  root, so the default `~/.dsh` is no longer protected; `bsim init --workspace
  "$HOME/.dsh"` writes a case there ([`BUG-084`](../../../_backlog/bugs/BUG-084-configured-home-leaves-global-unprotected.md));
- `isGlobalHome` compares canonical paths for equality, so
  `bsim setup --home "$HOME/.dsh/nested"` writes a DSH home inside the global
  home without `--allow-global`
  ([`BUG-093`](../../../_backlog/bugs/BUG-093-nested-home-inside-global.md)).

Both are one home-ownership contract: the DSH-owned home set is the configured
home **plus** the default `~/.dsh`, and a home inside `~/.dsh` is global. One
predicate is too narrow (either/or roots) and the other uses equality instead of
containment.

## 可观察断言

- 入口: `bsim init`/`bsim setup` with a configured `DSH_HOME` and `$HOME/.dsh` as the workspace; and `bsim setup --home "$HOME/.dsh/nested"`.
- 看到: both refuse before writing and name the default/global home; a workspace under the custom home or under the OS home outside any `.dsh` still works; `--allow-global` on the exact `~/.dsh` still allows.
- 反例: return only the configured root from `dshHomeRoots()`, or compare `isGlobalHome` by equality; the new init/setup cases go red.

## What Changes

- `dshHomeRoots()` returns every DSH-owned home: the configured home and the
  default `~/.dsh`, deduplicated. `portableCaseText` keeps using the
  explicit-only `dshHome()` so trace output is unchanged.
- `isGlobalHome()` uses canonical containment, so the exact global home and any
  descendant are global; `--allow-global` still gates the exact home.
- `assertCaseRoot`, `protectedCaseRoots`, and `workspace.mjs`'s
  `refuseProtected` consume the full root set; setup for a configured home also
  refuses a workspace at the default global home.
- 明确不做：changing the home precedence, `portableCaseText`, the pack guard, or
  the setup preflight checks (BUG-085/086).

## Capabilities

### New Capabilities

- none: `deployment` owns home resolution and case placement.

### Modified Capabilities

- `deployment`: every DSH-owned home is a protected root, and a descendant of
  `~/.dsh` is the global home.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/cli/uninstall.e2e.mjs`, `tests/cli/env.spec.mjs`.
- Compatibility: explicit-home refusal, the unset fallback, OS-home projects
  outside `.dsh`, and `portableCaseText` keep their behavior; `clean`/`uninstall`
  inherit the containment check through `isGlobalHome`.
- Acceptance: the new init/setup cases are red first; `pnpm test`,
  `pnpm verify:fast`, and `prove-red` for BUG-084 and BUG-093.

## Decomposition

- source_issue: `BUG-084-configured-home-leaves-global-unprotected`
- change_count: 1
- this_change: none
- carried_issues: `BUG-093-nested-home-inside-global`
- why_this_many: one home-ownership rule: every DSH home is a root and containment decides membership.
- not_split_because: the configured/default root set and the exact/descendant predicate are two halves of the same boundary.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `dshHomeRoots` in `packages/bizsim-pack/src/lib/paths.mjs` and `isGlobalHome` in `packages/bizsim-pack/scripts/bsim/env.mjs`
- seam: state
- bounded question: Which homes are DSH-owned when one is configured, and is a descendant of the global home global?
- adjacent contracts: `portableCaseText`, `--allow-global`, the workspace guard.
- evidence seam: init/setup with a fake `HOME`, a configured home, and a nested home.
- not in scope: setup preflight contents, the pack guard, home precedence.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `dshHomeRoots` in `paths.mjs`; `isGlobalHome` in `env.mjs`
- discovery entry: `bsim init --workspace <dir>` and `bsim setup --home <dir>`
- earliest capture layer: the workspace/case-root guard and the setup global-home check
