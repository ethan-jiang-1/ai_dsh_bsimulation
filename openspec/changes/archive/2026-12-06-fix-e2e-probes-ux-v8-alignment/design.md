# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-600-session-probe-requires-hidden-preset-chip` | Run `probes/e2e/session.mjs` against a `bizsim` profile with default `cordis.patch.yml` (`ui-agent-preset` disabled, `performanceUsage: compact`, zh locale) | Aborts before sending prompt with `Lead preset not found in the new-task seat`; misses zh workspace picker and compact turn completion text | `tests/checks/e2e/probe-report.test.mjs` :: `session probe accepts hidden ui-agent-preset default and verifies session.agentPreset from session log` |
| `BUG-601-journey-probe-broken-by-ux-v8` | Run `probes/e2e/journey.mjs` against UX v8 cockpit & cases surfaces | 15/19 journeys fail on stale `BizSim` guide text, removed `设置` primary seg tab, retired `旧版`/`未就绪` card pills, raw-slug card text matching, `FINAL`-only href matching, and `新建会话` CTA | `tests/checks/e2e/probe-report.test.mjs` :: `journey probe selectors match UX v8 commercial labels and title-anchored case cards` |

## Context

- Touched plane: deterministic software plane (repo verification tooling in `probes/e2e/` and `tests/checks/e2e/`). No `packages/bizsim-pack/**` or `vendor/dsh/` files are modified.
- Checked rejected: R-037, R-046

## Goals / Non-Goals

- Goals:
  - Restore `probes/e2e/session.mjs` compatibility with hidden `ui-agent-preset`, zh/en composer controls, and `performanceUsage: compact`, while keeping session-log `agentPreset === presetId` provenance mandatory.
  - Restore `probes/e2e/journey.mjs` selectors to UX v8 commercial copy, `[title="<slug>"]` anchors, and the secondary `推演设置` settings entry without weakening any `R-037`, `G18`, symlink containment, or settings-persistence check.
  - Lock both probe contracts with fast deterministic tests in `tests/checks/e2e/probe-report.test.mjs`.
- Non-Goals:
  - Running live Chrome or real LLM turns inside `pnpm test` (`R-046`).
  - Changing product UI copy, slots, or routes.

## Decisions

1. **Hidden preset seat fallback with mandatory log provenance (`probes/e2e/session.mjs`)**:
   - Query `[title="Choose the agent preset for your new task"], [title="选择新任务使用的 Agent 预设"]` (verified against `vendor/dsh/packages/client/ui-agent-preset/src/client/locales.ts`).
   - When the trigger is absent (`!seatInfo?.present`), set `report.presetSeat = 'hidden-default'` and skip the dropdown click instead of throwing. When present, preserve the existing check and selection flow.
   - Keep the post-turn `session.agentPreset !== presetId` error intact as the provenance authority.
   - Expand workspace picker selector to `[aria-label="Choose workspace"], [aria-label="选择工作区"]` and generalize `usageCount` to `completionCount` matching both detailed (`Usage`/`用量 ... tok`) and compact (`Completed in`/`已完成，用时`/`Completed`/`已完成`) completion markers.
2. **UX v8 anchor alignment (`probes/e2e/journey.mjs`)**:
   - `focusTab` & `J1`: anchor on `[data-sidebar-right-guide-entry="bizsim-cockpit"]` plus `商业决策简报` / `Decision Brief` / `BizSim`; assert primary seg tabs are `['简报', '过程']` and explicitly `!segs.includes('设置')`.
   - `focusSection`: route `'设置'` / `'Settings'` through `.bsim-header-trigger` popover (`推演设置` / `Run settings`) or `.bsim-hero-options` pace button (with fallback), and return via `.bsim-hub-subbar button` before switching back to `简报` or `过程`.
   - `openCase` & `J19`: locate `.bsim-case` by `el.querySelector('[title="' + target + '"]')` with `innerText` fallback.
   - `J2`, `J3`, `J6`, `J7`, `J9`, `J12`: match UX v8 labels (`已阻塞`, `立项待确认`, `完整决策简报` / `/bizsim/final?`, `.bsim-header-level[title="<slug>"]`, `历史早期案件`, `正在推进商业推演`, `开始新推演`), keeping all safety checks untouched.

## Alternatives

- Re-enabling `ui-agent-preset` in `cordis.patch.yml` just to appease `session.mjs`: rejected because UX v7 intentionally removed the redundant preset chip in the commercial cockpit.
- Running full live Chrome `journey.mjs` inside `pnpm test`: rejected by `R-046`.
- Promote to openspec/rejected/: no (local probe selector alignment with already-settled UX v7/v8 contracts and existing R-037/R-046)

## Risks / Trade-offs

- Source-level contract tests in `tests/checks/e2e/probe-report.test.mjs` verify selector alignment deterministically without requiring Chrome or model credentials; real browser drift is still checked by `pnpm test:page` (`probes/e2e/dom-replay.mjs`) and on-demand live runs of `journey.mjs` / `session.mjs`.

## Migration Plan

none
