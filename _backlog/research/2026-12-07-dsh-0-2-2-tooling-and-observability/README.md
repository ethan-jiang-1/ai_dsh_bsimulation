---
status: 调研中
opened: 2026-12-07
---

# dsh-0-2-2-tooling-and-observability：DSH v0.2.2-rc.5 测试、探针、检测、端到端与日志侦测能力盘点与借鉴评估

> 问题：升级到 vendor/dsh dsh-v0.2.2-rc.5 后，DSH 侧有哪些测试、探针、静态检测、端到端、日志与运行态侦测手段可以借鉴进 ai_dsh_bsimulation，哪些应当引入、哪些应当克制？
> 消费者：[2026-12-07-dsh-0-2-2-detective-tooling-and-routes](../../issues/2026-12-07-dsh-0-2-2-detective-tooling-and-routes.md)
> 产出的卡：[2026-12-07-dsh-0-2-2-detective-tooling-and-routes](../../issues/2026-12-07-dsh-0-2-2-detective-tooling-and-routes.md)
> 结论：—
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-0-2-2-tooling-and-observability.md](dsh-0-2-2-tooling-and-observability.md) | 本仓现状与 7 大盲区盘点 + `vendor/dsh` (`dsh-v0.2.2-rc.5`) 五大能力域实证拆解 + P0/P1/P2 借鉴路线与克制清单 | 2026-12-07 |
| [2026-12-07-detective-qa-deep-dive.md](2026-12-07-detective-qa-deep-dive.md) | 侦探式 QA 与 Agent 质控深挖：以本仓 608 例逃逸缺陷反推 DSH 内部八大最优侦测武器、深度排雷清单与“最优六招”组合 | 2026-12-07 |
| [2026-12-07-minimal-smooth-landing-plan.md](2026-12-07-minimal-smooth-landing-plan.md) | 做减法后的落地收敛：实证 BUG-480..BUG-617（0.2.1 & 0.2.2）逃逸样本与盘上已构建产物，收敛为 4 块零新依赖、极顺滑的 `tools/tests/probes/checks` 落地拼图 | 2026-12-07 |
