# Issue: Cockpit brand — make the pack visible in the sidebar

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The Web GUI's top-left brand row shows the host fallback "DSH Local Build"
(`brand.localBuild`) with the host fish logo. When the BizSim pack is loaded,
nothing in that row says so; a user cannot tell the plugin is alive until they
open a cockpit tab. Expected: the expanded sidebar and the collapsed rail show a
BizSim mark and the name `BizSim`, using DSH's public sidebar brand slots. No
shell fork, no `document.title` override, no vendor edit.

## 当前情况

- `ui-sidebar` declares two root-scoped single slots:
  `sidebar.brand.mark` (owner `{ size }`) and `sidebar.brand.name` (empty owner).
  The shell falls back to its fish logo and `brand.localBuild`.
- The pack client already injects `slots` and registers the cockpit tab and the
  Decision view; it does not occupy the brand slots.
- The host document title remains `DSH Local Build`; the browser tab is
  host-owned, and this card does not change it.

## 方案与取舍

| Option | Verdict | Why |
|---|---|---|
| Edit the shell/sidebar source or the host title | rejected | vendor/dsh is read-only; a shell fork is outside the pack |
| `document.title = 'BizSim'` from the client | rejected | the app frame owns the title and would overwrite it; a browser tab is not the in-app brand |
| Root-scoped `sidebar.brand.mark` + `sidebar.brand.name` | chosen | the documented extension point; expanded and collapsed rail use the same slots; no shell change |
| A separate header badge inside the cockpit surfaces | rejected | only visible after opening the cockpit; the brand row is the always-on identity |

The mark is a simple compass/decision glyph in `currentColor` (no hardcoded
hex); the name is the locale-stable product word `BizSim`, so it does not need a
translation key. Chinese copy around it may translate; the product name does
not.

## 验收标准

- The client registers `sidebar.brand.mark` and `sidebar.brand.name` at root
  scope; the expanded sidebar shows the BizSim mark and `BizSim`; the collapsed
  rail shows the mark at the owner-provided 24px size.
- The mark renders with `currentColor` and no hardcoded hex; the client does not
  set `document.title` and does not edit `vendor/dsh`.
- A live screenshot shows the replaced brand in the real dev Web GUI; the
  contract test covers the registrations.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: `2026-10-23-cockpit-brand`
- why_this_many: one small client surface change; the slots, the mark, and the
  test are one contract.
- not_split_because: the mark and the name are one brand row; splitting them
  would leave a half-branded sidebar.
- landing_order: 4 (post-C2 follow-up)

## 落地关联

- change: `2026-10-23-cockpit-brand` (archived 2026-10-23)
- verification: client contract test 3/3; live expanded/collapsed brand
  screenshots; `DSH Local Build` absent from the body, `BizSim` present;
  `document.title` stayed host-owned; 0 console errors; `pnpm verify` 9/9,
  `pnpm openspec:check` PASS, `pnpm test` passes.
- triggers: T-004 waits for a real BP + human reviewer; T-013 waits for a real
  cases-home need; no other trigger fired.
