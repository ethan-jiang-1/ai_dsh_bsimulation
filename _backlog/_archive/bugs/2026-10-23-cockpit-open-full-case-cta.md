# BUG-1: Open full case leaves Chat selected

> 严重级别: P2 | 发现: 2026-10-23 | 状态: 已修 
> 修复: 2026-10-23-cockpit-cta-tab-only

## 症状

In the C2 cockpit, the right-sidebar `Brief` has an `Open full case` button. With
the session on Chat, clicking `Open full case` leaves Chat selected; the
`Decision` conversation view is not shown. The `Decision` tab itself works when
clicked directly. Live evidence:
[`cta-failure-1280.png`](../research/evidence/2026-10-23-cockpit-v2-live/cta-failure-1280.png)
and the report
[`2026-10-23-cockpit-v2-live`](../research/evidence/2026-10-23-cockpit-v2-live/README.md).

## 根因

The button calls `ctx.uiConversation.binding(sessionId).activate('bizsim-decision')`
(`src/client/client.js`). `ConversationBinding.activate` adds the target to the
Session's monotonic active set; it does not set the shell's selected view. The
shell's selection actions are `selectView`/`openView`, injected only into the
conversation header/session components, not into the right-sidebar component.
The C2 issue anticipated this: "Confirm that method is public ... if not, the
CTA is text-only." The method is public but insufficient for selection, so the
fallback applies.

## 复现

1. Dev GUI on a non-3080 port with `DSH_HOME=runtime/harness-home`, built Web
   client.
2. A v9 case with `assessment/DECISION.json` and a rendered `## Decision brief`
   region (fixture: `runs/sample-4`).
3. Open the right sidebar, click `BizSim Cockpit`, keep the `Chat` tab selected.
4. Click `Open full case` in the sidebar. The main pane stays Chat; the
   `Decision` tab is still the only way to see the view.
5. Probe log: `cta clicked` then `cta view false`; screenshot above.

## 修好判据

One of these is observable and truthful:

- **(a) Select, not just activate.** A public client action selects the
  `bizsim-decision` view from the sidebar (for example, a pack-registered
  conversation-header action using `selectView`, with the sidebar CTA delegating
  to it). A live click switches the main pane to `Decision`.
- **(b) Text-only fallback.** The button becomes a short instruction to use the
  `Decision` tab, and the cockpit spec/experience copy is updated to match. No
  hidden DOM click, no shell fork, no second view selector.

A fix that changes behavior or copy needs a change; a test-only change cannot
satisfy the criteria. The `Decision` tab and the view itself already work.

## 修复关联

- change: `2026-10-23-cockpit-cta-tab-only` (archived 2026-10-23). The dead
  control was removed; the visible `Decision` tab is the only path. Live
  post-fix check: no `Open full case` in the sidebar; the tab renders the view;
  0 console errors. Evidence:
  [`sidebar-1280-no-cta.png`](../research/evidence/2026-10-23-cockpit-v2-live/sidebar-1280-no-cta.png)
  and
  [`decision-1280-postfix.png`](../research/evidence/2026-10-23-cockpit-v2-live/decision-1280-postfix.png).
