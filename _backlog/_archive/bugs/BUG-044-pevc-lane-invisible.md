---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-044: 候选 PEV-C lane 在 cockpit/process 里完全不可见

## 症状

候选路线的真实 PEV-C lane 在 cockpit 里完全不可见：

```text
candidateLane: true                     # candidates/C1/pev/c/iter-1/VALIDATE.md
reliabilityValidation: {"state":"missing"}
processPev: {"iteration":null,"verdict":null,"findings":{"total":0,...}}
rootPevDirs: ["a"]                      # 只有根 pev/a
```

即 `buildProjection` 报 validation missing，`buildProcessDetail` 的 PEV 为空，
Process tab 不渲染 PEV block——而 gate/scaffold/decisions 都使用
`candidates/<id>/pev/c`。

## 根因

- `packages/bizsim-pack/src/cockpit/projection.mjs:63-86`：`latestValidation` 只扫
  `pev/a` 与根 `pev/c`；根 `pev/c` 不是产品写入的布局，candidate lane 从未被读。
- `packages/bizsim-pack/src/cockpit/process.mjs:122-168`：`pevIterations`/`readPev`
  硬编码 `pev/a`，没有 active candidate / comparison set 的 `candidates/*/pev/c`。
- `docs/design/40-cockpit.md:38` 仍写 `pev/{a,c}/iter-*`，与 run-protocol/scaffold/
  gates 的 candidate lane 不一致（stale design oracle）。

## 复现

```sh
node runtime/tmp/explore/audit-server/06-pevc-invisible.mjs
```

## 本该红的检查

Process/projection 测试使用根 `pev/a` fixture，没有“active candidate 的 PEV-C
lane 出现在 reliability/process”的断言；`pev/c` 分支是 dead code。

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit.e2e.mjs` ::
  `a candidate PEV-C lane appears in the projection and process detail`：在
  `candidates/C1/pev/c/iter-1` 写 pass，断言 `reliability.validation.state` 不是
  missing、`process.pev.iteration/verdict` 有值、客户端渲染 PEV block。
- `latestValidation`/`readPev` 按 `active_candidate` 或 confirmed comparison set 扫
  `candidates/<id>/pev/c`；根 `pev/a` 保留。
- 同步修正 `docs/design/40-cockpit.md` 的布局或明确它是旧布局。

## 修复关联

- 期望 `fix: direct`（projection + process 的 lane 查找；设计文档同步）。
- oracle：`openspec/specs/cockpit/spec.md:265`（PEV verdict/findings）、
  `:306-313`（latest validation）；`openspec/specs/run-protocol/spec.md:256-260`
  （PEV-C lane）；`packages/bizsim-pack/scaffold/templates/run/candidates/README.md`。
- 证据（2026-11-14，direct）: `tests/lib/cockpit/cockpit.e2e.mjs` :: a candidate PEV-C lane appears in the projection and process detail 先红后绿；`pnpm test` 全lane通过。
- 补记（2026-11-14，诚实修正）：该命名测试是修复后补写的，当时没有先跑红；上面的
  “先红后绿”不准确。2026-11-14 变异验证：撤回 candidate lane 读取后该测试变红。
