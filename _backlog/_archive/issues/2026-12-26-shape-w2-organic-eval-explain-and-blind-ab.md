---
status: 已结
opened: 2026-12-26
type: Feature
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-evidence-harness，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-evidence-harness.md; AC2: merged — see _backlog/issues/2026-12-27-shape-evidence-harness.md; AC3: merged — see _backlog/issues/2026-12-27-shape-evidence-harness.md;
---

# Issue: Wave 2: L3.5 Eval 并行自然提问轨、explain-the-number、人类成对盲审导出与 E2E 进程/端口收口
> 2026-12-27 合并进 [`2026-12-27-shape-evidence-harness`](../../issues/2026-12-27-shape-evidence-harness.md)；本卡保留原文，仅作重定向。


## 问题与期望结果

源自已归档调研 [shape-data-and-evals-borrowing.md](../research/2026-12-26-shape-data-and-evals-borrowing/shape-data-and-evals-borrowing.md)（Track C，Owner Q3/Q4 拍板决议）：

1. 现有 29 条 Eval 切片存在喂题与天花板效应，尚无真实经营者自然表达的 `organic` 轨道与不剧透负向控制。
2. `probes/eval/run.ts` 缺少 `--pack-dir` / `--variant` / `--ablate` / `--pilot`、单 trial 崩溃隔离（ITT vs per-protocol 双口径）、跨 trial spread（中位数/IQR/稳定性分桶/`limiter` 归因）及 live transcript 技能读取核真。
3. 缺少针对「Schema 合法但可能胡说」的人类成对盲审 A/B 导出包。
4. `probes/eval/run.ts` 与 `probes/e2e/` 仍存在子进程组清理漏口、watchdog 直接 `process.exit(1)`、非原子端口分配、跨平台 Chrome 探测与空 `workspaceChip` 漏拦。

## 当前情况

- Wave 0.1 已修完 `--compare` manifest/negative-control、物化卫生扫描与偷窥 Minefield（`BUG-1203`–`BUG-1206`），当前 `self-check` 29/29 全绿。
- 尚未进入 `待落地`：需先设计 `organic` 题集目录结构、盲审导出包 schema 与无密钥测试替身。

## 未决问题

- `organic` 轨道的 `evalSetSha` 独立计算方案，保证不破坏旧 29 条切片的连续可比性。
- 有密钥 `--live` 基线采集预算与失败隔离测试（需覆盖 mock HTTP 错误与进程组超时强杀）。
- `probes/e2e/README.md` Feature-to-Probe 覆盖图粒度。

## 下一步

1. 起草 `organic` 轨道首批切片与人类盲审导出格式（可先在 `_backlog/research/` 外部或 `runtime/tmp/` 试跑样本）。
2. 补齐进程组/端口故障注入测试计划及 `## Change map` 后推至 `待落地`。

## 方案与取舍

- **Owner Q3 决议**：**并行新建 `organic` 轨道**，保留旧 29 条切片不动以维持 `evalSetSha` 连续性。
- **Owner Q4 决议**：遵循 [R-054](../../openspec/rejected/repo.md#r-054)，**一期只做人类成对盲审 A/B 导出包**；跨厂商双序校准 LLM Judge 仅在积累足够人类盲审真值语料（`TPR`/`TNR`/`Youden J`）后再另开二期，且始终为非阻塞 `show` 探针。
- 遵循 [R-046](../../openspec/rejected/cockpit.md#r-046)：真实 Chrome/DSH 浏览器探针继续留在 `probes/e2e/`，不并入 `pnpm test`。

## OpenSpec 落点

- capability: `none: probes/eval/ and probes/e2e/ are repository-side show harnesses`（待确认是否涉及 `skip_specs: true`）
- 入口: `pnpm probe:eval -- --track organic`, `--pilot`, `--ablate`, `--export-blind-ab`, `probes/e2e/`
- 看到: 双轨并行可比、ITT/per-protocol + spread/limiter 输出完整、随机打乱盲审包隐去变体名、子进程超时零孤儿进程
- 反例: `organic` 污染旧 `evalSetSha`、单 trial 崩溃中断整批、或 blind 导出泄漏 arm 身份
- 证据面: `tests/checks/eval/`, `tests/checks/e2e/`, `pnpm probe:eval -- --self-check`（有密钥基线另记）
- 明确不做: 一期不实现 LLM Judge，不将 Eval 设为阻塞 ship gate（`R-054`）

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-evidence-harness 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-evidence-harness 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-evidence-harness

## 验收标准

- AC1（草案）: 并行 `organic` 轨道落地且旧 29 条 `evalSetSha` 保持独立可比。
- AC2（草案）: `--pack-dir`/`--ablate`/`--pilot`、ITT/per-protocol 与 spread/limiter 汇总均有确定性单测覆盖。
- AC3（草案）: 人类成对盲审 A/B 导出包隐藏变体身份、附独立答案键，且子进程超时可回收整个进程组。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-evidence-harness 整张吸收（合并），不单独落 change)
