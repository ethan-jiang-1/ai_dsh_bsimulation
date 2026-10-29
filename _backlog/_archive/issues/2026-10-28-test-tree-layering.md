# Issue: 测试树与 helper 分层（A− Phase 1）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`tests/lib/` 的 43 个 `*.test.mjs` 全部平铺，`tests/helpers/run.mjs` 519 行同时承担
run、basis、assessment、panel、PEV、candidate、final 的构造。文件名和 README 地图
能缓解发现成本，但目录本身仍把 43 个 seam 一次性暴露；`docs/spec-trace.md` 的 proof
路径也把平铺结构固化。

期望：按 concern 把 `tests/lib` 分到 7 个子目录；把 `run.mjs` 拆成
`tests/helpers/bundle/*` 的薄模块，`run.mjs` 只做 barrel；新增 layout 守卫，更新
proof 路径与测试地图。行为、测试数量和产品代码不变。

## 当前情况

- 43 个 `tests/lib/*.test.mjs`；`tests/lib/README.md` 是 concern 地图。
- `tests/helpers/run.mjs` 519 行，导出 run/basis/assessment/panel/PEV/candidate/final/frame 构造。
- `docs/spec-trace.md` 的 proof 路径直接写 `tests/lib/<file>.test.mjs`。
- `package.json` 的 test glob 是 `tests/lib/*.test.mjs`。
- 当前 585 tests；spec-trace 1:1；verify 13 gates。

## 方案与取舍

- 11 组 → 7 个目录：`state/`、`gates/`、`evidence/`、`case/`、`host/`、`cockpit/`、`core/`。
- 保持文件名和测试名不变，只改目录；用脚本迁移并让 spec-trace 测试兜底。
- `run.mjs` 拆为 `bundle/{env,basis,assessment,panel,candidate,final,frame,advance}.mjs`；
  `run.mjs` re-export 原有 API，43 个 suite 的 import 不改。
- 新增 `tests/README` 的目录地图守卫与 helper 地图守卫；不移动测试内容、不改断言。
- 不做：不重写测试、不改产品代码、不拆 `run-protocol`。

## 验收标准

- `tests/lib/` 下没有 `.test.mjs` 平铺；7 个目录覆盖全部 43 个 suite。
- `tests/helpers/run.mjs` 只保留 re-export；每个 bundle 模块只承担一个 artifact family。
- `docs/spec-trace.md` 的 43 条 lib proof 路径更新；`spec-trace` 1:1 通过。
- `pnpm test` 仍为 585；`pnpm verify` 13 gates；无产品行为变化。
- layout/map 守卫在新增平铺文件或漏登记时变红。

## Change map
- change_count: 1
- changes: `2026-10-28-test-tree-layering`
- why_this_many: 测试树、helper 拆分和地图守卫共享同一验收和同一组测试；没有独立 capability/landing 边界。
- not_split_because: 按文件或按目录拆会制造无独立验收的 change；一次迁移才能保持 proof 路径一致。
- landing_order: `2026-10-28-test-tree-layering`

## 落地关联

- change: `2026-10-28-test-tree-layering` (archived 2026-10-28)
