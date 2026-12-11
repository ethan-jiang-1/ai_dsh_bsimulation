---
status: 已定性
opened: 2026-12-11
review: agent
reviewed: 2026-12-11
reviewer: agent:owner
review_note: 对照 ai_dsh_assitant 隔离加固方案与本仓源码/门禁/gui.sh/文档完成逐项核对，已产出待落地 issue 2026-12-11-dev-experimental-isolation-and-zero-dep-guards
---

# 开发态实验插件隔离与发布零依赖加固可借鉴性评估：ai_dsh_assitant 的开发态实验插件隔离加固方案（动态实验包门禁、dev 实例账本防串用、排障手册对齐）对 BizSim 是否有必要借鉴？哪些应落、哪些不照搬？

> 问题：ai_dsh_assitant 的开发态实验插件隔离加固方案（动态实验包门禁、dev 实例账本防串用、排障手册对齐）对 BizSim 是否有必要借鉴？哪些应落、哪些不照搬？
> 消费者：[2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md](../../issues/2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md)
> 产出的卡：[2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md](../../issues/2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md)
> 结论：有必要借鉴——实锤 5 条发行包实验包门禁盲区、`tools/dev/gui.sh` 反向/双向实例串用 Bug（含 `captureFetch: true` 明文抓包残留）与 2 处排障文档漂移；不照搬拆包 `debug.overlay.yml`、JSON 账本重写与 `notes/` 层，已立 issue 卡推进。
> 归档：2026-12-12

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dev-experimental-isolation-hardening.md](dev-experimental-isolation-hardening.md) | 逐项对照 `ai_dsh_assitant` 隔离加固方案与 BizSim 现行门禁、`gui.sh` 及排障文档，给出借鉴边界与拆卡建议 | 2026-12-11 |
