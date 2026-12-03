---
status: 已定性
opened: 2026-12-03
review: user
reviewed: 2026-12-03
reviewer: human:user
review_note: 用户确认 Variant E（幕僚接待台）方向并转入 Feature 卡 2026-12-04-executive-concierge-guided-intake
---

# guided-intake-ux：如何在 DSH 空白会话与启动入口清晰传达 BizSim 的商业材料输入契约（PDF/Word/MD/本地子目录/粘贴方案 + 决策问题），通过 UI/UX 防呆设计阻止新用户乱输入并引导正确启动？

> 问题：如何在 DSH 空白会话与启动入口清晰传达 BizSim 的商业材料输入契约（PDF/Word/MD/本地子目录/粘贴方案 + 决策问题），通过 UI/UX 防呆设计阻止新用户乱输入并引导正确启动？
> 消费者：[2026-12-04-executive-concierge-guided-intake.md](../../issues/2026-12-04-executive-concierge-guided-intake.md)
> 产出的卡：[2026-12-04-executive-concierge-guided-intake.md](../../issues/2026-12-04-executive-concierge-guided-intake.md)
> 结论：定型为面向商业管理者的 **Variant E（DSH 原生幕僚接待台 · Final）**——严格遵循「DSH 是骨架、不另造平行轮子」，100% 保留 DSH 原生 `InputBar` / `ComposerAttachments` / `uiWorkspace.pickDirectory()` / `ui-user-questions` 交互卡与 BizSim 原生右栏 Decision Studio；明确独立 BP 格式闭集为 **Word / PDF / PPT / MD / TXT**（不将 Excel 作为独立 BP），清晰区分单文件与多文件资料文件夹；底层以单一共享内核 `ingest` 共享内核 将外部文件/目录安全 Copy 并转换至 `<workspace>/runs/_inbox-<id>/` 防越界、H0 原子冻结至 `input/materials/`，收敛为 1 张 Feature 卡、2 个 OpenSpec 变更推进。
> 归档：2026-12-04

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [guided-intake-ux.md](guided-intake-ux.md) | DSH 宿主能力与 BizSim intake 契约一手调研、六类防呆场景与 5 套原型方案对比（含面向管理者的推荐打磨版 Variant E） | 2026-12-04 |

## 资产组

- `ux/`：5 套结构差异化可交互 HTML 原型（`ux/index.html` + `ux/dsh-shell.css`，默认打开 `Variant E · 幕僚接待台`）
