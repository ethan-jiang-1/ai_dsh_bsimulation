---
status: 已定性
opened: 2026-12-29
review: user
reviewed: 2026-12-29
reviewer: human:user
review_note: 用户审阅五页 UX v10 原型、红蓝对抗与三路独立冷启动对抗审计台账后拍板定案，晋升为 4 张待落地 issue（Phase 0A/0B/1/2）
---

# 推演引擎可扩展架构、DSH 原生能力与中小老板沙盘表达

> 问题：如何在严守 vendor/dsh 只读、bsim 单写与零依赖等既有护栏下，构建「显性 ID + SKILL-frontmatter 自说明 + 动态选择 + 易扩展定制」的 5 引擎商业推演架构（现有 2 个 + 强烈建议 3 个），并突破性地以亲民交互沙盘呈现给国内中小老板？
> 消费者：[01 引擎骨架与五引擎内核](../../_archive/issues/2026-12-29-01-engine-spine-and-five-engines-core.md) → [02 Lead 发现与口袋账单问数](../../_archive/issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md) → [03 UX v10 投影、5 样例与体验台](../../_archive/issues/2026-12-29-03-ux-v10-projection-and-showcase.md) → [04 UX v10 五套互动沙盘与验算回执](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)
> 产出的卡：[2026-12-29-01-engine-spine-and-five-engines-core](../../_archive/issues/2026-12-29-01-engine-spine-and-five-engines-core.md) · [2026-12-29-02-lead-discovery-and-pocket-elicitation](../../_archive/issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md) · [2026-12-29-03-ux-v10-projection-and-showcase](../../_archive/issues/2026-12-29-03-ux-v10-projection-and-showcase.md) · [2026-12-29-04-ux-v10-five-labs-and-calc-receipts](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)
> 结论：定案「方案 A+ 加固版 + 强化版 S1 发现 + UX v10 亲民沙盘」——5 核心引擎单包同构、清零 20 处硬编码、`ENGINE.md` 生成器 + Lead 静态 `sim-engines` Skill + `bizsim_methods` 第 8 工具、审批硬锁 `bsim method set`（守 `v14`）、DSH `SlotFactory` (`bizsim.studio.lab.host`) + 零依赖 `chart-kit`、Pre-Case ≤3 问口袋账单与倒推保本红线，外置伴生包挂起至 `T-038`；按 `MAX_DELTA_CAPABILITIES = 2` 满载精简为 **4 张待落地 issue ↔ 4 个严格串行 Change（1:1，01→02→03→04）** 推进落地。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-capabilities-and-constraints.md](dsh-capabilities-and-constraints.md) | `vendor/dsh` 宿主与客户端公开能力核查、`R-015` 字节余量、CLI 跨进程墙、10 处 2 引擎硬编码基线与外部架构参考 | 2026-12-29 |
| [red-blue-architecture-duel.md](red-blue-architecture-duel.md) | 4 套候选架构（A/B/C/D）独立红蓝对抗审查、致命击杀清单、4 大分歧收敛与最终推荐架构（方案 A+） | 2026-12-29 |
| [engine-manifest-and-five-engines.md](engine-manifest-and-five-engines.md) | 显性引擎 ID + `ENGINE.md` 类 SKILL frontmatter 规范、S1 vs S2 暴露形态、模拟前可改选流程、5 大 SMB 引擎数学守恒边界与 `NodeSimulationMethod` v2 | 2026-12-29 |
| [smb-sandbox-ux-and-roadmap.md](smb-sandbox-ux-and-roadmap.md) | **UX v10**（含 v1–v10 版本变迁表）：四大界面突破设计、分期路线图与待 Review 的 5 个拍板点 | 2026-12-29 |
| [missing-data-elicitation.md](missing-data-elicitation.md) | 三层可调整内容边界与「少数据四步阶梯问数 / 倒推保本红线 / 红黄绿灯优雅降级」机制及 UX v10 原型索引 | 2026-12-29 |
| [adversarial-audit-and-hardening.md](adversarial-audit-and-hardening.md) | 三路独立冷启动对抗审计（协议/门禁、财务数学/守恒律、DSH 槽位/构建/客户端）发现的全部 24 项缺陷与源码级加固台账（含完整 20 处泄漏清零表） | 2026-12-29 |

## 交互原型资产（`ux/`）

离线多页交互 HTML 原型（直接用浏览器打开 [ux/index.html](ux/index.html)，零外部依赖，支持浅/深色切换、DSH 槽位透视与 5 引擎实时重算）：
- `ux/index.html`（总览导读与 Review 拍板表）
- `ux/backend.html`（后台逻辑：`ENGINE.md` Frontmatter 浏览器、H0→Basis 改选模拟、S1/S2 预算仪与四件套扩充）
- `ux/frontend.html`（前台表现：5 大生意沙盘体验台、一键挑衅试算、对话验算回执卡与信任锚点）
- `ux/controls.html`（可以调整的内容：新版推演设置 + 三层边界 + 双控滑块与草稿回流）
- `ux/missing-data.html`（少数据怎么问：黑话 vs 口袋账单翻译器、4 种答法、倒推保本计算器与红黄绿灯降级梯子）
- `ux/styles.css` · `ux/app.js`（共享样式与 5 引擎确定性前端重算/SVG 绘图）
