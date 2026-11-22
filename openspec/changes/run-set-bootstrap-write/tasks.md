# Tasks

## 1. Lock the bootstrap write

- [x] 1.1 Red: `tests/cli/init-workspace.e2e.mjs` :: `a dangling run-set bootstrap symlink is not followed`
- [x] 1.2 `ensureRunsDir` and `writeRunSetMarker` refuse a symlink leaf; keep regular files
- [x] 1.3 Add the `docs/spec-trace.md` row before the archive (the requirement merges then)
- [x] 1.4 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim init` on a workspace with a dangling `runs/.gitignore` fails and the outside
  path stays absent; a normal init still writes both files
- [x] 2.2 Falsifier: restore the bare write; the named regression goes red and the outside path appears

## Delivery Record

- 外部行为: `bsim init` refuses a symlink at `runs/.gitignore` or `runs/.bizsim.json` by name before any write and never creates a file outside the workspace; a normal first run still writes both files once, and an existing regular file is kept.
- 影响面: `packages/bizsim-pack/src/lib/case-create.mjs`, `tests/cli/init-workspace.e2e.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：`bsim init` 跟随悬空 symlink，项目外出现 `*`/marker；修复后 e2e 绿，init/adopt/new-case/cockpit 98/98；`wx` + EEXIST 再 lstat 拒绝。`pnpm test` 全 lane 仅 release-record（重切后绿）。
- 证据坐标: `tests/cli/init-workspace.e2e.mjs` :: `a dangling run-set bootstrap symlink is not followed`
- 先红检查: the write follows the link and the outside path appears
- 未执行的检查: none

## Deviation Register

- none: no deviation
