# Proposal: shipped-tree-dotfiles

## Why

Two scanners enumerate the pack's shipped files with `fs.globSync(pattern)`. That call
skips dot-named entries: a file `src/.<probe>.mjs` and a directory `presets/.hidden/` are
shipped by `pnpm pack` (measured: 162 files, the dotfile present) but invisible to:

- `packIdentity` — adding/removing `src/.<probe>.mjs` leaves `digest`/`behaviorDigest`/
  `assetsDigest` unchanged, so a host-readable file is not part of the installed surface's
  identity;
- `terms`' `packagedMarkdown` — a retired word in `presets/.<hidden>/SKILL.md` is not
  scanned, though the model can read that file from the tarball.

One rule: **a scanner of the shipped tree sees exactly what `pnpm pack` ships, including
dot-named files and directories.** Cards:
[`BUG-125`](../../../_backlog/bugs/BUG-125-pack-identity-shipped-dotfile.md) (primary),
[`BUG-126`](../../../_backlog/bugs/BUG-126-terms-shipped-dotfile.md).

## 可观察断言

- 入口: `packIdentity()` and `checkTerms(root)` on a pack fixture (and `pnpm test:spec` /
  `pnpm test:checks`).
- 看到: adding `src/.<probe>.mjs` moves `packIdentity`'s digests and removing it restores
  them; a retired term in `presets/.<hidden>/SKILL.md` fails `checkTerms`; non-dot behavior
  is unchanged.
- 反例: restore the plain glob; both named regressions go red.

## What Changes

- `packages/bizsim-pack/src/lib/pack-id.mjs`: `shippedFiles` walks the pack once (skipping
  `node_modules`/`.git`/symlinks) and matches each `files` entry in order with a
  dot-inclusive glob matcher; the manifest is always in.
- `checks/terms.mjs`: `packagedMarkdown` expands a manifest glob the same way, so dot
  directories are scanned.
- Two regressions: `tests/lib/case/pack-id.spec.mjs :: the identity covers shipped
  dotfiles`, `tests/checks/gates/terms.test.mjs :: a retired term in a shipped
  dot-directory is red`.
- 明确不做：changing `files`, the digests' surface split, the terms register, or the
  walkers' skip lists (a pack never has node_modules for these scans).

## Capabilities

### New Capabilities

- none: the two scanners' enumeration; the product behavior is unchanged.

### Modified Capabilities

- `distribution`: the identity digests cover the files the artifact ships, dot-named
  entries included.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/terms.mjs`,
  `tests/lib/case/pack-id.spec.mjs`, `tests/checks/gates/terms.test.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: non-dot files enumerate exactly as before (the matcher keeps `**`, `*`,
  `?`); the manifest's order and `!`/re-include semantics are preserved; the terms
  register and live-carrier list are unchanged.
- Acceptance: the two regressions red before the change and green after;
  `pnpm test:spec`/`test:checks`, `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-125-pack-identity-shipped-dotfile`
- change_count: 1
- this_change: none
- carried_issues: `BUG-126-terms-shipped-dotfile`
- why_this_many: one enumeration rule in two scanners.
- not_split_because: a change that fixed only the identity would leave the terms gate
  blind to the same shipped tree; the rule is the shared part.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the shipped-file enumeration in `pack-id.mjs` and `terms.mjs`
- seam: state
- bounded question: Which files does the shipped tree contain?
- adjacent contracts: `package.json#files`, `pack-artifact`'s file list, the terms
  register.
- evidence seam: a copied pack with a dot file, and a fixture pack with a dot directory.
- not in scope: `files` itself, the digest split, or the walkers' repo-specific skips.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the two enumerators (`pack-id.shippedFiles`, `terms.packagedMarkdown`)
- discovery entry: `packIdentity()` and `pnpm test:spec`/`test:checks`
- earliest capture layer: the enumeration
