## MODIFIED Requirements

### Requirement: The release artifact is reproducible, data-free, and single-owned

`pnpm pack` SHALL emit one tarball matching `shippedFiles` (`packages/bizsim-pack/src/lib/pack-id.mjs`). The tarball SHALL carry built `lib/index.js`, `lib/client.js`, `lib/bsim-cli.js`, and `lib/types/**/*.d.ts` (never tracked in Git) plus tracked runtime assets, while excluding `src/**`, internal `scripts/bsim/`, `client/**`, `runs/`, and extra `lib/` chunks. Consumers SHALL verify `NodeNext` `.d.ts` resolution and export JSDoc.

#### Scenario: Clean artifact matches single shipped-file owner and rejects residue

- **WHEN** `pnpm build:pack` and `pnpm pack` execute and the tarball is audited against `shippedFiles`, `git ls-files`, and the built-artifact allowlist
- **THEN** static shipped files match tracked sources, built `lib/` entries match the allowlist without Git tracking or extra chunks, `src/**` build inputs and internal `scripts/bsim/` modules are excluded, `verify-node-next-types` and `verify-export-jsdoc` pass, and any `runs/` residue, `src/**` module, or repo-checkout path in a shipped doc fails verification

### Requirement: Pack identity records behavior and assets separately as one tuple

`packIdentity` SHALL compute deterministic `digest`, `behaviorDigest` (`package.json`, `cordis.patch.yml`, `lib/`, `presets/`, `scripts/`), and `assetsDigest` (`scaffold/`) strictly over `shippedFiles` (including dotfiles, excluding `src/**` and unshipped `scripts/bsim/` build inputs). A case SHALL match the running pack only when the full tuple (`name`, `version`, selected digest, and `assetsDigest`) matches, unless explicitly accepted via `bsim accept-pack`.

#### Scenario: Behavior vs asset digests move independently and full tuple guards mismatch

- **WHEN** `scaffold/` changes versus `presets/`/`lib/`/`scripts/bsim/cli.mjs` changes, or unshipped `src/` files change without rebuilding `lib/`
- **THEN** `scaffold/` moves only `assetsDigest`/`digest`, `presets/` or compiled `lib/` moves `behaviorDigest`/`digest`, unshipped build inputs move nothing until rebuilt, and any tuple mismatch fails the pack gate until accepted
