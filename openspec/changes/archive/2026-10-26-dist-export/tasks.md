# Tasks

## 1. Export and gate

- [x] 1.1 Add `checks/release/export-dist.mjs`: check artifact shape, pack into `_dist/`, generate the manual with version/name/date/baseline; verify the tarball is ignored and the manual appears.
- [x] 1.2 Add `.gitignore` rules and `package.json` `export-dist`; verify `git check-ignore` allows only the manual.
- [x] 1.3 Extend `checks/gates/release.mjs` with manual-row and tracked-path checks; verify a drifted manual and an extra tracked `_dist` file fail.

## 2. Docs and evidence

- [x] 2.1 Write `_dist/安装手册.md` from the generator with install/profile, standalone `--from-tarball`, data/compatibility, uninstall, and troubleshooting sections.
- [x] 2.2 Add tests for `distManualProblems`; verify valid/drifted fixtures.
- [x] 2.3 Update release guide, README, AGENTS layout/commands, and docs index; verify `pnpm verify`.

## Delivery Record

- 外部行为: `_dist/` contains the current tarball (ignored) and a generated tracked install manual; `pnpm export-dist` regenerates both; `release` gate checks the three identity rows and tracked paths.
- 影响面: `checks/release/export-dist.mjs`, `checks/gates/release.mjs`, `_dist/安装手册.md`, `.gitignore`, `package.json`, docs.
- 实际跑了什么: `pnpm export-dist` PASS; `pnpm verify` (13 gates) PASS; `pnpm test`; manual ignore check.
- 未执行的检查: npm publish, cross-version matrix, rc.3 host.

## Deviation Register

- The tarball is source-mode and includes `src/`, as documented in the pack README; this export does not add a build. The manual is Chinese, matching the handoff audience; docs remain English.
