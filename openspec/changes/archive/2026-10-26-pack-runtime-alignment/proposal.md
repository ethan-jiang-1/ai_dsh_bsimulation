# Proposal: pack-runtime-alignment

## Why

Two runtime boundaries still read a private/local surface where DSH exposes a
public one. The host half reads `session.header.cwd` instead of
`ctx.workingDirectory.get(session)`, and `bsim setup` installs a source
directory instead of the release tarball. The first can read a stale directory
after a working-directory change; the second means the standalone path does not
exercise the distributed artifact.

## What Changes

- Add `sessionDirectoryOf(ctx, agent)` to the host half: prefer
  `ctx.workingDirectory.get(session)`, fall back to `session.header.cwd`, return
  null when neither exists.
- Add `bsim setup --from-tarball <tgz>`: validate the file, refuse `--link`,
  install `file:<tgz>`, and record the identity of the installed package.
- The default source-directory setup remains; no profile/case format change.
- `pack-install` uses `--from-tarball` for its standalone flow.
- 明确不做：CLI split, case-local launcher removal, copied-manual removal,
  `setup.json` migration, `lib/` build.

## Capabilities

### New Capabilities

- none: both changes extend existing contracts.

### Modified Capabilities

- `host-boundary`: the host half resolves the effective session directory from
  the public working-directory service.
- `deployment`: setup can install a release tarball and records the installed
  identity.

## Impact

- Owner files: `packages/bizsim-pack/src/index.js`,
  `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `checks/release/profile-smoke.mjs`, `tests/cli/setup.test.mjs`,
  `tests/lib/host-directory.test.mjs`, standalone docs.
- Compatibility: unchanged `engines.dsh`/peers; source-directory setup remains.
- Acceptance: service/fallback unit tests; setup tarball tests; pack-install
  with a real tarball; `pnpm verify`/`test`/`openspec:check`.

## Decomposition

- source_issue: `2026-10-26-pack-runtime-alignment`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: two runtime-boundary alignments with one acceptance path:
  source-independent session directory and source-independent install artifact.
- not_split_because: both answer "read the installed/public surface, not a
  private copy or header"; one setup/loader verification covers both.
- landing_order: service helper -> setup tarball -> tests/docs.

## Change Focus

- primary owner: `src/index.js` + `scripts/bsim/commands/setup.mjs`
- seam: protocol
- bounded question: does the runtime read the effective session directory and
  the distributed artifact, or a private/local stand-in?
- adjacent contracts: `host-boundary`, `deployment`, `distribution`
- evidence seam: host helper unit tests + real tarball setup in pack-install
- not in scope: CLI/case-launcher/manual/`setup.json`/build changes
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/host-boundary/spec.md` + `deployment/spec.md`
- discovery entry: pack README / standalone guide
- earliest capture layer: `sessionDirectoryOf` + setup spec selection
