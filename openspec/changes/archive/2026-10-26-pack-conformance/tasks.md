# Tasks

## 1. Metadata and layout

- [x] 1.1 Add `icon.svg` and `locale/{en,zh}.json`; update `package.json` `icon`, `exports["./locale/*.json"]`, and `files`; verify `pnpm pack --dry-run` includes them.
- [x] 1.2 Extend the pack gate to require the icon, locale files, non-empty `meta.title`/`description`, and the locale export; verify a negative fixture fails.
- [x] 1.3 Rename `presets/<role>/agent.cordis.yml` to `preset.patch.yml` and update `dsh.bundle.patch`, tests, and active docs; verify no active reference to the old name remains.

## 2. Bundled skills

- [x] 2.1 Replace `customSkillDirs` with `bundledSkillDir` on all five presets; verify `--dump-config` shows the row.
- [x] 2.2 Run a real turn that asks the Lead to load the `intake` skill; verify the result comes from the installed pack's bundled path.

## 3. Data docs and no-write

- [x] 3.1 Add `## Data` and `## Compatibility` to the pack README, including the deliberate `bsim`/`bin/bsim`/manual/`setup.json` boundaries.
- [x] 3.2 Add a pack-tree hash diff to `profile-smoke` around tarball install, standalone setup, init, and uninstall; verify it passes.
- [x] 3.3 Run `pnpm verify`, `pnpm test`, and `pnpm openspec:check`; record the delivery.

## Delivery Record

- 外部行为: Pack display metadata is present; preset files are named `preset.patch.yml`; package skills are bundled; README states data planes; install/setup does not write the pack tree.
- 影响面: `packages/bizsim-pack/package.json`, `icon.svg`, `locale/*.json`, five `preset.patch.yml` files, pack/artifact gates, install smoke, preset tests, pack README, authoring docs.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (435 pass), `pnpm openspec:check` PASS, `pnpm run release:smoke` PASS with standalone uninstall, and a real turn loading `intake` from `.../profiles/bizsim/node_modules/dsh-bizsim-pack/presets/lead/skills/intake`.
- 未执行的检查: T4 replay fixture, cross-DSH-version matrix, client unload/locale unit tests, npm publish.

## Deviation Register

- The pack remains source-mode and includes `src/`; FAQ 24's built-artifact quality line is intentionally deferred. `bsim`/`bin/bsim` and the copied run manual remain as deliberate standalone/product-shape choices, documented in the README Data section.
