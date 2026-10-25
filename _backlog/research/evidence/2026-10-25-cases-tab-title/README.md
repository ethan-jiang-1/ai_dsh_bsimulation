---
topic: cases tab title localization
intent: Live zh/en evidence that the Cases tab chip and guide capsule come from the dictionary (BUG-002)
---

> Screenshots in this note are local-only and not committed; the
> measurements are the durable record.

# Cases tab title live check — 2026-10-25

Evidence for
[BUG-002](../../../_archive/bugs/2026-10-24-cockpit-cases-title-not-localized.md), a 0-change
implementation fix in `packages/bizsim-pack/src/client/client.js`. No spec delta,
no new dictionary key.

## Environment

- Dev Web GUI `http://127.0.0.1:3110`, `DSH_HOME=runtime/harness-home`, profile
  `bizsim`. Never the 3080 GUI.
- Headless Chrome, CDP `127.0.0.1:9222`, viewport 1280×757, right sidebar docked
  (`data-sidebar-right-panel="push"`, 576px).
- Locale switched through the GUI's own control (账号菜单 → 设置 → 语言), then
  reloaded; restored to `zh` after the run.

## Results

Before the fix the chip and the guide capsule were the literal `BizSim Cases` in
both locales (the body header was already `案件` via `cases.title`).

| Surface | `zh` | `en` |
|---|---|---|
| Tab chip (`sidebar.right.pane.tab.title`) | 案件 | Cases |
| Page-type title (`sidebarRightTabs.register.title`) | 案件 | Cases |
| Start guide capsule | 案件 · 选择案件 | Cases · Choose a case |
| Page body header | 案件 | Cases |

Screenshots: zh guide / zh cases,
en guide / en cases. The chip is the first item
in each strip; the guide capsule is the third card under `BizSim Cockpit`.

Both locales were reached by switching the GUI language and reloading, which is
the documented behavior for the keyed chip title ("an open tab updates after a
reload"). Console errors: 0.

## Boundaries

- Only the dictionary wiring changed: `tab.title`, `tab.guide`, and
  `cases.title` were already in both dictionaries; no key was added, so parity
  is untouched. `tab.guide` is no longer an unused key.
- The chip icon/mark, its width, and the `Decision` view inset belong to the
  planned `cockpit-surface` change. Until it lands, the zh chip reads `案件`
  without the 16px mark; that transient state is accepted by the card.
- Data from the run bundle (case questions, run ids) is not translated; only the
  cockpit chrome is. `BizSim`, `H0`, and case directory names stay as they are.
- Trigger scan: none fires. T-005 (model-free replay) is not applicable because
  this check never needed a model turn or a new replay fixture.
