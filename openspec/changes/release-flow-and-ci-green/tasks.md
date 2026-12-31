# Tasks

## 1. dsh-page 探针 wait 回归

- [x] 1.1 在 76975e50c 的 page-replay diff 里逐 hunk 定位哪一处 wait 让 direct brief 找不到
- [x] 1.2 修 `probes/e2e/page-replay.ts` 的 wait（恢复 settle 语义），`pnpm test:page:dsh` 本地 PASS
- [x] 1.3 给 wait 回归加 guard（测试或断言）

## 2. annotated tag 的 CI checkout

- [x] 2.1 workflow 在 tag checkout 后补拉 annotated tag 对象
- [x] 2.2 tag CI 的 `verify --strict-warnings` 不再报 lightweight tag

## 3. whole-client reconnect 间歇失败

- [x] 3.1 取证/复现 `dsh-whole-client-reconnect.vitest.ts` 的 bound vs idle
- [x] 3.2 修（client 状态机或测试时序），并加 guard

## 4. release:preflight 瘦身 + 顺序

- [x] 4.1 `checks/release/preflight.ts` 步骤改为发布事实（page-evidence、verify --strict-release、export-dist --check、openspec:audit、home-canary、upgrade-smoke×2），删 test/coverage/openspec:check/release:smoke 重复
- [x] 4.2 `tests/checks/release/release-status.test.ts` 从 package.json 版本推期望
- [x] 4.3 `docs/distribution/release.md` Cutting a release 顺序重写

## 5. 0.7.6 切版

- [x] 5.1 版本 bump + CHANGELOG + snapshot 同步 + release:status
- [x] 5.2 export-dist（fresh `tsc -b --force`）→ commit cut → mutant baseline → tag 0.7.6
- [x] 5.3 0.7.6 tag CI：client-and-mutants / dsh-page 转绿，keyless 仍红于 export-dist --check（由 §6 的 0.7.7 修复）

## 6. 0.7.6 → 0.7.7 迭代

- [x] 6.1 0.7.6 tag CI：client-and-mutants / dsh-page / windows 转绿，keyless 仍红于 export-dist --check
- [x] 6.2 根因：bisect 期间在旧提交上构建留下的 lib/types 旧 .d.ts（multi-period-cashflow）泄漏进 0.7.6 tarball（1102547 vs 1100112）
- [x] 6.3 修：build 清理 lib/types（cleanBuildOutputs）；0.7.7 重切 → 339 文件 / 1100112 字节
- [x] 6.4 0.7.7 tag CI 全绿（run 53036946015）

## Delivery Record

- 外部行为: 0.7.7 tag CI 绿；pnpm release:preflight 只跑发布事实、可在 tag 前判定；dsh-page 本地 PASS
- 影响面: `.github/workflows/release-canary.yml`, `README.en.md`, `README.md`, `_dist/安装手册.md`, `checks/mutants/baseline.json`, `checks/release/artifact-manifest.json`, `checks/release/preflight.ts`, `docs/distribution/pack-conformance.md`, `docs/distribution/release.md`, `docs/engineering/evaluation.md`, `docs/engineering/repo-hygiene.md`, `openspec/changes/release-flow-and-ci-green/.openspec.yaml`, `openspec/changes/release-flow-and-ci-green/review-binding.json`, `openspec/changes/release-flow-and-ci-green/tasks.md`, `package.json`, `packages/bizsim-pack/CHANGELOG.md`, `packages/bizsim-pack/package.json`, `probes/e2e/page-replay.ts`, `snapshots/session/lead-bsim-init/workspace.expected/runs/.bizsim.json`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/RUN_RECORD.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/state.json`, `snapshots/surface/assembled.json`, `tests/checks/e2e/wait-for-condition.test.ts`, `tests/checks/release/canary-job-prerequisites.test.ts`, `tests/checks/release/declaration-build-determinism.test.ts`, `tests/checks/release/release-status.test.ts`, `tests/contracts/dsh-whole-client-reconnect.vitest.ts`, `tests/fixtures/cockpit/projection-wire-snapshot.json`, `tools/build/pack.ts`, `tools/openspec/archive-change.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate/ci 配置与探针时序
- 选层理由: 定向 vitest + 真实 dsh-page 探针 + tag CI，是看到这些回归的最低真实层
- 台阶: n/a
- 实际跑了什么: pnpm verify:fast（30 gates）；pnpm test:page:dsh（PASS）；pnpm export-dist -- --check（PASS）；定向 vitest（release-status、page-evidence、wait-for-condition、canary-job-prerequisites、reconnect）；pnpm release:preflight --previous-ref 0.7.6（7 步 PASS）；0.7.7 tag CI 53036946015 全绿（keyless、client-and-mutants、dsh-page、windows）
- 证据坐标: runtime/logs/release-preflight-0.7.7-r3.log；runtime/reports/verify/2026-12-31T20-51-33-478Z.json（32 gates）；0.7.7 tag CI run 53036946015（success）；0.7.7 tag = 7eb3bad73
- 先红检查: 0.7.5 tag CI 三项红（dsh-page、lightweight tag、reconnect）；page-replay 在 76975e50c 的 bisect
- 未执行的检查: test:coverage（R-053：不是 release gate）
- 删除项: preflight 的 test:coverage/test、openspec:check 重复、release:smoke 的 mutants 重跑（同一棵树不再重复证明）

## Deviation Register

- none: 无偏差
