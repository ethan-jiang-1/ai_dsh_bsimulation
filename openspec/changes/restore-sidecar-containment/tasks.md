# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `restore refuses a symlinked or non-object archive sidecar` in `tests/lib/case/case-archive.spec.mjs` and observe RED
- [x] 1.2 Update `readOptionalJson` in `packages/bizsim-pack/src/lib/case-ops.mjs` with `lstatOrNull` symlink/file refusal and `parseJsonObject`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-245-restore-follows-symlink-or-non-object-sidecar` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `bsim restore <archived>` with symlinked and `null`/`[]`/scalar `.json` sidecar
- [x] 2.2 Falsifier: reverse patch in `BUG-245` causes `case-archive.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `restoreCase` / `bsim restore` 拒绝符号链接、非普通文件或 `null`/`[]`/标量 JSON 的归档 sidecar，报错 `invalid archive sidecar` 并保持归档目录不变；真实缺失 sidecar 仍正常回退。
- 影响面: `packages/bizsim-pack/src/lib/case-ops.mjs`, `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-245-restore-follows-symlink-or-non-object-sidecar.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/case/case-archive.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-245-restore-follows-symlink-or-non-object-sidecar`
- 证据坐标: `tests/lib/case/case-archive.spec.mjs :: restore refuses a symlinked or non-object archive sidecar`
- 先红检查: 修复前回归用例失败（未对 symlink/非对象 sidecar 抛错）；修复后全绿
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 2 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-245` in `case-ops.mjs`
