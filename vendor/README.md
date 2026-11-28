# vendor/dsh — pinned DSH submodule

`vendor/dsh` is a **git submodule**, not a tracked source directory. The
superproject stores one gitlink (mode `160000`) at the commit recorded in
[`MANIFEST.json`](MANIFEST.json):

- tag `dsh-v0.2.1-rc.5`
- commit `b830ec950faba0a46dda564be3e2d854afed94f1`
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

- **Read-only (iron law).** Never edit, write, patch, stage gitlink changes, or
  leave dirty/untracked files inside `vendor/dsh/`. Do not touch `vendor/dsh` even
  to make BizSim work or debug an upstream bug; record any host gap in
  `_backlog/issues/` and use a public extension point or an upstream proposal.
  Enforced mechanically by `checks/gates/vendor.mjs` (`pnpm verify`) and
  `tools/dev/hooks/pre-commit`.
- **Do not commit submodule content.** The only superproject entry is the
  gitlink. `git ls-files --stage vendor/dsh` must show mode `160000`.
- **Do not add build outputs to the superproject.** `vendor/dsh/node_modules/`,
  `vendor/dsh/**/lib/`, and `vendor/dsh/**/dist/` are generated inside the
  submodule and ignored there.

## Update

Vendor upgrades are not automated yet. Move the gitlink and `MANIFEST.json`
together: fetch a new tag, check out the new commit, build, and run L0/L1. A
future `tools/sync-vendor.mjs` may script this. Do not leave the submodule on a
mixed or dirty tree.
