# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable` in `tests/lib/cockpit/reachability.spec.mjs` and observe RED
- [x] 1.2 Update `readRunSettingsResult` in `packages/bizsim-pack/src/lib/run-settings.mjs` to reject symlinks/non-regular files and parse via `parseJsonObject`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-234-run-settings-accepts-null-and-symlink` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `readRunSettingsResult` / `GET /bizsim/run-settings` with `null`, `[]`, and symlinked `_run-settings.json`
- [x] 2.2 Falsifier: reverse patch in `BUG-234` causes `reachability.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `readRunSettingsResult` 在 `runs/_run-settings.json` 为 `null`/`[]`/标量 JSON 或符号链接/非普通文件时返回 `{ ok: false, absent: false, code: 'settings-unreadable' }`；真实缺失仍返回 `absent: true` + 默认值。
- 影响面: `packages/bizsim-pack/src/lib/run-settings.mjs`, `tests/lib/cockpit/reachability.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-234-run-settings-accepts-null-and-symlink.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/reachability.spec.mjs tests/lib/run/run-settings.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-234-run-settings-accepts-null-and-symlink`
- 证据坐标: `tests/lib/cockpit/reachability.spec.mjs :: readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable`
- 先红检查: 修复前回归用例失败（`expected null to fail: true !== false`）；修复后全绿
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 2 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-234` in `run-settings.mjs`
