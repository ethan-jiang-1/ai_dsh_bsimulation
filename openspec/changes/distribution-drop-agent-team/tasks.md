# Tasks

## 1. Package and smoke

- [x] 1.1 Remove the two experimental peer deps and the `agent-team` keyword; verify `package.json` parses and the pack gate accepts the manifest.
- [x] 1.2 Keep the official-profile refusal and update its reason/docs; verify the setup/doctor/start conflict tests still pass.
- [x] 1.3 Update the profile smoke's required/stale rows and verify the unit/keyless smoke.

## 2. Manual and docs

- [x] 2.1 Update `checks/release/export-dist.mjs` and regenerate `_dist/安装手册.md`; verify the manual shows the preset rows and no team rows.
- [x] 2.2 Update `packages/bizsim-pack/README.md`, `docs/guides/67`, `docs/guides/68`, `docs/guides/62`, `docs/guides/66`, and `docs/decisions.md`; verify docs-links/terms.
- [x] 2.3 Run `pnpm verify` (including pack-install) and `pnpm test`; record the actual result.

## Delivery Record

- 外部行为: the pack no longer depends on the experimental team packages; `--dump-config` has the preset rows and `bizsim-hitl-answerer`, no team rows; the official profile is still refused for disabling `tool-subagent*`.
- 影响面: package manifest, profile smoke, generated manual, README/guides/decisions; no state format change.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify` PASS (17 gates, including `pack-artifact` and `pack-install`); `pnpm test` 1010 pass; `node checks/release/export-dist.mjs --allow-dirty` regenerated `_dist/安装手册.md` and `checks/release/artifact-manifest.json`; `pnpm openspec:check` PASS.
- 未执行的检查: none; the full verify/test pack-install ran. `export-dist` used `--allow-dirty` because the landing tree was dirty; the generated manual is committed with the change.

## Deviation Register

- none: implemented as proposed; the one-of-two refusal remains for the official profile's `tool-subagent*` disablement.
