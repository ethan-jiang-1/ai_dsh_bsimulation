# Tasks

## 1. One renderable-run predicate

- [x] 1.1 Red: `tests/lib/host/host-workspace.spec.mjs` :: `the host and the cockpit agree on what a run bundle is`
- [x] 1.2 Add `isRenderableRun` to `lib/read.mjs`; delegate `projection.isRunDir` to it
- [x] 1.3 Replace the host's local `isRunDir` with the shared predicate
- [x] 1.4 Make the host fixture helper write both files
- [x] 1.5 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: a state-only directory is refused by `POST /bizsim/session/enter` and the
  projection; a complete run binds and renders
- [x] 2.2 Falsifier: restore the host's one-file predicate; the named regression goes red

## Delivery Record

- 外部行为: a session may bind only a renderable run bundle (`state.json` + `RUN_RECORD.md`); a state-only directory is refused by the host and the cockpit alike, while a complete run keeps binding and rendering. The protected-root refusal rule still uses its spec-defined `state.json` probe.
- 影响面: `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-directory.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：host 对只有 state.json 的目录答 true、cockpit 答 false；修复后 host 11/11、cockpit 三个 suite 90/90；`isRenderableRun` 成为唯一 owner；`pnpm test` 全 lane 仅 release-record（重切后绿）。
- 证据坐标: `tests/lib/host/host-workspace.spec.mjs` :: `the host and the cockpit agree on what a run bundle is`
- 先红检查: the host answers true for a state-only directory the cockpit answers false
- 未执行的检查: page observation (the host path is covered deterministically)

## Deviation Register

- none: no deviation
