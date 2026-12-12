# Tasks

## 1. 缓存完整性

- [x] 1.1 `tests/checks/release/canary-job-prerequisites.test.ts`：先加 BUG-720 断言（每个缓存块带 `native/system/packages/*/lib`、key 为 v3），对旧工作流跑红
- [x] 1.2 `.github/workflows/release-canary.yml`：三个缓存块补 `vendor/dsh/native/system/packages/*/lib`，key 升到 `vendor-build-v3-`
- [ ] 1.3 远端 `keyless` 观察：v3 首次 run 重新构建并 boot 通过

## 2. Sighting

- [ ] 2.1 Real entry: CI run 49005021229 的 keyless 红 → 修复后新 run 绿；记录 run id
- [ ] 2.2 Falsifier: 把缓存块里的 `native/system/packages/*/lib` 删掉（或 key 退回 v2）→ BUG-720 断言红

## Delivery Record

- 外部行为: 缓存命中时 `pack-install` 的干净 profile boot 不再因 `node-addon-system/lib` 缺失而 pending
- 影响面: `.github/workflows/release-canary.yml`、`tests/checks/release/canary-job-prerequisites.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CI 缓存完整性（恢复出的构建不完整）
- 选层理由: 缓存块是文本输入，`checks` lane 的确定性断言最便宜；更低一层（无守卫）对路径删除完全盲，更高一层（真缓存 run）成本高且不可本地复跑
- 台阶: n/a（非 pack 产品路径）
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/release/canary-job-prerequisites.test.ts`（旧工作流先红 2 failed → 修复后 8 passed）；`pnpm test:census`；`pnpm verify:fast`
- 证据坐标: CI run `49005021229` job `150730453714`（修复前 keyless 红）；断言输出见上
- 先红检查: 旧工作流缺 `native/system/packages/*/lib` 且 key 为 v2 → BUG-720 断言与 BUG-718 断言各 1 failed（2 failed / 6 passed）
- 未执行的检查: 完整 `pnpm verify`（本机 `verify:fast` 绿；`pack-install` 由 CI v3 run 观察）；`test:coverage`/`test:mutants`（本变更不触产品代码）

## Deviation Register

- none: 无偏差
