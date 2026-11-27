# Design

## Context

`vendor/dsh`'s `MenuSurface` renders only translucent backing chrome (`<div>` + portal) and does not install document-level dismissal listeners. Both BizSim popovers (`SessionHeaderChip` and `SettingsEntry`) therefore stay open on `Escape` and outside clicks.

## Goals / Non-Goals

- Goals:
  - Dismiss open popovers on `Escape` and return focus to the trigger button.
  - Dismiss open popovers on outside `pointerdown` (ignoring targets contained inside the wrapper container ref).
  - Share one hook (`usePopoverDismiss`) across both popovers.
- Non-Goals:
  - Focus trapping inside non-modal compact menus.

## Decisions

- Register `document.addEventListener('keydown', ...)` and capture-phase `document.addEventListener('pointerdown', ..., true)` inside `usePopoverDismiss` only while `open === true`, cleaning up on close/unmount.
- Forward optional `buttonRef` in `DshButton` so `SessionHeaderChip` can restore focus to `.bsim-header-trigger`.

## Alternatives

- Re-implement separate `useEffect` listeners in `ambient.mjs` and `settings.mjs`: rejected to avoid duplicated logic.

## Risks / Trade-offs

- Capture-phase `pointerdown` runs before inner handlers, so `container.contains(event.target)` guard is essential to keep inside clicks working cleanly.
