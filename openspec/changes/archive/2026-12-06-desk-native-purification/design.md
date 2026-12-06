# Design

## Context

- Touched plane: deterministic software plane (DSH Cordis Web bundle patch composition in `packages/bizsim-pack/cordis.patch.yml`).
- Checked rejected: `R-001` (`vendor/dsh` read-only — zero host edits), `R-003` (zero runtime deps), `R-004` (no Agent Teams), `R-007` (validate upstream `ui-chat` `Config` via real package import, never regex-scraping source), `R-059` (Polite Guest — all defaults and `disabled: true` rows live in the bundle patch so user profile patches and Settings always win; never write `~/.dsh` or user profile files).

## Goals / Non-Goals

- Goals:
  - Set `ui-chat.config.performanceUsage: compact` alongside `transcriptView: compact` so business replies omit detailed Token / timing telemetry by default.
  - Declaratively disable 18 non-business pure UI / developer chrome rows (`ui-goal`, `ui-plan`, `ui-jobs`, `ui-cordis`, `ui-workflow-run`, `ui-skill`, `session-log-download`, `command-feedback`, `ui-message-feedback`, 8 developer Settings plugins, and `ui-sidebar-files`).
  - Verify via real `applyEntryPatches`, real `TestClient` whole-client mount, and real clean-profile `profile-smoke` that every disabled row matches an existing upstream ID with zero warnings and zero broken `inject` dependencies across remaining plugins.
- Non-Goals:
  - Disabling host `permission` (`@deepseek-ai/dsh-permission-presets`), `goal`/`goal-round-driver`, `tool-goal`/`tool-skill`/`tool-todo`, `shortcuts`, `ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`, `ui-user-questions`, or `ui-subagent`.
  - Editing `packages/bizsim-pack/src/client/` or `vendor/dsh/`.

## Decisions

1. **Extend `- id: ui-chat` config to `{ transcriptView: compact, performanceUsage: compact }`**:
   - Verified in `vendor/dsh/packages/client/ui-chat/src/index.ts`: all four `Config` fields (`transcriptView`, `collapseTiming`, `performanceUsage`, `linkOpening`) are `volatile: true`. Setting `transcriptView: compact` and `performanceUsage: compact` leaves `collapseTiming` (`'completion'`) and `linkOpening` (`'sidebar'`) at their upstream schema defaults, and user profile patches / Settings UI override both cleanly.
   - `transcript-detail-default.spec.mjs` continues to pin the exact upstream `Config` keys and volatility so any upstream schema drift fails loudly (`R-007`).
2. **Disable pure UI halves only (`ui-goal`, `ui-skill`, `ui-shortcuts`, `ui-sidebar-files`), preserving every BizSim execution engine**:
   - `ui-goal` (`@deepseek-ai/dsh-client-ui-goal`) has an empty Node half; disabling it removes only the browser `GoalBar` while keeping Lead's `tool-goal` + host `goal` + `goal-round-driver` multi-phase run engine intact.
   - `ui-skill` (`@deepseek-ai/dsh-client-ui-skill`) has an empty Node half; disabling it stops 7 internal English skill slugs (`/start`, `/intake`, ...) from leaking into `+`/`/` while keeping Lead's `tool-skill` + `skill-filesystem` intact.
   - `ui-shortcuts` (`@deepseek-ai/dsh-client-ui-shortcuts`) hides only the developer shortcut settings/overlay UI while keeping `shortcuts` (`@deepseek-ai/dsh-client-shortcuts`) alive so BizSim's `Cmd+Shift+J` shortcut continues to work.
   - `ui-sidebar-files` (`@deepseek-ai/dsh-client-ui-sidebar-files`) hides raw `state.json`/`runs/` file trees from the right sidebar; verified `ui-open-in-app` has zero hard dependency on `ui-sidebar-files` (defaults to `finder`/`explorer`) and `ui-sidebar-documentpreview` remains independent for `FINAL.md` and case docs.
3. **Retain host `permission` (`@deepseek-ai/dsh-permission-presets`)**:
   - `permission` runs `pinInitialPermission` on `session/created` to write durable `permission/preset`, `sandbox/mode`, and `approval/policy` log anchors used by DSH runtime and dev launchers; keeping it enabled avoids breaking session permission persistence.

## Alternatives

- Disabling host `permission` to remove the single `/permission` entry at the bottom of the `/` menu: rejected because it breaks `pinInitialPermission` session anchor persistence and diverges from `tools/dev/{gui,headless}.sh`.
- Keeping `ui-sidebar-files` enabled as a fallback browser: rejected because it exposes raw internal JSON/directory scaffolding (`state.json`, `runs/`, `history/`) directly beside the executive Decision Brief while `ui-open-in-app` and `ui-sidebar-documentpreview` already cover all business document reading/opening needs.
- Promote to openspec/rejected/: no (local-only bundle composition tuning; existing R-001, R-007, and R-059 already govern the host boundary and Polite Guest override invariants)

## Risks / Trade-offs

- Risk: another enabled DSH web plugin might hard-`inject` one of the 18 newly disabled client plugins. Mitigation: verified all 18 IDs against `base` + `web-app` bundles and validated live via `pnpm test:client:whole` (mounts the exact filtered `webApp.rows` derived from `cordis.patch.yml` into `TestClient`) and `checks/release/profile-smoke.mjs` (clean install + boot).
- Risk: `sharedSmoke` in `profile-smoke.mjs` overrides `ui-chat` with `{ transcriptView: detailed }`; since `- id: ui-chat` is a wholesale row replacement in Cordis patches, a user profile patch setting only `transcriptView` replaces the bundle's `ui-chat` row cleanly as verified by `dsh-bundle-composition.spec.mjs`.

## Migration Plan

none (declarative bundle composition change; existing profiles automatically compose the updated defaults on restart while existing user profile patches continue to win).
