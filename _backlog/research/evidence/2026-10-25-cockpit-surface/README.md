---
topic: cockpit surface visual system
intent: Live evidence for the token-only cockpit surface, ask options, chip mark, and Decision view inset (cockpit-surface)
---

# Cockpit surface live check — 2026-10-25

Evidence for the `cockpit-surface` change (issue
`cockpit-surface-visual-system`, carried card `cockpit-ask-options`). No vendor
edit, no run-bundle change, no write path.

## Environment

- Dev Web GUI `http://127.0.0.1:3110`, `DSH_HOME=runtime/harness-home`, profile
  `bizsim`, locale `zh`.
- Headless Chrome, CDP `127.0.0.1:9222`, viewport set per run.
- Theme and locale switched through the GUI's own controls (账号菜单 → 设置 →
  外观 / 语言).
- Five case workspaces: the four already registered plus `runs/case-acme-2`,
  registered as a workspace in the gitignored dev store for the 5+ case matrix
  (a real run bundle; no product write).
- The case used for the Brief/Decision detail is `sample-4` (v9, reviewed,
  `DECISION.json` with a 2-option ask), opened through its existing Lead session.

## Matrix

Measured at the panel body: `scrollHeight/clientHeight`, and document horizontal
overflow. All runs report `overflowX: 0`.

| surface | theme | width | pane mode | cases | body sh/ch | notes |
|---|---|---|---|---|---|---|
| Cases | light | 390 | fullscreen | 5 | 681 / 681 | header `案件 · 5 个案件`, 2-line questions |
| Cases | light | 575 | fullscreen | 5 | 681 / 681 | |
| Cases | light | 920 | push (docked) | 5 | 681 / 681 | |
| Cases | dark | 390 | fullscreen | 5 | 681 / 681 | |
| Cases | dark | 575 | fullscreen | 5 | 681 / 681 | |
| Cases | dark | 920 | push, 414px pane | 5 | 880 / 681 | scrolls to the last card |
| Brief | light | 575 | fullscreen | — | 787 / 681 | hero, 2 options, FINAL |
| Brief | dark | 575 | fullscreen | — | 787 / 681 | |
| Brief | light | 390 | fullscreen | — | 787 / 681 | no horizontal overflow |
| Decision | light | 1280 | main pane | — | — | view 720px, padding 16px |
| Decision | dark | 1280 | main pane | — | — | hero `rgb(35,35,36)`, radius 12px |
| Decision | light | 390 | main pane | — | — | view 327px, table wraps, page overflow 0 |

Screenshots: [light 390](cases-light-390.png) / [light 575](cases-light-575.png)
/ [light 920](cases-light-920.png), [dark 390](cases-dark-390.png) /
[dark 575](cases-dark-575.png) / [dark 920](cases-dark-920.png);
[brief light 575](brief-light-575.png) / [brief dark 575](brief-dark-575.png) /
[brief light 390](brief-light-390.png);
[decision light 1280](decision-light-1280.png) /
[decision dark 1280](decision-dark-1280.png) /
[decision light 390](decision-light-390.png).

## Surfaces

- **Chip**: 16px `BizSimMark` + the dictionary label. The cases chip reads
  `案件`; the cockpit chip reads `BizSim`.
- **Header**: mark, title, level, readiness `Tag`, relative as-of time
  (`前天`, `18 小时前`, `昨天`), and the page action (refresh on Cases).
- **Hero**: recommendation `Tag` (`有条件进入` = warn tone), confidence text +
  3-dot meter, the reason prose, and owner/clock/reversibility/review/reopen
  rows.
- **Sections**: hairline `关键点` and `你的决定`; the ask is an inset panel with
  numbered options, consequences, a recommended `Tag`, and the read-only note.
  `sample-4` lists both options (`Defer 12 months` recommended, `Capped
  pilot`), and no answer control.
- **Footer**: sticky FINAL link.
- **States**: loading is a skeleton, errors use the error state block, legacy /
  `not_ready` / degraded keep their explanation and FINAL.
- **Decision view**: 720px reading column with 16px padding, the same hero and
  sections, all options expanded, the change table in an `overflow-x:auto`
  wrapper, and the evidence rows.

## Interaction and motion

- **Hover**: a case row changes background from `rgb(35,35,36)` to
  `rgb(44,44,46)` — [screenshot](cases-hover.png).
- **Keyboard focus**: Tab reaches the Cases refresh button with
  `outline: solid 2px <brand token>` — [screenshot](cases-focus.png).
- **Reduced motion**: with `prefers-reduced-motion: reduce` emulated, a
  `.bsim-skeleton-line` reports `animation-name: none` and `matchMedia` matches.
- **Forms**: docked (920), fullscreen (1279), and split (two panes) all keep the
  shell and the 5-case list — [fullscreen](cases-fullscreen.png),
  [split](cases-split.png). No in-app floating affordance exists in this build
  and a headless session cannot drag a tab out; floating is not claimed.

## Boundaries

- Tokens only: the stylesheet contains no hex; light/dark follow the host alias
  tokens. Theme switching is the host's own control.
- Run data is not translated (case questions stay as authored); only cockpit
  chrome is.
- The ask options are read-only: no radio, input, submit, or write path. The
  fold past three options is covered keylessly by `askOptions` (the available
  case has two options).
- One intermediate run recorded a `session-controller` console error after a
  mid-verification dev-server restart; the final runs report 0 console errors.
- Not claimed: real-model behavior, publish provenance, a 5+ option ask, or
  floating panels.
