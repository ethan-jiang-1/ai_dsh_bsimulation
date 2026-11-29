---
status: 已定性
opened: 2026-11-29
review: agent
reviewed: 2026-11-29
reviewer: agent
review_note: 四项隔离 Spike 全部实测通过（TestClient 66 插件 4.42s、AgentLoop 197ms、单跑双算覆盖率、慢 E2E 分拣），已完整派生 4 张待落地 issue 卡供 goal 驱动落地。
---

# test-asset-rationality-and-dsh-native：逐项质疑并实证试探本仓现有测试资产的合理性：哪些看似慢/重的测试其实不可替代、哪些真正该降级或重构，以及 vendor/dsh 全部 7 件原生测试工具箱中哪些值得直接复用、如何低成本接入？

> 问题：逐项质疑并实证试探本仓现有测试资产的合理性：哪些看似慢/重的测试其实不可替代、哪些真正该降级或重构，以及 vendor/dsh 全部 7 件原生测试工具箱中哪些值得直接复用、如何低成本接入？
> 消费者：[2026-11-29-test-coverage-single-pass-and-timer-hygiene](../../_archive/issues/2026-11-29-test-coverage-single-pass-and-timer-hygiene.md)、[2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots](../../_archive/issues/2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots.md)、[2026-11-29-dsh-whole-client-test-harness](../../_archive/issues/2026-11-29-dsh-whole-client-test-harness.md)、[2026-11-29-e2e-demotion-and-fixture-cloning](../../_archive/issues/2026-11-29-e2e-demotion-and-fixture-cloning.md)
> 产出的卡：[2026-11-29-test-coverage-single-pass-and-timer-hygiene](../../_archive/issues/2026-11-29-test-coverage-single-pass-and-timer-hygiene.md)、[2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots](../../_archive/issues/2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots.md)、[2026-11-29-dsh-whole-client-test-harness](../../_archive/issues/2026-11-29-dsh-whole-client-test-harness.md)、[2026-11-29-e2e-demotion-and-fixture-cloning](../../_archive/issues/2026-11-29-e2e-demotion-and-fixture-cloning.md)
> 结论：主干保持 `node --test` 单 Runner 并通过四张独立卡落地「单跑双算覆盖率 + 宿主 `agent-loop-testkit`（197ms）与五大零变异盲区封堵 + 复用 `vendor/dsh` 现成 Vitest 的 66 插件 `TestClient.start` 整机测试轨（4.42s）+ CLI 矩阵与重复 spawn E2E 瘦身」；`static-shapes`、`recorded-turn-replay`、`pack-install` 保持真入口不动，旧 12 个 `hooksRuntime` 套件冻结增量不重写。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [test-asset-rationality-and-dsh-native.md](test-asset-rationality-and-dsh-native.md) | 主分析（活文档）：全仓测试资产合理性逐项质询、4 项自我纠偏、DSH 7 件原生测试工具取舍矩阵与路线 A/B 架构拍板 | 2026-11-29 |
| [2026-11-29-dsh-toolkit-and-asset-probes.md](2026-11-29-dsh-toolkit-and-asset-probes.md) | 时点实证记录：206 套件耗时拆解、DSH 7 件工具箱纯 Node 22 导入/启动实测、假 React/裸 sleep/变异体/探针清单 | 2026-11-29 |
| [2026-11-29-dsh-spikes-and-owner-plan.md](2026-11-29-dsh-spikes-and-owner-plan.md) | 第二轮隔离 Spike 实测：66 插件整机 TestClient.start（4.42s）、真 AgentLoop+BizSim（197ms）、单跑双算覆盖率与大户分拣 | 2026-11-29 |
