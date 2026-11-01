# Tasks

## 1. Profile surface

- [x] 1.1 `scripts/bsim/commands/setup.mjs`: read back `dsh.profile.bundles`
  after install; fail if the pack is absent; no reset; no `--profile desktop`.
- [x] 1.2 `scripts/bsim/commands/doctor.mjs`: report dependency/roster/installed
  identity/workspace/run set; no false green.
- [x] 1.3 `scripts/bsim/commands/start.mjs`: keep the thin bootstrap; document
  `--home`/`--workspace`.
- [x] 1.4 Tests: clean-home setup/doctor/start; removed `--data`; no desktop.

## 2. Manual and README

- [x] 2.1 `checks/release/export-dist.mjs`: generate the plugin-product manual
  (product form, install surfaces, profile read-back, workspace, first run,
  data, upgrade, troubleshooting); keep version/package/baseline rows.
- [x] 2.2 `README.md`: product = pack + launch profile; workspace; run bundle;
  current tarball/self-hosted install; no `--from-default-profile` first step;
  no false "page knows" claim.
- [x] 2.3 `packages/bizsim-pack/README.md`: same model; commands and data card.
- [x] 2.4 `pnpm export-dist`; run the manual commands on a clean home.

## 3. Vocabulary and rename

- [x] 3.1 `docs/CONTEXT.md`, `CONTEXT-MAP.md`, `docs/design/10-architecture.md`,
  `80-case-data.md`, `50-run-state.md`, `70-feedback-and-traces.md`,
  `docs/00-index.md`, `AGENTS.md`, `CHARTER.md`, guides 61/62/65/66/67.
- [x] 3.2 `packages/bizsim-pack/workspace/` → `scaffold/`; update
  `package.json files`, `ASSETS_SURFACE`, `checks/gates/workspace.mjs`,
  `initRun`, tests, docs.
- [x] 3.3 lead preset + run manual: project root = workspace, current directory
  = run, write only the run; user AGENTS takes precedence.
- [x] 3.4 `docs/decisions.md` D90/D89 amendment; T-006 resolve/re-scope.

## 4. Contracts and gates

- [x] 4.1 `deployment`/`distribution` deltas; `docs/spec-trace.md` rows.
- [x] 4.2 terminology/doc-contract/manual-section/command checks; no
  `--profile desktop`; no old case root.
- [x] 4.3 `pnpm verify`, `pnpm test`, `pnpm openspec:check`, `pnpm export-dist`.

## 5. Closeout

- [x] 5.1 Fill Delivery Record from actual output; list unrun page/model checks.
- [x] 5.2 Archive with `--issue` and close the card if all changes are archived.
- [x] 5.3 Do not claim page or human evidence that was not collected.

## Delivery Record

- 外部行为: `bsim setup` now fails if the pack did not become a
  `dsh.profile.bundles` layer; README and the generated `_dist/安装手册.md`
  describe the plugin product, the tarball/self-hosted install surface (no
  Plugins page/Desktop claim), workspace resolution, data ownership and
  upgrade/uninstall; the pack asset directory is `scaffold/`; the data card,
  glossary, architecture and guides use workspace/run set/run bundle; version
  0.3.0.
- 影响面: `README.md`, `packages/bizsim-pack/README.md`,
  `checks/release/export-dist.mjs`, `_dist/安装手册.md`,
  `packages/bizsim-pack/workspace/` → `scaffold/`, `package.json`,
  `src/lib/{paths,pack-id,init,manual}.mjs`, `checks/gates/{workspace,pack}.mjs`,
  `checks/release/artifact.mjs`, `docs/**`, `AGENTS.md`, `CHARTER.md`,
  `CONTEXT-MAP.md`, `docs/decisions.md`, `docs/spec-trace.md`.
- 实际跑了什么: `pnpm test` 800 pass / 0 fail; `pnpm verify` 13 gates PASS;
  `pnpm openspec:check` PASS; `pnpm export-dist` produced
  `dsh-bizsim-pack-0.3.0.tgz` + `安装手册.md`.
- 未执行的检查: real page/session probe (no built client); real model turn;
  Desktop; npm/Plugins-page publication; sandbox write-boundary probe.

## Deviation Register

- npm/Plugins page: not published; README/manual explicitly say the current
  release is tarball/self-hosted. Not a defect, a stated limitation.
- page/model evidence: not collected in this environment; no page claim.
