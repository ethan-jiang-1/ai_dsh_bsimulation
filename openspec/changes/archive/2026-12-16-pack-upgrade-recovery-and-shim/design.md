# Design: pack-upgrade-recovery-and-shim

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-795 | Case enters `compatible_drift` after pack upgrade | `pack_compat` shows `bsim accept-pack <run>` text only; no clickable Web/host recovery action | `tests/contracts/cockpit-client-interactions.spec.ts` :: `a drifted case exposes an accept-pack action that records pack_accept and unlocks writes` |
| BUG-798 | Case scaffolded before `COMPAT_FALLBACK_VERBS` runs `./bin/bsim status` or `accept-pack` after upgrade | Old `bin/bsim.mjs` exits 127 on `status` / `accept-pack`, blocking documented recovery | `tests/cli/pack-compat-fallback.e2e.ts` :: `a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade` |

## Context

- Touched DSH plugin planes: deterministic software plane (`lib`, `scripts/bsim`, `host`, `cockpit` routes + client UI).
- Checked rejected: `R-019`, `R-028`, `R-037`, `R-042`, `R-044` (`run`, `cockpit` — cockpit client never writes case files directly; acceptance triggers host `POST /bizsim/case/accept-pack` which invokes the single `acceptPackForRun` transaction in `src/lib/pack-accept.ts` only on explicit user click; all UI strings live in bilingual dictionaries).

## Goals / Non-Goals

- Goals:
  - One shared single-writer `acceptPackForRun(runDir)` in `src/lib/pack-accept.ts` called by both `bsim accept-pack` and `POST /bizsim/case/accept-pack`.
  - Refresh stale (`!COMPAT_FALLBACK_VERBS`) non-symlink `bin/bsim*` wrappers cleanly via `refreshCaseCliShims` during `acceptPackForRun`, `enterSession` (`mode: 'bind'`), and `bsim setup` (for setup's workspace cases), while still blocking all write verbs (`decide`, `advance`, etc.) until explicit acceptance.
  - Render an interactive bilingual accept button in `CompatBreakerBanners` when `compat.recoverable` is true (`compatible_drift` or `legacy`), `runPath` is present, and the view is not read-only (`!readonly`).
- Non-Goals:
  - Auto-accepting drifted packs without user action.

## Decisions

1. **Single-writer `acceptPackForRun` & `refreshCaseCliShims` (`src/lib/pack-accept.ts`)**:
   - Move `acceptPack` transaction from `scripts/bsim/commands/compat.ts` into `acceptPackForRun(runDir)` (locking via `withLock`, enforcing `isSupportedSchema`, `compareAgentPack`, writing `pack_accept` + `logs/checks.md`, plus calling `refreshCaseCliShims(runDir)`).
   - `refreshCaseCliShims(runDir)` inspects `runDir/bin/bsim.mjs` (rejecting symlinks via `lstatOrNull`): if missing or lacking `'COMPAT_FALLBACK_VERBS'`, atomically refreshes `bin/bsim` (`writeRunCli`), `bin/bsim.mjs`, and `bin/bsim.cmd` from `scaffold/templates/run/bin/`. Notice: does NOT touch `state.json` or unlock writes — `bin/bsim.mjs` only allows `COMPAT_FALLBACK_VERBS` (`status`, `accept-pack`, `migrate-case`) until explicit `accept-pack`.
2. **Host route `/bizsim/case/accept-pack` & upgrade hooks (`routes.ts`, `workspace.ts`, `setup.ts`)**:
   - Add `POST /bizsim/case/accept-pack` in `routes.ts` (admitted host connection, `isRunDir` + `assertContainedRun`, invokes `acceptPackForRun(run)` under lock, returns `{ accepted: true, status: statusOf(state) }` or structured 400/409).
   - Call best-effort `refreshCaseCliShims(run)` when `enterSession` binds a case (`mode === 'bind'`) and across `workspace`'s runs when `bsim setup` runs with a workspace!
   - Enhance `pack-id.ts` mismatch message and `scaffold/AGENTS.md` / `OPERATIONS.md` to mention installed profile CLI fallback in addition to `./bin/bsim accept-pack`.
3. **Client UI button (`dossier-sections.tsx`, `brief.tsx`, `actions.ts`, `store.ts`, dictionaries)**:
   - Export `acceptCasePack(runPath)` in `actions.ts` -> calls `POST bizsim/case/accept-pack { run: runPath }`, checks `.ok`, and invalidates cached projection entries (`invalidateProjectionByRunPath` or session key) so the UI refreshes immediately.
   - Pass `runPath`, `readonly`, and optional `onAcceptPack` into `CompatBreakerBanners`; when `compatBanner.recoverable && (status === 'compatible_drift' || status === 'legacy') && runPath && !readonly`, render `<Button tone="primary" size="sm">` cleanly with in-flight guard & error notice.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `compatible_drift` / `legacy` (`!readonly`) | Drift badge | Compat banner shows version delta + Accept pack button | Same compat banner with Accept pack button | Same | Unlocked after Accept pack click + projection reload |
| `readonly` view / `incompatible` | Same | Banner shows info/error; NO Accept button when `readonly` or `!recoverable` | Same | Same | Locked |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `ui-primitives` `Button` | Existing `primitives.tsx` `Button` adapter | Key parity checked in `zh`/`en` dictionaries |

- [x] Failure & degraded error paths (`POST /bizsim/case/accept-pack` 4xx/5xx/network reject) surface inline error without unhandled rejection
- [x] Rapid double-click guarded via local `busy` ref/state
- [x] Standard compact button inside existing banner flex container
- [x] Button focusable and keyboard-activatable

## Alternatives

- Promote to openspec/rejected/: no (reuses existing `bsim accept-pack` and host route seams cleanly)

## Risks / Trade-offs

- Refreshing `bin/bsim*` checks `lstatOrNull` first so symlinked/adversarial bin paths never follow outside `runDir`.

## Migration Plan

none
