# Design

## Context

`pnpm pack` takes `files: ["presets/**", "scaffold/**", "scripts/**", "src/**",
"cordis.patch.yml", "CHANGELOG.md", "LICENSE", "icon.svg", "locale/*.json"]` plus npm's
unconditional `README.md`/`package.json`/`LICENSE`. That list is a prefix list, so every
client source module and every developer README under `src/` and `scripts/` ships.

Measured: 166,681 of 274,189 tarball bytes are `src/client/*.mjs` sources the runtime
never imports; `pack-artifact` accepts them because `src/` is a declared surface, and
`docs-links` never reads inside the tarball.

## Goals / Non-Goals

- Goal: the tarball is the runtime surface — `dsh`'s load path plus the user-facing
  README — with no build input, no dated record, and no repository-only reference.
- Goal: a gate that reads the artifact's file list *and* the shipped documents, so the
  next prefix or link cannot slip in.
- Non-goal: change `exports`, the host half, a `lib/` build, or where the install manual
  lives.
- Non-goal: exclude the root README (npm force-includes it); make it correct instead.

## Decisions

1. **Negate the client build inputs in `files`.** `!src/client/**` then
   `src/client/client.js` keeps the bundle. npm honours the negation (measured); the
   `src/client/README.md` is force-included as a README, so it must be made pack-correct
   rather than excluded.
2. **Stop shipping `CHANGELOG.md`.** It is a dated record whose rows cite repository
   tests and tools; `files` drops it (npm does not force-include a changelog). The
   release gate still reads the repository copy for the version section.
3. **A shipped document addresses an installed reader.** Repository docs (`docs/…`,
   `tests/…`, `tools/…`, `checks/…`, `_backlog/…`, `packages/…`, `runtime/…`,
   `vendor/…`, `snapshots/…`) are named by URL — the repository's `blob/master` or
   `tree/master` path — never by a checkout-relative path. Case-relative tokens
   (`basis/BASIS.md`, `human/FEEDBACK.md`) and pack-relative tokens stay as they are:
   the scaffold documents legitimately name a case layout.
4. **The gate reads the packed documents.** `artifactViolations` gains rules for client
   build inputs, a shipped changelog, and repository-only tokens/links in a packed
   document; `checkPackArtifact` passes the packed `.md` texts (read from the pack dir).
   `docs-links`' diff-fence rule is mirrored: a ```diff block is data.

## Alternatives

- **Keep the sources and document them.** Rejected: 60% of the artifact is a build input
  no installed reader runs; the card's premise is the runtime graph.
- **Move the client sources out of `src/client/`** so `files: ["src/**"]` excludes them.
  Rejected: it rewrites the build, the module map, and the coverage scope for a packaging
  fact.
- **Exclude the nested READMEs.** Rejected: npm force-includes every `README.md`; the
  only real options are correct-them or rename them across the repo.
- **Ship the repository's `docs/` in the pack** so links resolve. Rejected: the artifact
  is not a docs mirror; a URL is the honest reference.

## Risks / Trade-offs

- The artifact digest changes (a smaller tarball): the re-cut updates the manifest and
  the manual's SHA; the version and tag stay.
- A future `src/client/*.js` helper would be excluded too; the rule names the directory,
  and `client.js` is the documented bundle. The artifact gate fails if `client.js` is
  missing, so the trade-off is visible.
- Repository URLs pin `master`; the repository's default branch is `master`. A branch
  rename would need a one-line update per document, and `docs-links` skips absolute URLs.

## Migration Plan

No migration. Land the two regressions red, adjust `files` and the documents, re-cut the
artifact, and archive with the cards.
