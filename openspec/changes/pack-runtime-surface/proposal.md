# Proposal: pack-runtime-surface

## Why

The published tarball carries more than the runtime loads:

- `files: ["src/**"]` ships 18 `src/client/*.mjs` modules plus `src/client/README.md`
  — 166,681 bytes, 60.8% of the 274 KB tarball. The host loads only
  `exports["./client"] → src/client/client.js`, a self-contained
  `__ModuleLoader__` bundle; the client sources are the *build input* for
  `pnpm build:client`, never a runtime input.
- The same `files` ships `CHANGELOG.md` and four developer READMEs (root, `src/`,
  `src/client/`, `scripts/bsim/`). npm force-includes a package's root README, so the
  root one must ship; the `CHANGELOG.md` and the nested READMEs are developer docs whose
  links are repository-relative (`tests/…`, `tools/…`, `docs/…`) and therefore dead
  inside the tarball.
- No gate looked inside the shipped Markdown: `docs-links` checks the repository, and
  `pack-artifact` checks a file list.

The runtime surface is what `dsh` loads plus what a user reads; everything else belongs
to the repository. Cards: [`BUG-106`](../../../_backlog/bugs/BUG-106-runtime-client-source-in-pack.md)
(primary), [`BUG-107`](../../../_backlog/bugs/BUG-107-runtime-dev-docs-in-tarball.md).

## 可观察断言

- 入口: `pnpm verify` (`pack-artifact`, `release`) and the built tarball.
- 看到: the tarball ships `src/client/client.js` and no other `src/client/**` file, no
  `CHANGELOG.md`, and every shipped Markdown names only pack files or repository URLs —
  no `docs/`, `tests/`, `tools/`, `checks/`, `_backlog/` or `packages/` path.
- 反例: re-add `"CHANGELOG.md"` to `files`, or a `tests/…` link to the pack README; the
  named artifact regression goes red.

## What Changes

- `packages/bizsim-pack/package.json`: `files` excludes `src/client/**` except
  `client.js`, and stops shipping `CHANGELOG.md`.
- The four shipped Markdown files (root README, `src/README.md`, `src/client/README.md`,
  `scripts/bsim/README.md`) name repository docs by URL instead of by a checkout-relative
  path; the root README keeps its user install block and the Development section.
- `checks/release/artifact.mjs`: `artifactViolations` gains the runtime-surface rules —
  client build inputs, a dated changelog, and repository-only paths in a packed document
  — and `checkPackArtifact` feeds it the packed documents' text.
- Tests in `tests/checks/release/artifact-clean.test.mjs`: one per card.
- 明确不做：changing what the host loads (`exports`), a `lib/` build, or shipping the
  install manual inside the tarball (it is the handoff beside it).

## Capabilities

### New Capabilities

- none: the published artifact's content; the product behavior is unchanged.

### Modified Capabilities

- none: the distribution contract already says the tarball is the runtime surface
  ([68-distribution](../../../docs/guides/68-distribution.md)); this removes what the
  list let in (`skip_specs`: pack manifest, docs, artifact gate, tests).

## Impact

- Owner files: `packages/bizsim-pack/package.json`, `packages/bizsim-pack/README.md`,
  `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`,
  `packages/bizsim-pack/scripts/bsim/README.md`, `checks/release/artifact.mjs`,
  `tests/checks/release/artifact-clean.test.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (a re-cut).
- Compatibility: `exports`, `src/index.js`, the host half, `presets/`, `scaffold/`, and
  `scripts/` are unchanged; the tarball loses the client sources, `CHANGELOG.md`, and
  dead references, and its digest changes in the re-cut.
- Acceptance: the two regressions red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` per card.

## Decomposition

- source_issue: `BUG-106-runtime-client-source-in-pack`
- change_count: 1
- this_change: none
- carried_issues: `BUG-107-runtime-dev-docs-in-tarball`
- why_this_many: one rule (the artifact is the runtime surface) over one manifest and the documents it ships.
- not_split_because: the file list and the shipped documents are the same artifact declaration; splitting would let one half drift.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `packages/bizsim-pack/package.json#files` + the artifact gate
- seam: distribution
- bounded question: What may the published pack carry beyond what the runtime loads?
- adjacent contracts: `exports`, the artifact manifest and manual digest, the shipped documents' references.
- evidence seam: `tests/checks/release/artifact-clean.test.mjs` over a packed-file list and document texts.
- not in scope: the host's load path, a `lib/` build, or the installation manual's location.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/package.json#files` + `checks/release/artifact.mjs`
- discovery entry: `pnpm verify` (`pack-artifact`) and the built tarball
- earliest capture layer: the artifact's file list and packed documents
