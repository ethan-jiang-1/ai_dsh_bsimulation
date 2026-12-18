# Tasks

## 1. Vendor pin, manifest, and gate row source

- [ ] 1.1 Clean-sync `vendor/dsh` to `dsh-v0.3.0-rc.4`; set `vendor/MANIFEST.json` tag/commit; confirm the 24 `reviewedUpgradeGuides` directories are unchanged and record the three new guides reviewed inside `v0.3.0-rc.2`
- [ ] 1.2 Move the hard-coded host tag in `checks/gates/vendor.ts` and the `checks/gates/pack.ts` fallback to rc.4
- [ ] 1.3 Extend the pack gate's vendor row-id source to all bundle patch files declared by the base/web-app manifests (`web-app/cua.patch.yml` included); update the framework fixture and add a positive `ui-cua` row test

## 2. Pack composition and manifest baseline

- [ ] 2.1 Add `- id: ui-cua` + `config.enabled: false` to `packages/bizsim-pack/cordis.patch.yml` and include `web-app/cua.patch.yml` in the four hand-written composition helpers
- [ ] 2.2 Add composed-config regression assertions for the default-off `ui-cua` value and a user `enabled: true` override
- [ ] 2.3 Bump pack/root version to `0.7.3`, move `engines.dsh` to `>=0.3.0-rc.4 <0.4.0-0` and all peer floors to `>=0.3.0-rc.4`; keep Node/React ranges unchanged

## 3. Build, snapshots, release carriers, and docs

- [ ] 3.1 Install vendor/root dependencies and build the vendor artifacts and pack on rc.4
- [ ] 3.2 Re-record the surface snapshot and the session snapshot oracle that embeds `0.7.2`
- [ ] 3.3 Regenerate `checks/release/artifact-manifest.json` and `_dist/安装手册.md` via `pnpm export-dist`; update README, distribution docs, CHANGELOG, and host-pin references
- [ ] 3.4 Archive the two spec deltas and keep `pnpm openspec:check` green

## 4. Sighting

- [ ] 4.1 Real entry: install/start the pack in an isolated `DSH_HOME` profile on rc.4; confirm `--dump-config` has `ui-cua.config.enabled: false`, no unmatched-row warning, and no `cua`/`cua_run_code` tool for BizSim roles
- [ ] 4.2 Falsifier: restore the rc.2 `engines.dsh` range or drop the `ui-cua` override; the vendor/pack gates and composition contract tests go red

## Delivery Record

- 外部行为:
- 影响面:
- 验收面: L0
- 证据等级: deterministic test
- 失败类:
- 选层理由:
- 台阶:
- 实际跑了什么:
- 证据坐标:
- 先红检查:
- 未执行的检查:

## Deviation Register

- none: <reason> | <deviation + basis + landing place>
