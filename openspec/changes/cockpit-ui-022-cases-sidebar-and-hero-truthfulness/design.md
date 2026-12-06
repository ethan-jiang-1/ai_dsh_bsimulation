# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-614 | Hover a bound BizSim session row in DSH `0.2.2` left sidebar | `SessionRowHover` displays raw `BizSim: case-whatif` instead of commercial case question | `tests/contracts/dsh-whole-client.vitest.ts :: SessionRowHover renders commercial case headline instead of raw case slug while keeping slug on title tooltip` |
| BUG-615 | Filter/search out selected case in `Cases`, or press `Escape` while a host modal is open | `CaseDetailPane` stays open for excluded case; `Escape` inside host modal also closes `CaseDetailPane` underneath | `tests/contracts/dsh-whole-client.vitest.ts :: Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open` |
| BUG-617 | Render `HeroOptionsEntry` on `dsh-default-workspace`, HTTP 500 `/bizsim/run-settings`, or unpersisted empty `custom` draft | Button lies `推演节奏：自动` or `推演节奏：自定义` instead of truthful status / persisted pace | `tests/contracts/dsh-whole-client.vitest.ts :: HeroOptionsEntry reports truthful settings state when workspace settings are unavailable, errored, or unpersisted custom` |

## Context

- Plane: deterministic client UI (`packages/bizsim-pack/src/client/{shell,surfaces/{ambient,cases,quickstart}}.mjs` → `packages/bizsim-pack/client/client.js`).
- Checked rejected: `R-001` (`vendor/dsh` read-only), `R-037` (read-only projection consumer), `R-042` (zero literal CJK outside `dictionaries-zh*.mjs`, `--dsw-*` tokens only), `R-043` (`rolldown` bundle with clean `dispose()`), `R-046` (browser-free deterministic regressions in `pnpm test`).

## Goals / Non-Goals

- Goals:
  - Display commercial case headlines (`caseHeadline`) with single-line ellipsis in `SessionRowHover`, retaining raw `run.id` on `title` only.
  - Keep `CaseDetailPane` synchronized with `filtered` items (clearing `selectedPath` when filtered out) and shield it from `Escape` keypresses consumed by or targeted at host modals/menus.
  - Align `HeroOptionsEntry` with `SettingsEntry`'s truthful precedence for `unavailable`, `error`, `localeError`, `saveError`, and unpersisted empty `custom` drafts.
- Non-Goals:
  - No changes to `vendor/dsh/`.
  - No new dictionary keys or changes to existing copy strings.

## Decisions

1. **Commercial headline in `SessionRowHover` (`BUG-614`)**:
   - Replace `tr(t, 'tab.title') + ': ' + text(cached.data.run.id, '')` with `caseHeadline(t, cached.data, tr(t, 'tab.title'))` and attach `title: runId || undefined` plus class `.bsim-row-hover-title` (`min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`) in `shell.mjs`.
2. **Filtered `selectedItem` & modal-aware `Escape` in `Cases` (`BUG-615`)**:
   - Compute `filtered = filterItems(joined.cases, filter, search)` and `selectedItem = selectedPath ? filtered.find(...) || null : null` before the early-return branches (preserving React Rules of Hooks), and clear `selectedPath` in a `useEffect` whenever `selectedPath && joined.cases.length > 0 && !selectedItem`.
   - Guard `document` `keydown` (`Escape`) with `!event.defaultPrevented` and `!(typeof document.querySelector === 'function' && document.querySelector('[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]'))`, and add `!event.defaultPrevented` to the `<section>` `onKeyDown` handler.
3. **Truthful `heroPaceLabel` in `HeroOptionsEntry` (`BUG-617`)**:
   - Check `entry.unavailable` → `tr(t, 'settings.entry')`, `entry.error` → `tr(t, 'settings.entryUnread', base)`, `entry.localeError` → `tr(t, 'settings.entryLocaleLost', base)`, `entry.saveError` → `base`.
   - Read `persisted = entry.persisted !== undefined ? entry.persisted : entry.settings`; if `pace === 'custom'` with blank `pace_text`, fall back to `'auto'` so unpersisted empty `custom` drafts never claim `自定义`. Normal initial loading still renders `推演节奏：自动`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Hover / Hero |
|---|---|---|---|---|---|
| Bound session hovered in sidebar | unchanged | unchanged | unchanged | unchanged | `SessionRowHover` renders commercial headline (or `立项待确认`/`Framing pending`) with `title={run.id}` and single-line ellipsis |
| `Cases` with preview open + filter excludes item | Filtered list / `没有匹配的案件` visible | `CaseDetailPane` hidden immediately & `selectedPath` cleared | unchanged | unchanged | N/A |
| `Cases` with preview open + host `[role="dialog"]` open + `Escape` | Selected card stays highlighted | `CaseDetailPane` remains open while host modal closes | unchanged | unchanged | N/A |
| Blank Lead Hero on `dsh-default-workspace` / HTTP 500 / empty `custom` draft | unchanged | unchanged | unchanged | unchanged | `HeroOptionsEntry` shows `推演设置` / `推演设置 · 未读取` / persisted pace (never fake `自动` or `自定义`) |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-settings` | Settings modal mounts `[role="dialog"]` / `[data-shortcut-modal]` | Present in DOM during `Escape` `keydown`, so `document.querySelector` reliably suppresses background preview dismissal |
| `@deepseek-ai/dsh-client-ui-sidebar` | Session row hover card slot renders `SessionRowHover` inside a bounded flex row | `.bsim-row-hover-title` with `min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap` prevents card widening |

- [x] Failure & degraded error paths (500 / `dsh-default-workspace` / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (pure synchronous derivations & bounded hook effects)
- [x] `390×820` + `1280×800` zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Filtering `selectedItem` only inside `CaseDetailPane` without clearing `selectedPath`: rejected because deleting the search query later would unexpectedly resurrect an old preview, and `.bsim-cases-page--detail` would remain active.
- Reusing `settingsEntryLabel` directly in `HeroOptionsEntry`: rejected because `HeroOptionsEntry` uses the shorter `intake.hero.pace` (`推演节奏：{pace}`) format when healthy rather than `settings.entryWith` (`推演设置 · {pace}`), while still sharing the exact error/unavailable fallback keys (`settings.entry`, `settings.entryUnread`, `settings.entryLocaleLost`).
- Promote to openspec/rejected/: no (local client surface alignment inside existing cockpit/ui truthfulness contract)

## Risks / Trade-offs

- If an unrelated persistent hidden element ever carries `[role="dialog"]` in DOM, `Cases` `Escape` would defer to it; standard DSH modals unmount `[role="dialog"]` when closed, verified against real DSH Settings modal in Chrome.

## Migration Plan

none
