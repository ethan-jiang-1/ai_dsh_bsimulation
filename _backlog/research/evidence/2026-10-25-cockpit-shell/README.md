---
topic: cockpit tab body scroll
intent: Live before/after evidence that one CockpitShell makes the Brief and Cases bodies reachable (BUG-001)
---

# Cockpit shell live check — 2026-10-25

Evidence for
[BUG-001](../../../_archive/bugs/cockpit-tab-body-loses-content.md), a
0-change implementation fix in `packages/bizsim-pack/src/client/client.js`. No
vendor edit, no spec delta.

## Environment

- Dev Web GUI `http://127.0.0.1:3110`, `DSH_HOME=runtime/harness-home`, profile
  `bizsim`, default locale `zh`. Never the 3080 GUI.
- Headless Chrome, CDP `127.0.0.1:9222`, viewport set with
  `Emulation.setDeviceMetricsOverride`.
- Right sidebar restored on the `sample-4` session (v9 reviewed) and the
  Cases page; 4 registered case workspaces (`case-acme-lead`,
  `case-acme-ai-cost`, `sample-4`, `sample-3`).
- The before/after runs are the same browser, same profile, same case set; only
  `client.js` changed and the dev server was restarted between them.

## Method

A throwaway CDP script (kept in gitignored `runtime/`, like the earlier cockpit
evidence) opens the right sidebar, measures the visible
`[data-sidebar-right-tab]`, its `[data-bizsim-shell]` /
`[data-bizsim-body]` descendants, the last card's Open button, the header title
inset, and document/tab horizontal overflow; it then sets
`body.scrollTop = body.scrollHeight` and re-measures. Before the fix the script
falls back to any ancestor with `overflow-y: auto|scroll`.

Commands (token omitted):

```sh
URL='http://127.0.0.1:3110/?token=…' node runtime/bug001-probe.mjs --label before
URL='http://127.0.0.1:3110/?token=…' node runtime/brief-probe2.mjs --label before
URL='http://127.0.0.1:3110/?token=…' node runtime/bug001-after.mjs --label after
URL='http://127.0.0.1:3110/?token=…' node runtime/bug001-forms.mjs
```

## Results — Cases page

Reachable means the last card's `打开` button sits inside the pane after
scrolling. The tab's own `scrollHeight/clientHeight` shows whether the host
`.tabBody` still clips.

| viewport | pane | before: tab sh/ch | before: scroller | before: last card | after: header | after: body sh/ch | after: scrollTop | after: last card |
|---|---|---|---|---|---|---|---|---|
| 1280×757 | 575×719 | 771 / 719 | none | 765–788, clipped 31px, unreachable | 38px | 782 / 681 | 101 | 697–720, reachable |
| 1280×520 | 575×482 | 771 / 482 | none | 765–788, unreachable | 38px | 782 / 444 | 338 | 460–483, reachable |
| 920×757 | 413×719 | 807 / 719 | none | 801–824, unreachable | 38px | 800 / 681 | 119 | 697–720, reachable |
| 575×757 | 574×719 | 771 / 719 | none | 765–788, unreachable | 38px | 782 / 681 | 101 | 697–720, reachable |
| 390×757 | 389×719 | 807 / 719 | none | 801–824, unreachable | 38px | 818 / 681 | 137 | 697–720, reachable |
| 320×757 | 319×719 | 843 / 719 | none | 837–860, unreachable | 38px | 872 / 681 | 191 | 697–720, reachable |

After the fix, in every row: `overflowY:auto`, `scrollbar-gutter:stable`,
`overscroll-behavior:contain`, header 38px, title inset 16px, and
`document`/`tab` horizontal overflow 0. Screenshots:
[before 1280×757](before-cases-1280x757.png) /
[after 1280×757](after-cases-1280x757.png),
[before 1280×520](before-cases-1280x520.png) /
[after 1280×520](after-cases-1280x520.png),
[before 320](before-cases-320.png) / [after 320](after-cases-320.png),
[before 920](before-cases-920.png) / [after 920](after-cases-920.png).

## Results — Brief (v9 case, short window)

| viewport | pane | before: tab sh/ch | before: FINAL | before: scroller | after: body sh/ch | after: scrollTop | after: FINAL | after: title inset |
|---|---|---|---|---|---|---|---|---|
| 1280×380 | 575×342 | 386 / 342 | 407–422, outside the 380px pane, unreachable | none | 391 / 304 | 87 | 347–362, reachable | 16px |
| 1280×757 | 575×719 | 719 / 719 | 407–422, visible | none | fits | 0 | visible | 16px |

Screenshots: [before](before-brief-1280x380.png) /
[after](after-brief-1280x380.png). Before the fix the title starts at the pane's
left edge (`insetLeft: 0`); after it is 16px in on every surface.

## Forms

- **Docked** (pane 575×719): measured above.
- **Fullscreen** (`全屏`, pane 1279×719): body 764/681, `scrollTop` 83,
  horizontal overflow 0 — [screenshot](after-cases-fullscreen.png).
- **Split** (two panes, 639 + 640): the Cases pane still has the shell, body
  764/681, `scrollTop` 83, last card reachable, horizontal overflow 0 —
  [screenshot](after-cases-split.png).
- **Floating**: not verified. This build exposes no in-app affordance for a
  floating sidebar panel, and a headless session cannot drag a tab out. The
  shell targets the same `.tabBody` host in every pane, so the measured docked,
  fullscreen, and split forms exercise the same containment rule; the gap is
  recorded rather than claimed.

## Boundaries

- This is a containment/inset fix, not the visual system: hierarchy, tokens,
  `Tag` semantics, relative time, the chip mark, and the `Decision` view inset
  remain with the planned `cockpit-surface` change.
- No `runs/` write, no second state writer, no new fetch, no answer path; the
  store and the 2s poll are untouched.
- The final runs recorded 0 page console errors. An intermediate probe script of
  mine had an eval syntax error; it was fixed and is not part of these numbers.
- Dark mode, reduced motion, hover/focus, and a 5+ case stress matrix were not
  re-run here; they are not claimed.
- Trigger scan: T-001, T-003, T-005–T-012, T-014 do not fire. T-005 is the
  closest (model-free repro of a page observation), but this repro never needed
  a model turn, so no replay fixture is added.
