# Proposal: pack-identity-surface

## Why

`pack-runtime-surface` made the tarball the runtime surface: `src/client/**` ships only
the bundle, and `CHANGELOG.md` no longer ships. The full gate then failed at
`pack-install`:

```
tarball install changed pack identity: source 48984e02…, installed cba4e6c9…
```

`packIdentity` describes "the complete installed surface", but it collects **every** file
under `src/`, `scripts/`, `presets/`, and `scaffold/` — including the client sources the
artifact now excludes. The source tree and the installed copy are the same release and
must share one identity; today they cannot.

Card: [`BUG-118`](../../../_backlog/bugs/BUG-118-pack-identity-checkout-surface.md).

## 可观察断言

- 入口: `pnpm verify` (`pack-install` and its identity guard) and `packIdentity`.
- 看到: source and installed digests are equal for one tarball; removing or adding a file
  that `files` excludes moves no digest; a shipped file still moves it.
- 反例: restore the directory-wide collection; the named regression (and `pack-install`)
  go red.

## What Changes

- `packages/bizsim-pack/src/lib/pack-id.mjs`: `digestOf` keeps only files the artifact
  ships, derived from `package.json#files` in order (`!` removes, later entries
  re-include) plus the manifest; the three surfaces stay as they are.
- The distribution delta states the rule and adds the excluded-build-input scenario.
- One regression in `tests/lib/case/pack-id.spec.mjs`.
- 明确不做：changing the surface roots, the behavior/assets split, or the artifact's
  `files` (that landed with BUG-106/107).

## Capabilities

### New Capabilities

- none: the identity's input set; the product behavior is unchanged.

### Modified Capabilities

- `distribution`: the identity digests cover only the files the artifact ships.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack-id.mjs`,
  `tests/lib/case/pack-id.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (a re-cut).
- Compatibility: the surface roots and the behavior/assets split are unchanged; every
  shipped file still contributes; a case created before this change keeps its recorded
  digest comparison (the recorded identity is read from the case, not recomputed), so a
  version's identity is stable across the two definitions only for trees that had no
  excluded files — this release's tarball is one.
- Acceptance: the named regression red before the change and green after;
  `pnpm test:checks` (`pack-artifact`), `pnpm verify:fast`, `pack-install` in the full
  gate, and `prove-red` for the card.

## Decomposition

- source_issue: `BUG-118-pack-identity-checkout-surface`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one input set for one predicate.
- not_split_because: the digests and the artifact's file list are one declaration of the installed surface.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `digestOf` in `packages/bizsim-pack/src/lib/pack-id.mjs`
- seam: state
- bounded question: Which files does the installed pack's identity describe?
- adjacent contracts: `package.json#files`, the artifact gate, `pack-install`'s identity guard.
- evidence seam: `tests/lib/case/pack-id.spec.mjs` over a copied pack.
- not in scope: the surface roots, the behavior/assets split, or `files` itself.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `digestOf` in `packages/bizsim-pack/src/lib/pack-id.mjs`
- discovery entry: `pnpm verify` (`pack-install`) and `pnpm test:spec`
- earliest capture layer: the identity's input set
