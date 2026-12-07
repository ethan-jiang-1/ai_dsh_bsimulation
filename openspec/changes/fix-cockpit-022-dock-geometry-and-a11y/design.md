# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-628` | DSH 0.2.2 `conversation.input.dock` at `390×820` & `1280×800` | `.bsim-intake-strip` and `.bsim-dock` render flush at `left: 0` overhanging `[data-composer-card]` (`left: 16`) by `--dsh-composer-side-clearance` | `tests/contracts/cockpit-surface.spec.mjs` :: `SURFACE_CSS aligns QuickstartDock and CaseProgressDock with DSH 0.2.2 --dsh-composer-side-clearance` |
| `BUG-629` | `CaseProgressDock` toggle/running step, narrow `SessionHeaderChip` popover, Escape during host modal | Missing `aria-expanded` & `active` dot; popover clips left edge; Escape closes underlying popover | `tests/contracts/cockpit-client-surfaces.spec.mjs` :: `CaseProgressDock exposes aria-expanded and active dot, SessionHeaderChip flips on narrow left edge, and usePopoverDismiss respects host dialogs` |

## Context

- Deterministic software plane (`packages/bizsim-pack/src/client/`).
- Checked rejected: `R-001`, `R-042`.

## Goals / Non-Goals

- Goals: match DSH 0.2.2 composer horizontal clearance via CSS custom property, restore full ARIA/step-dot semantics on `CaseProgressDock`, keep `SessionHeaderChip` popovers inside narrow viewports, and prevent Escape bleed across host modals.
- Non-Goals: styling host-owned composer internals or introducing custom portal layers (`R-040`).

## Decisions

1. Consume `var(--dsh-composer-side-clearance, 0px)` directly on `.bsim-intake-strip` (padding) and `.bsim-dock` (horizontal margin), matching `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/InputBar.module.css:10,39` (`padding: 0 var(--dsh-composer-side-clearance)`).
2. Mirror `SettingsEntry`'s viewport edge-flip helper inside `SessionHeaderChip` for the left edge (`rect.right - popWidth < 8 && rect.left + popWidth <= vw - 8` -> `.bsim-header-popover--start`).
3. Guard `usePopoverDismiss` on `event.defaultPrevented` and `[data-shortcut-modal], [role="dialog"]` while keeping normal Escape-to-close + trigger focus return intact.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| 390px & 1280px Hero / Bound / Readonly | unchanged | unchanged | unchanged | unchanged | `.bsim-intake-strip` & `.bsim-dock` align pixel-for-pixel with `[data-composer-card]` |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-conversation` | `ConversationRoot.module.css` `--dsh-composer-side-clearance` (`16px` / `8px`) & `InputBar.module.css` | Composer card is inset by `--dsh-composer-side-clearance` on both sides |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Hardcoding `16px` horizontal padding/margin: rejected because DSH 0.2.2 dynamically switches `--dsh-composer-side-clearance` between `16px` and `8px` at breakpoints (`ConversationRoot.module.css:473,481`).
- Promote to openspec/rejected/: no (local token consumption and accessibility fixes)

## Risks / Trade-offs

- None; CSS custom property fallback `0px` preserves isolated harness rendering.

## Migration Plan

none
