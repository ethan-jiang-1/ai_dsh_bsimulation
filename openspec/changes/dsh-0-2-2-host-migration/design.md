# Design

## Context

- Plane: both (deterministic software plane + model-visible agent plane).
- Checked rejected: R-001 (`vendor/dsh` read-only clean upstream sync only), R-003 (zero runtime npm deps), R-004 (BizSim inserts zero AT rows, refuses `@deepseek-ai/dsh-experimental-agent-team-profile`, disables `ui-agent-team`), R-008 (no `export default` on host entry), R-011 (no ambient skill root injection — disable `skill-office`), R-012 (version bump `0.6.0` + bounded `engines.dsh` + honest `engines.node`), R-016 (one-way `send_message`, no `bash sleep`, finite `ask_user_question`), R-059 (polite guest, no `~/.dsh` writes or port `3080`), R-040..R-046 (client slot/bundle/testing invariants).

## Goals / Non-Goals

- **Goals**:
  1. Cleanly move `vendor/dsh` to `dsh-v0.2.2-rc.5` (`9c2670d3bce5275e0d1610272958121af87787bb`) with zero modifications inside `vendor/dsh/` and all 7 upstream upgrade guides reviewed.
  2. Simplify `tools/dev/vendor-build.sh` to delegate to upstream `0.2.2`'s native `build:artifacts` + manifest entry post-check, retiring obsolete `vendor-typert-emit.mjs` and `vendor-host-bundle.config.ts`.
  3. Honestly align `0.6.0` to `engines.dsh: ">=0.2.2-rc.5 <0.3.0"`, `engines.node: ">=24.9.0"`, `peerDependencies: ">=0.2.2-rc.5"`, root `packageManager: "pnpm@11.28.5"`, and Node 24 across all 5 CI jobs.
  4. Adapt Lead preset (`list-agents` removed, `tool-subagent-control` explicit `interrupt: false`), `cordis.patch.yml` (disable `skill-office`, `ui-agent-team`, `ui-brand-official`; follow `0.2.2` `fs-observation-policy` default off), client `ExpertToolCard` (`block.meta.name` + `started subagent <name>` → `subagentCatalog` `id || name` UUID resolution), and all probes/tests/snapshots.
- **Non-Goals**:
  - Supporting both DSH `0.2.1` and `0.2.2` in `0.6.0` (`0.5.6` remains on `master`/tag for `0.2.1` + Node 22).
  - Enabling `apply_patch` or modifying `vendor/dsh/`.
  - Re-opening `T-029..T-032` (confirmed not solved in `0.2.2-rc.5`).

## Decisions

1. **D1 — Clean `0.6.0` + `Node >=24.9.0` cutover**: `@deepseek-ai/dsh@0.2.2-rc.5` (`vendor/dsh/apps/cli/package.json:188`) requires `node >= 24.9.0`. Root and pack `package.json`, `.github/workflows/release-canary.yml` (all 5 jobs), `tools/release/manual-facts.mjs` + `export-dist.mjs`, and docs all declare `>=24.9.0` and `>=0.2.2-rc.5 <0.3.0` from single sources.
2. **D2 — Follow `0.2.2` `fs-observation-policy` default off**: Keep zero override row in `cordis.patch.yml`. Upstream retains read-before-write prompt guidance, review capture, sandbox confinement, and `fs/observed` events; BizSim already protects `state.json`/`CURRENT.md` via single-writer `bsim` (`CHARTER §2`) and `human/ANSWERS.json`/`bin/bsim` via host guards; disabling prevents wasted `FS_NOT_OBSERVED` retries on `bsim init` scaffold templates.
3. **D3 — Explicit `interrupt: false` on Lead `tool-subagent-control`**: Aligns Lead with `0.2.2` `dsh-base` and built-in Web presets (`standard`/`cordis`/`ptc`), avoids premature mid-write subagent kills, and drops 1 unused tool from Lead's per-turn schema while gaining `list_agents` and `wait_agent` from the main entry.
4. **D4 — Disable host-plane `skill-office` in `cordis.patch.yml`**: Preserves `R-011`, `R-014`, and `R-015` across all 5 roles; BizSim owns deterministic binary ingestion via `bsim ingest`.
5. **D5 — Disable `ui-agent-team` and `ui-brand-official` in `cordis.patch.yml`**: Isolates conflicting Team mode UI (`R-004`) and DeepSeek's home pixel-whale `<canvas>` from BizSim's branded commercial hero (`cockpit/ui`), preserving `R-059` polite-guest overridability.
6. **D6 — Native `build:artifacts` wrapper in `tools/dev/vendor-build.sh`**: Calls `pnpm --dir vendor/dsh run clean` (when `--clean`) and `pnpm --dir vendor/dsh run build:artifacts`, followed by the manifest main-entry existence assertion.
7. **D7 — `ExpertToolCard` dual UUID + short-name resolution**: `extractSubagentRef(block)` reads `block.meta?.name` first, then parses `started (?:background subagent job|subagent) (\S+)` from text content; `useSessions` selector matches `subagentCatalog` by `item.id === ref || item.name === ref` to resolve the real `SessionId` (`entry.id ?? ref`) for `state.byId`, `useSessionStatus`, and `subagentChatAddress`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake | Unchanged (4-cue commercial card) | Unchanged (guide card) | Unchanged | Unchanged | Blank hero keeps BizSim brand without `ui-brand-official` whale or `ui-agent-team` toggle |
| ready | Unchanged | Unchanged | Unchanged | `ExpertToolCard` resolves both UUID and `0.2.2` short-name subagent refs via `subagentCatalog` to live status & child chat | Unchanged |
| not_ready+HITL | Unchanged | Unchanged | Unchanged | Live running `ExpertToolCard` dot resolves via `entry.id` from `subagentCatalog` | Unchanged |
| legacy | Unchanged | Unchanged | Unchanged | Historical UUID-addressed `started subagent <uuid>` entries resolve identically | Unchanged |
| error | Unchanged | Unchanged | Unchanged | Malformed args / missing catalog entry degrades gracefully without throwing (`canInspectChild` falls back safely) | Unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-subagent/projection-types` | `SubagentCatalogEntry` (`{ id, createdAt, mode, label?, name? }`) | `subagentCatalog` rows carry both `id: SessionId` and `name?: string` in `0.2.2` |
| `@deepseek-ai/dsh-tool-subagent` | `render` text `started subagent ${value.name}` + `meta: { kind: 'activation', name }` | Top-level result exposes `name` in both `block.meta` and text content |
| `@deepseek-ai/dsh-client-ui-chat` | `Config` (`transcriptView`, `collapseTiming`, `foldedReplies`, `performanceUsage`, `linkOpening`) | `foldedReplies` carries a schema default; wholesale `- id: ui-chat` override stays safe |
| `@deepseek-ai/dsh-client-ui-primitives` + `ui-conversation` + `ui-settings-general` | 18 primitives, 17 slots, 7 `shell.mjs` DOM anchors, `SettingsRoot.tsx:88` `scrollIntoView` | All 7 DOM anchors preserved; jsdom test setup adds `scrollIntoView` polyfill |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable / missing `subagentCatalog` entry) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (unchanged viewer/action guards verified under whole-client suite)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (no layout CSS changed; verified via DOM replay / whole-client)
- [x] Keyboard Enter / Escape focus retention verified (existing whole-client & cockpit tests kept green)

## Alternatives

- **Dual-host compatibility (`0.2.1` + `0.2.2`)**: Rejected because `tool-subagent-list-agents` removal and `dsh-base` row changes make a single `cordis.patch.yml` / `preset.patch.yml` unable to activate cleanly on both hosts; keeping `0.5.6` on `master`/tag is cleaner.
- **Counter-overriding `fs-observation-policy: disabled: false` and keeping `interrupt: true`**: Rejected because it fights `0.2.2`'s calibrated host defaults, re-introduces `FS_NOT_OBSERVED` retry friction on pre-scaffolded files, and exposes unused `interrupt_agent`.
- Promote to openspec/rejected/: no (existing R-001, R-004, R-011, R-012, R-016, R-059 already cover the durable boundaries)

## Risks / Trade-offs

- **One-way session store upgrade (`0.2.1` → `0.2.2`)**: Sessions that spawn named subagents under `0.2.2` write `subagent/catalog` payload v3, which `0.2.1` rejects. Mitigated by documenting the one-way upgrade & backup advice in `CHANGELOG.md` and `_dist/安装手册.md`.
- **Upstream React `setState-in-render` warning (N-2)**: Verified zero BizSim render-time store writes; confirm after disabling `ui-agent-team` + `ui-brand-official` and narrow `dsh-whole-client.vitest.ts` crash matcher so real `SlotErrorBoundary` crashes stay fatal without false-tripping on benign upstream React warning component stacks.

## Migration Plan

1. Front-load new/updated red tests (P1-1 short-name subagent resolution, `subagent/catalog` v3, `0.2.2` preset & bundle composition guards, `ui-chat` 5-key guard, `profile-smoke` / `eval` expectations).
2. Execute W1 (pin/MANIFEST/gates/Node 24/CI/`vendor-build.sh` simplification/`package.json` `0.6.0` + `pnpm install`), W2 (presets/`cordis.patch.yml`/`tool-views.mjs` + `build:client`/docs), W3 (probes/tests/snapshots refresh), W4 (release manual/`export-dist`/mutant baseline), and W5 (full verification + global `dsh@0.2.2-rc.5` isolated install & boot smoke).
3. Rollback if needed: `master` remains untouched at `0.5.6` + `dsh-v0.2.1-rc.5`.
