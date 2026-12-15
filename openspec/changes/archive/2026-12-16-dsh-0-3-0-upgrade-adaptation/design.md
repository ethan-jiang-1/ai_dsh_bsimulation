# Design

## Context

- Checked rejected: R-001, R-003, R-004, R-008, R-011, R-012, R-014, R-019, R-059
- `vendor/dsh` is the read-only host authority (`R-001`); the pin moves by clean upstream fetch/checkout
  only, never by editing the submodule.
- The pack's host baseline is declared twice: `vendor/MANIFEST.json` (tag/commit + reviewed upgrade guides)
  and `packages/bizsim-pack/package.json#engines.dsh`; `pack`/`vendor` gates cross-check them against the
  checked-out host.
- DSH 0.3.0's root manifest declares `engines.node: ^24.22.3 || >=26.13.1` (it excludes Node 25) and ships
  React 19.3, pi-ai 1.9.0 patched, and a `tool-fs` whose `applyPatch` defaults to `edit` when unset.
- The change envelope permits at most two capabilities per change, so the four affected capabilities are
  landed as two dependent changes on one vendor pin.

## Goals / Non-Goals

- Goals: the repo installs, builds, verifies, and tests against `dsh-v0.3.0-rc.2`; the pack activates on
  0.3.0 without a disabled-row warning; the declared engine/Node ranges and patch row list match the
  host generation.
- Non-goals: no host API migration (`typed-tools.ts`, `routes.ts` follow in change 2), no vendor edits,
  no runtime dependency additions, no dual-version support, no 0.2.2 session compatibility, no trigger
  expansion.

## Decisions

- **Pin and manifest**: checkout tag `dsh-v0.3.0-rc.2` (`3c8592f5417a5cb74e52832ac656260f3a3b58ee`) in the
  submodule, set `vendor/MANIFEST.json` tag/commit, and list all 24 `docs/upgrade-guide/*` directories
  (the previous 15 plus `v0.2.2-rc.2`, `v0.2.2-rc.5`, `v0.2.3-alpha.1..4`, `v0.3.0-alpha.1`,
  `v0.3.0-rc.1`, `v0.3.0-rc.2`). The vendor gate constant moves with the manifest.
- **Engine range**: `engines.dsh: ">=0.3.0-rc.2 <0.4.0-0"` and `engines.node: "^24.22.3 || >=26.13.1"`,
  mirrored in peer dependency floors and the root manifest. The upper bound is explicit because an
  unbounded range violates `R-012`, and `<0.3.0` would disable the pack under the new host.
- **Node guard**: `tools/dev/require-node.ts` and the root `preinstall` check both the 24.22.3 floor and
  the excluded 25.x line; the node-version test covers 22, 24.22.2, 24.22.3, 24.9, 25.0.0, 26.13.0,
  26.13.1, and 27.
- **Workspace inputs**: mirror 0.3.0's patched dependency set (pi-ai 1.9.0 and `@yao-pkg/pkg` 6.21.0),
  vendor IM workspace globs, undici security overrides, `allowBuilds` entries, and release-age exclusions;
  keep the repo's local `@deepseek-ai/cordis` link override because the root workspace resolves the
  vendored package. React and types move to 19.x because the host ships and expects 19.
- **Pack composition**: delete the two host rows that no longer exist; write `applyPatch: false` on every
  preset `tool-fs` row so the role tool face stays without `apply_patch` (0.2.2's default was false,
  0.3.0 follows `edit`); keep role tool sets otherwise unchanged.
- **Release line (R-012)**: the release gate requires the artifact baseline to equal the vendor pin, and a
  tagged version cannot be re-cut; bump the mirrored version to `0.7.0`, add its changelog/release text,
  and regenerate `_dist/安装手册.md` plus `checks/release/artifact-manifest.json` via `pnpm export-dist`.
- **Docs and evidence**: update release-facing engine/version text in the manual, READMEs, distribution
  docs, and changelog; record real `verify`/`test`/profile-smoke output in the Delivery Record.

## Alternatives

- Keep one four-capability change: rejected because `checks/gates/openspec.ts` rejects a delta spanning
  more than two capabilities; split at the pack/host landing boundary instead.
- Keep `engines.dsh` at `<0.3.0` or raise only the floor: rejected because 0.3.0's startup pre-check would
  disable the whole pack (`issue` evidence A1); the tested floor must include `0.3.0-rc.2`.
- Patch or fork `vendor/dsh`: rejected by `R-001`; only clean upstream sync is allowed.
- Re-cut the existing 0.6.5 artifact instead of a fresh version: rejected by `R-012`; release-cut mechanics
  stay with the release process.
- Promote to openspec/rejected/: no (no new durable rejected route; existing guardrails remain active and are cited above)

## Risks / Trade-offs

- 0.3.0 persistence adds one-way event acknowledgements, so sessions written by 0.3.0 cannot be read by
  0.2.2 processes; the isolated dev home avoids sharing them, and rollback requires a session backup.
- React 19 types can expose latent test/type assumptions; `pnpm typecheck` and client suites must pass.
- Removing the two disabled rows changes the spec's counted list; the deployment delta and
  whole-client composition tests must stay aligned.
- The vendor build and workspace install are heavy; `vendor:build` and root `pnpm install` must be rerun
  after the pin move.

## Migration Plan

- 0.6.x users stay on their tag; this change line requires DSH `>=0.3.0-rc.2 <0.4.0-0` and Node
  `^24.22.3 || >=26.13.1`. Upgrade the host first, then install the new pack tarball into an isolated
  profile; do not run 0.2.2 and 0.3.0 processes against the same session directory. Rollback restores the
  previous tag/tarball and a backed-up session home.
