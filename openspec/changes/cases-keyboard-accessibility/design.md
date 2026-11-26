# Design: cases-keyboard-accessibility

## Context

`CaseCard` uses a `<div>` card container containing a nested primary `Open` button. Making that `<div>` non-focusable (`tabIndex` omitted) meant `Tab` skipped cards completely and mouse clicks left focus on `document.body`, so `section.bsim-cases-page` never received `Escape` keydown events until a user manually clicked inside a button in the detail pane.

## Goals / Non-Goals

- Goals:
  - Expose `tabIndex={0}`, `role="button"`, `aria-pressed={selected}`, and `onKeyDown` (`Enter`/`Space`) on interactive `CaseCard` elements.
  - Guard `onKeyDown` with `target === currentTarget` so keyboard activation on the nested Open button does not double-fire card selection.
  - Dismiss `selectedPath` on `Escape` via a clean `document.addEventListener('keydown', ...)` effect active only while `selectedPath` is non-null.
  - Provide `.bsim-case:focus-visible` outline styling using existing DSH focus tokens.
- Non-Goals:
  - Do not convert `CaseCard` into a `<button>` (invalid HTML nesting since it contains an inner `<button>` for Open).

## Decisions

- Keep the `<div className="bsim-case">` container with `role="button"`, `tabIndex={0}`, `aria-pressed`, and `target === currentTarget`-guarded `Enter`/`Space` handling, avoiding nested `<button>` HTML invalidity while giving full keyboard focus and activation.
- Attach `document` `keydown` listener inside `Cases` scoped cleanly to `[selectedPath]` with cleanup on close/unmount.

## Alternatives

- Auto-focusing `.bsim-cases-detail` on mouse selection: rejected because users clicking cards with the mouse shouldn't have focus yanked across panes, and `document` `Escape` works regardless of focus location.

## Risks / Trade-offs

- Document listener only mounts when `selectedPath` is active and immediately unmounts cleanly when dismissed or when `Cases` unmounts.

## Migration Plan

- Update `surfaces/cases.mjs` and `shell.mjs`, rebuild `client.js`, verify existing & new tests in `cockpit-cases-client.spec.mjs` and `cockpit-surface.spec.mjs`.
