# Design

## Context

- The live C2 E2E (2026-10-23) opened the sidebar `Brief`, switched to Chat, and
  clicked `Open full case`. The main pane stayed Chat. The `Decision` tab itself
  selects the view correctly.
- `ConversationBinding.activate` adds a target to the session's monotonic active
  set; it does not change the shell's selected view. The shell's `selectView` and
  `openView` actions are injected only into the conversation header/session
  components, not the right sidebar. The C2 issue's fallback applies.
- The `Decision` tab is always in the conversation header next to Chat and
  Trajectory; it is visible and labeled. The sidebar is a compact glance.

## Goals / Non-Goals

Goals:

- Remove the dead shortcut; leave the `Decision` tab as the only selection path.
- Keep the compact Brief (call, crux, ask, FINAL) and the one-store read.
- Update the cockpit requirement and the contract test so no future agent
  re-adds a control that cannot select.

Non-Goals:

- No header action, no DOM click on the tab, no shell fork, no second selector.
- No change to the view, the tab, the projection, the store, or the run bundle.

## Decisions

1. **Remove the control rather than fake it.** A button that does nothing erodes
   trust in the whole brief; the visible tab is one click away. The sidebar
   still says where the full case is by the tab itself.
2. **No hidden DOM click.** Finding the tab by text and clicking it would be
   brittle across shell changes and violates the no-shell-fork rule.
3. **No header action.** It would duplicate the tab and add a second visible
   selector for the same view.
4. **Drop the unused `uiConversation` inject.** After removing the handler, the
   client no longer uses that service. The conversation package stays in the
   manifest for the `conversation.view` slot.
5. **The requirement says what the UX is.** The spec sentence changes from
   "`Open full case` SHALL activate" (true but misleading) to "the sidebar SHALL
   NOT render a view-selection control; the `Decision` tab is the only path."

## Alternatives

- **Header action using `selectView`.** Rejected: the tab already exists;
  a header button duplicates it and adds surface for no new capability.
- **DOM click on the `Decision` tab.** Rejected: a hidden dependency on the
  shell's tab DOM is brittle and not a public contract.
- **Text-only hint ("use the Decision tab").** Rejected: it adds copy for a
  control the user can already see; the tab label is the hint.
- **Keep `activate`.** Rejected: it is the dead-control state the bug records.

## Risks / Trade-offs

- **A user who liked the shortcut loses it.** The tab is in the same header and
  is labeled `Decision`; the compact Brief remains readable.
- **The archived C2 experience card still mentions `Open full case`.** It is
  history; the live spec and docs carry the current behavior.
- **A future shell may expose selection to panels.** If it does, a new issue and
  change can add the shortcut; this change does not foreclose that.

## Migration Plan

None. The projection, view, tab, store, and run bundles are unchanged; only the
sidebar control and its spec sentence change.
