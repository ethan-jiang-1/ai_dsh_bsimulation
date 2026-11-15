# Proposal: default-home-containment

## Why

With `HOME` pointing at a temporary OS home, `$HOME/.dsh` present, and
`DSH_HOME` unset, `bsim init --workspace "$HOME/.dsh"` exits 0 and creates
`$HOME/.dsh/runs/case-...`. The same path passed as `DSH_HOME` exits 2 with
"inside the DSH home". `bsim setup` also accepts the default global home as a
workspace when its own `--home` is elsewhere.

Contract: `openspec/specs/deployment/spec.md` resolves the host home as
"explicit home, `BSIM_HOME`, `DSH_HOME`, then `~/.dsh`", and "A run bundle SHALL
live inside a user-owned workspace, outside the pack root and outside
`$DSH_HOME`." The default home is the resolved `$DSH_HOME` when neither
environment value is set, so it must be in the containment set.

Source card: [`BUG-078`](../../../_backlog/bugs/BUG-078-init-writes-default-global-home.md).

## 可观察断言

- 入口: `bsim init --workspace "$HOME/.dsh"` and `bsim setup --home H --workspace "$HOME/.dsh"` with `DSH_HOME`/`BSIM_HOME` unset.
- 看到: both refuse before writing, naming the resolved default home (`$HOME/.dsh`); a workspace under the same OS home but outside `.dsh` still initializes.
- 反例: make `dshHomeRoots()` return only the explicit environment home again; the init and setup cases for the default `.dsh` go red.

## What Changes

- `paths.mjs` gains one resolver for the homes that can hold DSH-owned data: the
  explicitly configured `BSIM_HOME`/`DSH_HOME`, otherwise `~/.dsh`. It is used
  by `protectedCaseRoots` / `assertCaseRoot` and by the workspace guard.
- `workspace.mjs` checks the caller's home plus that resolved home (and each
  home's `profiles`, `sessions`, `bizsim`, `workspace-documents` subroot), so
  setup cannot accept the default global home as a workspace.
- 明确不做：changing `portableCaseText` / trace portability, which stay keyed to
  the explicit home; changing the pack guard; changing BUG-076/077.

## Capabilities

### New Capabilities

- none: `deployment` owns home resolution and case placement.

### Modified Capabilities

- `deployment`: the default resolved home is a protected case and workspace root
  even when the environment does not name it.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/cli/setup.e2e.mjs`.
- Compatibility: an explicit `DSH_HOME`/`BSIM_HOME` still refuses its own home; a
  workspace under the OS home outside `.dsh` still succeeds; `portableCaseText`
  keeps replacing only the explicit home.
- Acceptance: the new init and setup cases are red first; `pnpm test`,
  `pnpm verify:fast`, and `prove-red` for BUG-078.

## Decomposition

- source_issue: `BUG-078-init-writes-default-global-home`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: the resolved host home is one containment root, including the default.
- not_split_because: init and setup share the same home/workspace resolver; fixing one call site would leave the other open.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `paths.mjs` home resolution and `workspace.mjs` protected-root check
- seam: state
- bounded question: Is `~/.dsh` in the containment set when the environment does not name a home?
- adjacent contracts: explicit `DSH_HOME`/`BSIM_HOME`, OS-home workspaces outside `.dsh`, portable case text.
- evidence seam: `bsim init` and `bsim setup` with a fake OS home and no `DSH_HOME`.
- not in scope: changing `portableCaseText`, the pack guard, or the default-home warning in doctor.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `dshHomeRoots` in `packages/bizsim-pack/src/lib/paths.mjs`, consumed by `assertCaseRoot` and `refuseProtected`
- discovery entry: `bsim init --workspace <dir>` and `bsim setup --workspace <dir>`
- earliest capture layer: the workspace/case-root guard before the first write
