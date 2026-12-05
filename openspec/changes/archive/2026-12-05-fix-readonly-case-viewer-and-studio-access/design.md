# Design: fix-readonly-case-viewer-and-studio-access

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-549` | Opening historical/unlinked case as `blank: true` viewer | DSH hides `conversation.view` on blank sessions, leaving `DecisionView` unreachable | `tests/contracts/cockpit-client.spec.mjs` |
| `BUG-562` | Opening `not_ready` case as `blank: true` viewer | `Brief` renders `brief.askInChat` write CTA onto read-only viewer composer | `tests/contracts/cockpit-client.spec.mjs` |
| `BUG-548` | Clicking doc buttons in `Cases` `CaseDetailPane` | `sidebarRight.mounted` is `null`; click fails silently | `tests/contracts/cockpit-cases-client.spec.mjs` |
| `BUG-566` | Copying `FINAL.md` on 400/500 refusal or nested `/runs/` workspace | Swallows refusal and copies 3-line stub as `'copied'`; greedy `CASE_PATH_RE` fails on `/runs/.../runs/` | `tests/contracts/cockpit-expert-onboarding.spec.mjs` |
| `BUG-570` | Triggering `openTab(KIND)` from split Pane 2 (`CaseDocActions` / Composer) | Opens duplicate `BizSim` tab in Pane 2 and collides hardcoded `#bsim-hub-*` ARIA IDs | `tests/contracts/cockpit-expert-onboarding.spec.mjs` |
| `BUG-556` | Rendering `DshMarkdown` under real DSH `MarkdownText` | Passes string `code: ''` instead of `MarkdownLabels` object and drops `props.className` | `tests/contracts/cockpit-client.spec.mjs` |

## Context

- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046` — `R-038` forbids shadow What-If modals; `R-042` requires native `sidebarRight.openTab` routing and bilingual dictionary keys in `dictionaries-{zh,en}*.mjs`).

## Goals / Non-Goals

- **Goal**: Make read-only viewers, `Cases` doc previews, split-pane Cockpit tab focus, `FINAL.md` copy error handling, and `DshMarkdown` all behave faithfully on real DSH host surfaces while keeping all existing unit tests and module <= 400 line limits intact.
- **Non-Goal**: Modifying `vendor/dsh/`, duplicating What-If UI outside `DecisionView`, or adding a 5th `CockpitShell`.

## Decisions

1. **Read-only Studio access & blank guard (`BUG-549`, `BUG-562`)**:
   - Extend `HUB_SECTIONS` with `'decision'` (preserving 3-tab `SegmentedTabs` items `['brief', 'process', 'settings']`), mount `DecisionView` (`embedded: true`, skipping `retainDecisionView()`), and add `ambient.openStudio` buttons on `.bsim-dock--readonly` and `Brief`.
   - Suppress `brief.askInChat` (`readonly: isBlankViewer`, `inputActions: isBlankViewer ? null : props.inputActions`) across `Brief` and `DecisionView`.
2. **`CaseDetailPane` session-mounted doc preview (`BUG-548`)**:
   - Short-circuit `openCaseDocument` to return `false` quietly when `sidebarRight.mounted.getSnapshot()` is empty.
   - Wrap `openDocument` in `CaseDetailPane`: when `props.openDocument(...)` returns `false`, invoke `openCase(..., { openDoc: rel })` so the case session opens, mounts `sidebarRight`, and opens `rel` automatically upon mount.
3. **`CaseDocActions` containment & refusal fidelity (`BUG-566`)**:
   - Anchor `CASE_PATH_RE` to the innermost `runs/<slug>/` (excluding dot/underscore folders) so nested ancestor `/runs/` segments resolve `runRoot`.
   - Preserve `cachedBriefText` fallback strictly for `status === 404` / no-`fetch`, while returning `{ status: 'failed' }` (reporting `docActions.copyFailed`, no clipboard write) on `400`/`403`/`5xx`/JSON refusal or `fetch` errors.
4. **Split-pane tab focus deduplication & `useId()` ARIA IDs (`BUG-570`)**:
   - Centralize `openCockpitTab(sidebarRight, section, sessionId)` in `helpers.mjs` to inspect `tabsIn(mounted)` / `openTabs.getSnapshot()` and call `sidebarRight.focus(existingTabId)` before `openTab(KIND, { params: { section } })`.
   - Use per-mount `React.useId()` in `CockpitHub` for tab/panel `id`, `panelId`, and `aria-labelledby`.
5. **DSH `MarkdownLabels` + `className` wrapper (`BUG-556`)**:
   - Add `md.code.copy`, `md.code.copied`, `md.footnotes` to `dictionaries-{zh,en}-intake.mjs`; pass `{ code: { copyLabel, copiedLabel }, footnotes }` into `HostMd` and wrap with `<div className={props.className}>`.

## Alternatives

- Hiding `EvidenceFooter` buttons entirely in `CaseDetailPane`: rejected because opening the case session + document makes `BASIS.md` / `SCENARIOS.md` / `ASSESSMENT.md` / `PANEL.md` genuinely work as intended by `BUG-456` & `BUG-548`.
- Promote to openspec/rejected/: no (reuses existing DSH client primitives and CockpitHub composition)

## Risks / Trade-offs

- Keeping `dsh-primitives.mjs` <= 400 lines requires compact helper expression when adding `MarkdownLabels` + wrapper.

## Migration Plan

none
