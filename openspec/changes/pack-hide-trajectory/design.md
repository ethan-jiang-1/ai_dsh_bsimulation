# Design

## Context

The tab row is composed by the host: `web-app`'s patch registers `ui-trajectory`
(`@deepseek-ai/dsh-client-ui-trajectory`). Our pack contributes three sidebar
tabs of its own and inherits the rest. `bsim setup` already writes
profile-patch rows for a dedicated profile — the workspace controller, the
default preset, and the locale — and `bsim uninstall` removes exactly those rows
while their text is unchanged (D91).

So the question is not "how do we hide a tab" but "which layer may decide the
composition of a profile we did not create".

## Goals / Non-Goals

Goals: the product's own profile does not show a debugging tab; the row is
removable; a shared profile is untouched.

Non-goals: a bundle-level policy, client-side hiding, changes to other host rows,
a settings toggle.

## Decisions

### D-A Dedicated-only, because the bundle is a guest

D65 fixed the rule: the bundle adds BizSim rows and never sets a global default
preset, locale, or host tool state. Removing a host tab from every profile that
installs the pack is exactly that state change. The dedicated profile is the
product's own composition, and that is where product experience belongs — the
same place the default preset and locale already live.

### D-B A `disabled` override, not an absent row

The host's own comment explains the pattern: disabling rather than deleting
survives a reordering of the composition, and a row absent from an overlay can
silently come back. An override by id is also what `bsim uninstall` can compare
against: the exact three lines it wrote, byte for byte.

### D-C The row joins the canonical product-row set

`uninstall.mjs` builds the exact block text setup writes and removes a row only
while it matches. The trajectory row is added to that set, so the two files cannot
drift: a test asserts the round trip, and the uninstall test asserts a
user-edited row is kept.

## Alternatives

- **Bundle patch disables it for everyone.** Simplest to ship, and wrong for the
  same reason D65 exists: it changes a stranger's daily profile.
- **Our client hides the tab.** The tab is registered by the host into the
  conversation view ring; our client has no slot that can suppress it. Not
  possible without patching the host, which is off-limits (`vendor/dsh` is
  read-only).
- **A `Config` toggle on the bundle.** More surface than the product needs: nobody
  asked to turn the tab *on*, and a config field would have to be documented,
  rendered, and tested for a decision we can make once.

## Risks / Trade-offs

- A dedicated profile now differs from a shared one in one more way. That is the
  same axis as the preset and locale, and `66-standalone` lists it.
- A user who wants the tab back on their dedicated profile can flip the row; the
  uninstall comparison then keeps their row instead of deleting it (by design).
- The change is invisible to `--dump-config` readers of a shared profile, which is
  the point.

## Migration Plan

1. Existing dedicated profiles pick the row up on the next `bsim setup`.
2. A profile that already carries the row by hand is left alone (`hasBlockRow`
   guard), and uninstall keeps a row whose text differs.
3. No data or schema change.
