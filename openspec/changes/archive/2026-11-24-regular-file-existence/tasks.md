# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions (`tests/lib/gates/artifact-gates.spec.mjs :: structure fails when a required path is a directory instead of a regular file`; `tests/lib/cockpit/cockpit-process.spec.mjs :: the process and projection documents report a directory artifact as unreadable instead of throwing`) and observe RED
- [x] 1.2 Add `caseFiles.kind` and `isArtifactReadError` to `packages/bizsim-pack/src/lib/read.mjs`, use `kind` in `checkStructure`'s required loop with an early return, and classify artifact errors in the cockpit builders
- [x] 1.3 Re-run the affected suites and record the new test counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'structure')` with a required path replaced by a directory, and `buildProjection`/`buildProcessDetail` with `decisions/DECISIONS.md` as a directory
- [x] 2.2 Falsifier: revert the `kind` loop or `isArtifactReadError`; the named regression goes red

## Delivery Record

- 外部行为: `bsim check <run> --gate structure` 现在只把常规文件当作必需工件存在——目录等类型以 `<rel> is a directory, not a regular file` 失败且不再让后续读取崩溃；Cockpit 的 projection/process 对不可读工件（如 `decisions/DECISIONS.md` 是目录）返回带路径名的 `errors` 而不抛 `EISDIR`；健康案例的门禁裁决与payload不变。
- 影响面: `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs`, `node --test tests/lib/cockpit/*.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs` (210/210), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- 先红检查: 两个新回归在修复前失败（门禁对目录仍 PASS；两个 builder 抛 `EISDIR`），修复后全绿
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮收尾统一执行）
- 审查修正: 独立审查（subagent `d05cfe37`，CHANGES-REQUIRED）指出 `isArtifactReadError` 会把带 `code` 的 `TypeError` 当成工件错误，且 `kind()` 只把 ENOENT/ENOTDIR 归为 missing；已在同一 change 内要求 fs 错误同时带 `syscall`、把 EACCES/EPERM 归类为 `unreadable`、删掉 process 里残留的裸 catch、并让 `pendingHitl` 的 `due`/`route` 在无 errors sink 时也不抛

## Deviation Register

- none: scoped to `BUG-258` and `BUG-269` within the typed-existence contract
