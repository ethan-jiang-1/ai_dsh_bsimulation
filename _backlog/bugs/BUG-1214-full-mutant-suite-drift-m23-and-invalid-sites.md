---
status: 调查中
opened: 2026-12-27
severity: P1
source: gate
fix: none
family: none
---

# BUG-1214: 全仓变异测试 5 处失败（M23 存活 + M29/M43/M57/M75 变异点失效）

## 症状

在 `fe0e579d` 执行 `pnpm release:smoke`（第二步 `checks/mutants/run.ts`）或 `pnpm test:mutants` 退出码为 `1`，输出 `mutants: 84/89 killed`（1 条 `SURVIVED` + 4 条 `INVALID`）：

- `SURVIVED M23`: `rerun history symlink guard dropped`（`packages/bizsim-pack/src/lib/write.ts`，测试 `tests/lib/run/failure-rerun.e2e.ts`）
- `INVALID M29`: `cockpit finalRoute symlink containment catch removed`（`packages/bizsim-pack/src/cockpit/routes.ts`，expected 1 occurrence, found 2）
- `INVALID M43`: `charts parseEffect concatenates unrelated digits in prose`（`packages/bizsim-pack/src/client/decision/charts.tsx`，expected 1 occurrence, found 0）
- `INVALID M57`: `decision-studio WhatIfLab skips overrides reset when switching runPath`（`packages/bizsim-pack/src/client/decision/studio-labs.tsx`，expected 1 occurrence, found 0）
- `INVALID M75`: `retry-breaker guard blocks read-only exempt inspection tools while tripped`（`packages/bizsim-pack/src/host/retry-breaker.ts`，expected 1 occurrence, found 0）

违反 `CHARTER.md` §11 / §14 与 `openspec/rejected/repo.md#r-053`（全部 curated mutants 必须保持唯一锚点并被真击杀，`0 SURVIVED`、`0 INVALID`）。

## 根因

- **`M23` 存活（`rotateRunIterationDirs` in `packages/bizsim-pack/src/lib/write.ts` & `tests/lib/run/failure-rerun.e2e.ts`）**：`7228e3ab` 为 `rotateRunIterationDirs` 新增了 `options.snapshotFiles` 路径校验（对 `${historyRel}/${rel}` 调用 `assertRealPath`）。`tests/lib/run/failure-rerun.e2e.ts` 使用的 `atSimulated()` 夹具已自带 `basis/BASIS.md`（位于 `snapshotFiles` 内），导致删掉主防护 `assertRealPath(runDir, historyRel, ...)` 时被后续快照校验遮蔽而仍能变红，**`snapshotFiles` 为空 / 无 `basis/` 的 rerun 路径对 `history/` 符号链接的直接防护失去独立回归覆盖**（此根因待进入 `修就绪` 时用独立无 `basis/` 夹具实测验证）。
- **`M29` / `M43` / `M57` / `M75` 失效（`checks/mutants/run.ts`）**：后续重构（`0f4607eb` 改 `routes.ts`、`0cfdb518` 改 `charts.tsx`、`9258ddd5` 改 `studio-labs.tsx`、`9fca3b3c` 改 `retry-breaker.ts`）变更了变异点附近的源码形状；由于日常 `verify:closeout` 与 `pre-push` 仅在改到对应文件且显式执行 `--changed-since` 时运行局部变异，全量 `pnpm test:mutants` 延迟到 release/CI，造成 `from` 字面片段失配（`found 2` / `found 0`）。
- **边界（boundary）**：以上 5 个文件在 `7ba9f75c..fe0e579d` 均未改动（`pnpm test:mutants --changed-since 7ba9f75c` 实测 `22/22 killed`）；本次仅立卡记录，不借删减或放宽变异点掩盖问题（遵守 `openspec/rejected/repo.md` `R-052`、`R-053`、`R-061`）。

## 复现

在 `fe0e579d` 运行：

```sh
pnpm test:mutants
# 或 pnpm release:smoke
```

退出码 `1`，输出 `mutants: 84/89 killed`（`SURVIVED M23`, `INVALID M29/M43/M57/M75`）。

## 本该红的检查

`pnpm test:mutants`（`checks/mutants/run.ts`）本身即红灯面，但在 `7228e3ab`、`0f4607eb`、`0cfdb518`、`9258ddd5`、`9fca3b3c` 落地时未触发对应文件的变异锚点核查（全量变异延迟至 CI / release），导致 1 条真存活变异与 4 条失配锚点累积至 `pnpm release:smoke` 才暴露。

## 修复编组

- 编组: solo（进入 `修就绪` 诊断后确认是否拆分 `M23` 回归用例与 `M29/M43/M57/M75` 锚点同步）
- 共同契约: <cluster only>
- 同组: <cluster only>
- 不并组: <optional>

- 类别: pending（`修就绪` 时对照 `probes/analyze/defect-families.json` 与 `pnpm probe:defect-class --card BUG-1214` 登记）
- 第几轮: pending
- 前提证伪: pending
- 升格: pending
- 升格资产: pending
- 局部补丁理由: pending

## 修好判据

- 永久回归: `tests/lib/run/failure-rerun.e2e.ts` :: 无 `snapshotFiles`/无 `basis/` 夹具下 `history/` 符号链接被 `rotateRunIterationDirs` 主校验直接拒绝（击杀 `M23`），且 `checks/mutants/run.ts` 中 `M29`、`M43`、`M57`、`M75` 的唯一锚点对齐现行源码并全数被对应公开契约测试击杀；`pnpm test:mutants` 全量返回 `89/89 killed`（`0 SURVIVED`, `0 INVALID`）。

## 红绿证据

<!-- 待进入 `修就绪` / `已落修` 后补齐先红/后绿/`prove-red` 反向补丁 -->
- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `checks/mutants/run.ts`
- `packages/bizsim-pack/src/lib/write.ts`
- `tests/lib/run/failure-rerun.e2e.ts`
- `packages/bizsim-pack/src/cockpit/routes.ts`
- `packages/bizsim-pack/src/client/decision/charts.tsx`
- `packages/bizsim-pack/src/client/decision/studio-labs.tsx`
- `packages/bizsim-pack/src/host/retry-breaker.ts`
- fix change: none（待排查排期后通过 OpenSpec fix change 落地）
