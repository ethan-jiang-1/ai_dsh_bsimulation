# Proposal: pack-profile-ownership

## Why

`bsim setup` decides whether a profile belongs to BizSim by looking at whether the
profile patch is empty (`packages/bizsim-pack/scripts/bsim/commands/setup.mjs:118-136`).
A freshly initialized shipped `web` profile is exactly that shape, so
`bsim setup --profile web` writes `agent-preset-registry.default: lead`,
`locale.preference: zh`, and a `workspace-controller` row into the user's daily
profile and reports `profile: web (dedicated)`. On the other side nothing removes
those rows: `dsh plugin remove` reclaims only the package and the bundle layer, so
an uninstalled pack leaves `default: lead` pointing at a preset that no longer
exists — silently, until preset selection is used.

The same audit found two documentation-level claims the behaviour does not honour:
the manual tells users to run `bsim` after a Plugins-page install although the
binary lives only in `profiles/<p>/node_modules/.bin`, and it offers
"web 与 Desktop 通用" while every later step assumes a custom web profile Desktop
cannot have. Both are deployment-contract statements, so they are corrected here.

## What Changes

- A profile is dedicated only when `--profile-mode dedicated` is passed, when the
  profile name is BizSim's own default (`bizsim`), or when that profile's setup
  record already says dedicated. Emptiness of the patch never implies ownership;
  any other profile is shared and receives no product rows.
- New `bsim uninstall --profile <p>` removes only product-written rows whose block
  text still matches what setup writes for that home, deletes that profile's setup
  record, and prints the `dsh plugin ... remove` command. It is idempotent and
  deletes no workspace, run, or session data.
- `bsim setup` prints the absolute `bsim` path it installed, so the documented next
  command is runnable without editing `PATH`.
- The generated manual and the pack README state web-only support and the Desktop
  refusal explicitly.
- 明确不做：manifest/publish/index work (change 2); moving the default preset or
  locale into the bundle patch (`docs/decisions.md` D65 keeps the bundle a polite
  guest); Desktop support; any change to preset content, run data, or session
  identity.

## Capabilities

### New Capabilities

- none: `deployment` already owns standalone bootstrap, profile composition, and
  the environment doctor.

### Modified Capabilities

- `deployment`: setup stops inferring dedicated ownership from an empty patch, and
  a product-side uninstall removes the rows and record setup itself wrote.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `packages/bizsim-pack/scripts/bsim/profile-patch.mjs`, new
  `packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`,
  `packages/bizsim-pack/scripts/bsim/cli.mjs`, `docs/guides/66-standalone.md`,
  `docs/decisions.md`, `checks/release/export-dist.mjs` (manual text),
  `packages/bizsim-pack/README.md`, `docs/spec-trace.md`.
- Compatibility: a profile already recorded as dedicated stays dedicated; a profile
  that only relied on the emptiness inference (for example `bizsim-dev`) becomes
  shared and needs one explicit `--profile-mode dedicated`.
- Acceptance: shipped-`web` setup leaves the patch byte-identical; the three-mode
  matrix is covered by `tests/cli/setup.test.mjs`; the uninstall round-trip is
  covered by `tests/cli/uninstall.test.mjs`; `pnpm verify` and `pnpm test` stay green.

## Decomposition

- source_issue: `2026-11-01-plugin-lifecycle-release`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: two independent landing boundaries — this one owns behaviour (which
  profile setup may claim, and how the product takes it back), the second owns the
  artifact and its publishing metadata (`distribution`).
- not_split_because: the items here share one invariant — the product may touch only
  a profile it owns, and must be able to undo its own writes; a partial landing would
  fix the hijack while leaving the residue, or the reverse.
- landing_order: pack-profile-ownership -> pack-publish-clean

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md` (setup and uninstall)
- seam: config
- bounded question: may the product write another profile's patch, and can it take
  its own writes back?
- adjacent contracts: `distribution` (install/uninstall of the package itself), the
  doctor output for shared profiles
- evidence seam: isolated-home CLI tests (`tests/cli/setup.test.mjs`,
  `tests/cli/uninstall.test.mjs`) plus the release profile smoke
- not in scope: bundle defaults, manifest metadata, market index, Desktop support
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `docs/guides/66-standalone.md`
- earliest capture layer: `bsim setup` / `bsim uninstall` output and `setup.json`
