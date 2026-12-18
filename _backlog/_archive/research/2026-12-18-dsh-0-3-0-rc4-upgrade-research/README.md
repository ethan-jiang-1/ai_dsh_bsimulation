---
status: 已定性
opened: 2026-12-18
review: agent
reviewed: 2026-12-18
reviewer: agent
review_note: 逐篇读完 rc.4 的 3 篇新 guide（v0.3.0-rc.2 目录内），核对两 tag 源码 diff 与本仓调用点；确认 ui-cua 默认开启为唯一静默行为变化，并实测 pack gate 对 ui-cua override 的误报；结论已产出 issue 卡。
---

# DSH 0.3.0-rc.2→rc.4 升级安全调研：vendor/dsh 要改哪些地方

> 问题：从 vendor/dsh dsh-v0.3.0-rc.2 升到 dsh-v0.3.0-rc.4，本仓（pack 清单/presets/cordis.patch/快照/门禁/发布/文档）要改什么、有哪些默认行为变化、按什么顺序做才安全？
> 消费者：[2026-12-18-dsh-0-3-0-rc4-upgrade](../../issues/2026-12-18-dsh-0-3-0-rc4-upgrade.md)
> 产出的卡：[2026-12-18-dsh-0-3-0-rc4-upgrade](../../issues/2026-12-18-dsh-0-3-0-rc4-upgrade.md)
> 结论：可安全升级；没有新的宿主 API 破坏，但 rc.3 起 `ui-cua` 默认开启（macOS/Windows）会静默给 BizSim 角色加 `cua_run_code`/`cua` 工具与 computer-use skill，须在 pack patch 里 `ui-cua.config.enabled: false`；其余为 pin/版本/快照/文档/spec 的机械适配。
> 归档：2026-12-19

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-18-dsh-0-3-0-rc4-upgrade.md](2026-12-18-dsh-0-3-0-rc4-upgrade.md) | rc.2→rc.4 的 guide 逐篇结论、源码 diff 风险矩阵、必改载体、执行顺序与验收命令 | 2026-12-18 |
