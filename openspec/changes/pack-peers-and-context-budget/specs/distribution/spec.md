# distribution Specification Delta

## ADDED Requirements

### Requirement: Pack peerDependencies and root devDependencies mirror declared host packages

`packages/bizsim-pack/package.json#peerDependencies` SHALL equal the exact set of `@deepseek-ai/*` root packages mounted in `dsh.bundle.patch` (normalizing subpaths to `@scope/pkg`), each including the pinned host version. Root `package.json#devDependencies` SHALL mirror all `peerDependencies` and `dsh.client.inject` packages via `workspace:*`, exclude retired `experimental-*agent-team*` packages, and `checks/gates/pack.mjs` SHALL fail on any mismatch.

#### Scenario: Exact match between patches, peers, and root workspace devDependencies
- **WHEN** `checkPack` inspects the repository root
- **THEN** `peerDependencies` matches the `@deepseek-ai/*` packages mounted by `dsh.bundle.patch`, root `devDependencies` mirrors every peer and `dsh.client.inject` package as `workspace:*`, and no retired `agent-team` package is present

#### Scenario: Missing or unmounted peer dependency fails the pack gate
- **WHEN** a patch mounts a `@deepseek-ai/*` package absent from `peerDependencies`, or `peerDependencies` retains a `@deepseek-ai/*` package mounted by no patch, or root `devDependencies` retains an `experimental-*agent-team*` package
- **THEN** `checkPack` fails naming the offending package

### Requirement: Shipped preset patches and skill catalogs stay within resident context byte ceilings

The assembled resident model surface (`surfaceOf` in `tools/evidence/surface.mjs`) SHALL stay within hard byte ceilings enforced by `tests/contracts/presets.spec.mjs` and `checks/release/profile-smoke.mjs`: `sizes.presets.lead.patchBytes <= 6200`, `sizes.totals.patchBytes <= 16500`, and `sizes.totals.skillCatalogBytes <= 2200`.

#### Scenario: Assembled resident surface stays under budget
- **WHEN** `surfaceOf` measures the shipped `presets/` patches and skill catalogs
- **THEN** `sizes.presets.lead.patchBytes` is at most `6200`, `sizes.totals.patchBytes` is at most `16500`, and `sizes.totals.skillCatalogBytes` is at most `2200`
