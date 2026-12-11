---
status: 已结
opened: 2026-12-10
type: Feature
review: agent
reviewed: 2026-12-11
reviewer: agent
review_note: AC1: tests/contracts/dsh-slot-runtime.vitest.ts（HITL 并存时不渲染 draft CTA，先红后绿实测）。AC2: tests/contracts/dsh-slot-runtime.vitest.ts（BUG-712 用例，点击只写草稿、不发送）。AC3: packages/bizsim-pack/src/client/contract/dictionaries-zh.ts（未改动，双语键对齐，5/5 通过）。AC4: tests/contracts/dsh-slot-runtime.vitest.ts（同一槽位回归覆盖 HITL 路径仍可见）
---

# Issue: 右栏简报草稿 CTA 的出现时机（HITL 优先）

上游：[BUG-712](../bugs/BUG-712-brief-cta-chat-handoff-noop.md) 修「按钮不跳转」（契约违反）。
本卡是产品决定。决定人：项目 Owner（用户授权，2026-12-10）。

> **2026-12-11 更新**：原卡同时包含「文案」与「出现时机」两个子句。文案子句已由 BUG-712 的落修
> （`cockpit-brief-cta-honest-ack`，2026-12-10 归档）事实取代，本卡收窄为**只剩出现时机一条**。
> Q0（BUG-712 走 A/B/C 哪条）已有事实答案：**B**。

## 问题与期望结果

用户读不懂右栏「简报」未就绪卡片上的主按钮，按下也说不清发生了什么；且它会与待回答的 HITL 并排出现，
预填话术与真实下一步不符。

期望（长线原则）：**一个案件在任一时刻只给一个「下一步」**。HITL 存在时它就是下一步；
不存在时「检查缺什么」才是下一步。界面不得同时出现两个竞争性 CTA。

## Q0 已定（2026-12-11）

BUG-712 的 A/B/C 三选一，仓库已经用行动选了 **B**：

- BUG-712 的修复 change `cockpit-brief-cta-honest-ack` 已归档（commit `f0fa83dd`）；
- 落修内容是「文案诚实化 + 面板内可见确认」：`brief.askInChat` 现为
  zh「把问题填进输入框」/ en `Fill the question into the composer`，
  新增 `brief.draftReady`「已填入输入框。回到左侧对话区发送即可。」；
- 该 change 明确把「HITL 并存时的显示规则」划出范围（"那是产品问题，见 issue 卡"），即本卡剩下的部分。

B 的结论对本卡的影响：**CTA 不再承诺跳转**，所以原决定里的文案
（zh「去对话里推进下一步」）不再成立——它仍然暗示一个做不到的结果。文案维持现状，不改。

## 当前情况（代码实证）

- `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`：draft CTA 的渲染条件只有
  `canDraft`（`vm.canDraftInComposer`），**没有** `pendingHitl` 判定；HITL 的回答路径
  （`AskOptions`、`viewer.resumePendingInChat`）在同一张卡片上并列渲染。
- 因此「两个竞争性 CTA」仍然存在，只是第二个按钮的文案已经诚实了。

## 方案与取舍

**保留的决定（时机）**：

`briefNotReady` 中，当 `pendingHitl` 存在时**不渲染** draft CTA，即渲染条件改为
`canDraft && !pendingHitl`。待回答 HITL 已有自己的回答路径（`AskOptions` + 「在对话里回答；这里只读」
+ 只读面的 `viewer.resumePendingInChat`），通用按钮退场，卡片只说一件事。

**已作废的子句（文案）**：原定 zh「去对话里推进下一步」，作废理由见「Q0 已定」。

**明确不做**：点击自动发送（HITL 是人所有的决定，CHARTER §6；草稿-不发送是既定契约）；
不改文案；不新增 toast/高亮；不碰 `vendor/dsh`。

**契约面**：`openspec/specs/cockpit/ui/spec.md` 现有措辞是 active `not_ready` briefs render
"…draft CTA…"，未区分 HITL 并存态。本卡落地的规则需要一次 **MODIFIED requirement** 澄清
（不是 `skip_specs` 的修复），否则实现与现行契约字面冲突。

已排查：`pnpm openspec:rejected --cap cockpit/ui` 无命中；`openspec/triggers.md` 无相关挂起项。

## 验收标准

- AC1: `pendingHitl` 存在时不渲染 `brief.askInChat`；HITL 的回答路径（选项/提示/只读续答）保持可见。
- AC2: `pendingHitl` 不存在且会话可写时，按钮按现有文案渲染，点击仍只写草稿、不发送。
- AC3: 两本字典键对齐（本次不改文案，仅确认不变）；`cockpit-client.spec.ts` 绿；BUG-562 只读抑制回归保持绿。
- AC4: 新增一条真实槽位运行时的回归：HITL 并存时点不到 draft CTA，HITL 回答路径仍在。

## Change map
- change_count: 1
- changes: cockpit-draft-cta-hitl-precedence
- why_this_many: 一条可观察行为（未就绪卡片在 HITL 并存时只给一个下一步），一个 capability（cockpit/ui），一个 delta。
- not_split_because: 只剩一条规则，一个 diff、一次评审。
- landing_order: 1/1；前置（BUG-712 修复归档）已满足。

## 下一步

`pnpm openspec:new cockpit-draft-cta-hitl-precedence --issue 2026-12-10-cockpit-draft-cta-copy-and-context`
（写 MODIFIED requirement，不是 `--no-spec`）。

## 落地关联

- change: `cockpit-draft-cta-hitl-precedence` (archived 2026-12-11)
