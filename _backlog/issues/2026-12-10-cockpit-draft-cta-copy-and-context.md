---
status: 待落地
opened: 2026-12-10
type: Feature
---

# Issue: 右栏简报草稿 CTA 的文案与出现时机需产品决定

上游：[BUG-712](../bugs/BUG-712-brief-cta-chat-handoff-noop.md) 修「按钮不跳转」（契约违反）。本卡是产品决定：文案与出现时机。决定人：项目 Owner（用户授权，2026-12-10）。

## 问题与期望结果

用户读不懂右栏「简报」未就绪卡片上的主按钮，按下也说不清发生了什么；且它会与待回答的 HITL 并排出现，预填话术与真实下一步不符。

期望（长线原则）：**一个案件在任一时刻只给一个「下一步」**。HITL 存在时它就是下一步；不存在时「检查缺什么」才是下一步。界面不得同时出现两个竞争性 CTA。

## 当前情况

- `brief.askInChat`：zh「带到对话去补齐」/ en `Continue in chat`——zh 是内部视角词，zh/en 语义不对齐。
- `briefNotReady` 对任何 `not_ready` 的 `live_case` 渲染该按钮；BUG-712 复现显示它与待回答 HITL（「是否按当前问题与边界启动推演？」）并排，而预填话术是「检查缺什么」，与回答 HITL 不符。

## 未决问题

（已决，见下。）

## 方案与取舍

**决定（Owner，2026-12-10）：**

1. **文案**：`brief.askInChat` → zh「去对话里推进下一步」/ en `Continue in chat`。动词+去向，与既有家族（`studio.backToChat`「回到对话拍板 →」、`studio.whatIfAsk`「带参数回对话追问」）同构；废弃「带到/补齐」。`brief.notReadyDraft` 预填话术不变。zh/en 同改（cockpit-copy 规则 5）。
2. **出现时机**：`briefNotReady` 中，当 `pendingHitl` 存在时**不渲染**该 CTA（`canDraft && !pendingHitl`）。待回答 HITL 已有自己的回答路径（`AskOptions` + 「在对话里回答；这里只读」+ 只读面的 `viewer.resumePendingInChat`），通用按钮退场，卡片只说一件事。
3. **明确不做**：点击自动发送（HITL 是人所有的决定，CHARTER §6；草稿-不发送是既定契约）。不做 toast/高亮等额外反馈——跳转修好后，动作本身可见。

已排查：`pnpm openspec:rejected --cap cockpit/ui` 无命中（不新增槽位、不写案件文件、不碰 composer 覆盖层）；`openspec/triggers.md` 无相关挂起项。

## 验收标准

- AC1: 右栏未就绪卡片上，`pendingHitl` 存在时不渲染 `brief.askInChat`；HITL 的回答路径（选项/提示）保持可见。
- AC2: `pendingHitl` 不存在且会话可写时，按钮文案为 zh「去对话里推进下一步」/ en `Continue in chat`，点击仍只写草稿、不发送。
- AC3: 两本字典键对齐，`cockpit-client.spec.ts` 绿；BUG-562 只读抑制回归保持绿。

## Change map
- change_count: 1
- changes: cockpit-draft-cta-next-step
- why_this_many: 一条可观察行为（未就绪卡片的下一步 CTA 规则），一个 capability（cockpit/ui），一个 delta。
- not_split_because: 文案与时机是同一条规则的两个子句，一个 diff、一次评审。
- landing_order: 1/1；依赖 BUG-712 修复先落（跳转先可用，本卡改的是按钮何时出现、叫什么）。

## 下一步

`pnpm openspec:new cockpit-draft-cta-next-step --issue 2026-12-10-cockpit-draft-cta-copy-and-context`（在 BUG-712 修复归档后）。
