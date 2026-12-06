# vendor/dsh — pinned DSH submodule

`vendor/dsh` is a **git submodule**, not a tracked source directory. The
superproject stores one gitlink (mode `160000`) at the commit recorded in
[`MANIFEST.json`](MANIFEST.json):

- tag `dsh-v0.2.2-rc.5`
- commit `9c2670d3bce5275e0d1610272958121af87787bb`
- URL `https://github.com/deepseek-ai/deepseek-harness.git`

## First clone

```sh
git submodule update --init --recursive
```

Without this, `vendor/dsh` is empty and `pnpm dsh` cannot run.

## Pin

Tag and commit are a single fact in [`MANIFEST.json`](MANIFEST.json). Other docs
point here instead of repeating the SHA.

## Rules

- **Read-only (iron law).** Never edit, write, patch, fork, cherry-pick, stage
  gitlink changes, or leave dirty/untracked files inside `vendor/dsh/`. Do not
  touch `vendor/dsh` even to make BizSim work or debug an upstream bug; record
  any host gap in `_backlog/issues/` and use a public extension point or an
  upstream proposal. Enforced mechanically by `checks/gates/vendor.mjs`
  (`pnpm verify`) and `tools/dev/hooks/pre-commit`.
- **Explicit human instruction only.** Never adjust `vendor/dsh` (including
  pin/tag/commit bumps) autonomously. Any adjustment requires an explicit,
  deterministic instruction from a human (`class: protected`).
- **Upstream sync is the sole mechanism.** The only permitted way to adjust
  `vendor/dsh` is a clean sync with upstream (updating the submodule gitlink to
  an upstream release tag/commit together with `MANIFEST.json`). Local edits,
  patches, forks, or cherry-picks are permanently forbidden (`R-001`).
- **Do not commit submodule content.** The only superproject entry is the
  gitlink. `git ls-files --stage vendor/dsh` must show mode `160000`.
- **Do not add build outputs to the superproject.** `vendor/dsh/node_modules/`,
  `vendor/dsh/**/lib/`, and `vendor/dsh/**/dist/` are generated inside the
  submodule and ignored there.

## Update

Vendor upgrades are not automated yet and may **only** be initiated upon an
explicit, deterministic human instruction, and **only** via clean upstream sync:
fetch an upstream release tag, check out the upstream commit cleanly, update the
gitlink and `MANIFEST.json` (`commit`, `tag`, `reviewedUpgradeGuides`) together,
build, and run L0/L1. A future `tools/sync-vendor.mjs` may script this. Never
create local commits, patches, branches, or forks inside `vendor/dsh`.
