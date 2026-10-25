# Design

## Context

The pack is a DSH bundle with five preset rows, five preset patch files, a
prebuilt client, and a source-mode host half. It also ships a `bsim` CLI and a
case-local launcher, which are deliberate product-shape choices for standalone
runs. FAQ 24 recommends display metadata, `preset.patch.yml`-style patch files,
`bundledSkillDir` for package skills, a clear Data/Compatibility README, and a
no-write check for the package directory.

## Goals / Non-Goals

- Goal: make the package discoverable (icon, localized display metadata).
- Goal: make preset files readable as bundle patch files, not old preset dirs.
- Goal: register package skills with bundled ownership/trust.
- Goal: document the data planes and the deliberate exceptions.
- Non-goal: remove the CLI or case launcher, stop copying the run manual, migrate
  `setup.json`, or add a build output. Those change the product shape and need
  their own decision.

## Decisions

- **Metadata is package-root.** `icon: "./icon.svg"` and
  `exports["./locale/*.json"]` match the official bundle pattern; the pack gate
  asserts both files and non-empty `meta.title`/`description`.
- **Preset files are patch files.** Rename to `preset.patch.yml`; keep the same
  `- insert: - id: preset-*` content and `dsh.bundle.patch` order. This removes
  the legacy `agent.cordis.yml` misreading without changing runtime behavior.
- **Skills are bundled.** Replace `customSkillDirs` with `bundledSkillDir` on
  each `skill-filesystem` row. The path still resolves from the installed
  package via `baseUrl`; the source becomes bundled/`trustedHost` instead of
  custom/deployer.
- **Data section is explicit.** README states: pack is read-only; case is the
  data root; `setup.json` is deployment metadata; `bin/bsim` is a launcher, not
  a copied CLI; copied manual/reference are read-only snapshots; session log is
  local execution evidence; no cache/secrets.
- **No-write is tested.** The install smoke hashes the pack tree before and
  after tarball install + standalone setup/init/uninstall, excluding
  `node_modules`/tarballs, and fails on a difference.

## Alternatives

- **Keep `customSkillDirs`.** Loses because the skills would remain
  deployer-owned rather than bundled; the catalog works, but the ownership
  contract is weaker.
- **Keep `agent.cordis.yml`.** Loses because a DSH reviewer reads it as a
  retired preset directory, even though it is listed as a patch file.
- **Remove the CLI/case launcher to be pure.** Loses because the standalone
  product shape was an explicit original requirement and is covered by real
  tests; this cleanup should not regress it.

## Risks / Trade-offs

- [Bundled skill path resolution] → Keep the same absolute `baseUrl`-relative
  URL and run a real turn that loads `intake` from the installed pack.
- [Rename breaks links] → Update active references; archived history may keep
  the old name.
- [Icon/locale increase tarball surface] → Tiny files, checked by the artifact
  gate.
- [Pack hash diff is expensive] → The pack is small; the install gate already
  packs and installs.
- [Display metadata is not a hard DSH gate] → It is a quality line; a missing
  icon degrades presentation, not activation.

## Migration Plan

No migration. A linked profile sees the renamed patch files after re-link/restart;
a tarball profile reinstalls. Existing cases keep their snapshots and
`agent_pack`; no case format change.
