# Design

## Context

The client registers `BizSim Cockpit`, `Cases`, `Process`, and `新建推演`, plus one `conversation.view` Decision surface. The cockpit purpose still says one right-sidebar tab, the tab requirement says one tab type, and the chip example names two labels. `host-boundary` says the bundle defaults the GUI to Chinese in its title, while its body says the bundle must not set a locale and a dedicated `bsim setup` owns the default.

## Goals / Non-Goals

- Goal: the cockpit text names the four tabs and the Decision view without inventing a new surface.
- Goal: the host-boundary title matches its body and D65.
- Non-goal: change client code, tab count, locale behavior, or the projection.

## Decisions

- The `Purpose` is edited directly because it is not a requirement block; the delta carries the two requirement changes.
- Each BizSim tab registers its own type, body, and title; the read-only, no-scan, no-write rule applies to every tab.
- The chip example lists all four localized labels.
- The host-boundary requirement is removed and re-added under the accurate title; the body and scenarios are unchanged.

## Alternatives

- Keep the one-tab text and add a note: rejected — the purpose is the first claim a reader sees.
- Change only the body and leave the locale title: rejected — the title still asserts the bundle sets Chinese.
- Split the cockpit purpose into a new requirement: rejected — it is framing, not observable behavior.

## Risks / Trade-offs

- The host-boundary title change moves one trace row; the row is renamed in the same landing.
- Listing four labels in the requirement duplicates the dictionary keys; the client test already asserts them, so the text follows the proof.

## Migration Plan

1. Edit the cockpit `Purpose` directly.
2. Write the delta: two MODIFIED cockpit requirements and REMOVED + ADDED host-boundary locale.
3. Move the host-boundary trace row after archive; run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`.
