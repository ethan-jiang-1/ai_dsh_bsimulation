# Tasks

## 1. dsh-page 探针 wait 回归

- [ ] 1.1 在 76975e50c 的 page-replay diff 里逐 hunk 定位哪一处 wait 让 direct brief 找不到
- [ ] 1.2 修 `probes/e2e/page-replay.ts` 的 wait（恢复 settle 语义），`pnpm test:page:dsh` 本地 PASS
- [ ] 1.3 给 wait 回归加 guard（测试或断言）

## 2. annotated tag 的 CI checkout

- [ ] 2.1 workflow 在 tag checkout 后补拉 annotated tag 对象
- [ ] 2.2 tag CI 的 `verify --strict-warnings` 不再报 lightweight tag

## 3. whole-client reconnect 间歇失败

- [ ] 3.1 取证/复现 `dsh-whole-client-reconnect.vitest.ts` 的 bound vs idle
- [ ] 3.2 修（client 状态机或测试时序），并加 guard

## 4. release:preflight 瘦身 + 顺序

- [ ] 4.1 `checks/release/preflight.ts` 步骤改为发布事实（page-evidence、verify --strict-release、export-dist --check、openspec:audit、home-canary、upgrade-smoke×2），删 test/coverage/openspec:check/release:smoke 重复
- [ ] 4.2 `tests/checks/release/release-status.test.ts` 从 package.json 版本推期望
- [ ] 4.3 `docs/distribution/release.md` Cutting a release 顺序重写

## 5. 0.7.6 切版

- [ ] 5.1 版本 bump + CHANGELOG + snapshot 同步 + release:status
- [ ] 5.2 export-dist（fresh `tsc -b --force`）→ commit cut → mutant baseline → tag 0.7.6
- [ ] 5.3 tag CI 绿（keyless、client-and-mutants、real DSH page）

## Delivery Record

- 外部行为: 0.7.6 tag CI 绿；pnpm release:preflight 只跑发布事实、可在 tag 前判定；dsh-page 本地 PASS
- 影响面: probes/e2e/page-replay.ts, checks/release/preflight.ts, tests/checks/release/release-status.test.ts, docs/distribution/release.md, .github/workflows/release-canary.yml
- 验收面: L0
- 证据等级: deterministic test
- 失败类:
- 选层理由:
- 台阶: n/a
- 实际跑了什么: 待填（实施后）
- 证据坐标:
- 先红检查:
- 未执行的检查: 待填（实施后）
- 删除项: preflight 的 test:coverage/test、openspec:check 重复、release:smoke 的 mutants 重跑（同一棵树不再重复证明）
- 归属文件:

## Deviation Register

- none: 无偏差
