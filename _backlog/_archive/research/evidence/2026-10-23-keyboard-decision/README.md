> Screenshots in this note are local-only and not committed; the
> measurements are the durable record.

# Keyboard-only Decision view — 2026-10-23

Proof for the C2 keyboard gap: a pure keyboard path reaches the `Decision` tab
and `Enter` opens the view.

## Method

- Fresh page load on the real dev Web GUI (`127.0.0.1:3135`, Chrome CDP
  `127.0.0.1:9226`), non-blank session, Chat selected.
- `document.activeElement.blur()`, then `Tab` from the page start, logging each
  tab stop. No mouse click on the conversation.
- At tab stop 24 the focus is `对话`, 25 `轨迹`, 26 `决策` — a `BUTTON` with
  `role="tab"`, `aria-selected="false"`.
- `Enter` on that focused tab: `document.body.innerText` contains
  `最可能改变判断的`; 0 console errors. Space was not needed.

The earlier C2 attempt clicked Chat first; the click moved focus to the composer,
so Tab walked the composer/dock controls and never reached the conversation
tabs. That was a probe-path error, not a product gap.

## Files

- [`keyboard-tabstop.log`](keyboard-tabstop.log) — the 26 tab stops.
- `keyboard-enter-1280.png` — the view after Enter.

No code or spec change: the host tab is keyboard-activatable once focus reaches
it. The C2 evidence and the design Limits are updated to state the pass.
