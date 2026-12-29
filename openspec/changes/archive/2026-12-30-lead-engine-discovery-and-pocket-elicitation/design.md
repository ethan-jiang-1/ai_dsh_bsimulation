# Design

## Context

- Touched DSH plugin planes: both (deterministic host runtime `src/host/` + model-visible Lead surface `presets/lead/` and `scaffold/`).
- Checked rejected: `R-001`, `R-003`, `R-014`, `R-015`, `R-016`, `R-017`, `R-018`, `R-019`, `R-032`, `R-054` (zero `vendor/dsh/` edits; zero runtime npm deps; no `ctx.skills.registerProvider` leakage to worker presets; resident byte ceilings enforced; no per-call `timeout`; Pre-Case Triage strictly before H0 with no extra mid-`basis` card; `bsim` remains sole `state.json` writer; zero `artifacts/basis` gate mutation).

## Goals / Non-Goals

- Goals:
  1. Expose 5-engine manifests, SOP guides, and minimal JSON examples via `ctx.bizsim` and the Lead-only 8th read-only host tool `bizsim_methods({ action: 'list' | 'describe', method? })` (available both pre-case and in-case for non-viewer Leads; strictly hidden and denied for workers, subagents, and read-only view sessions).
  2. Expose `bizsim_case({ action: 'method_set', method, reason? })` delegating via `execFile(..., { shell: false })` to `bsim method set`.
  3. Preserve `method=<id>` in `renderCaseAnchor` even when `run=<long-slug>` would otherwise force dropping `flags` under the 250 B cap.
  4. Replace the retired single-engine `multi-period-cashflow` Lead skill with static drift-checked `presets/lead/skills/sim-engines/SKILL.md` (verified by `tools/build/method-manifests.ts --check` in the `pack` gate), keeping skill count at 12 and all `R-015` byte ceilings green.
  5. Upgrade `start`/`basis`/`simulate` in one pass for 5-engine routing, `basis_authorize` method-switch disclosure, Pre-Case ≤3-question pocket-ledger triage (`QuestionComposer` radio options hold only non-input choices; numbers go in `InlineAnswerRow`), and green/yellow/red degradation aligned with existing `gates/basis.ts` (`human_now: verify against reverse_breakeven threshold`) and `gates/sources.ts` (`SRC-N`, `readiness: reference_only`, `sha256: not_available`).
- Non-Goals:
  - No `vendor/dsh/` edits or global `ctx.skills.registerProvider`.
  - No client `BIZSIM_TYPED_TOOL_NAMES` or `tool.call.toolview` updates (deferred to Change 4/4).
  - No Cockpit HTTP routes, bundled specimens, or React labs (Changes 3/4–4/4).

## Decisions

1. **Dedicated `BIZSIM_METHODS_TOOL_NAME = 'bizsim_methods'`**:
   - Exported alongside `BIZSIM_CASE_ENTRY_TOOL_NAME` in `src/host/typed-tools.ts` and included in `BIZSIM_ALL_HOST_TOOL_NAMES` (now 8 tools) and `BIZSIM_HOST_TOOL_READONLY` (`bizsim_methods: () => true`), while keeping `BIZSIM_TYPED_TOOL_NAMES` (`['bizsim_calc', 'bizsim_state', 'bizsim_check']`) and `BIZSIM_DEEP_TOOL_NAMES` unchanged so existing client `tool-views.tsx` contracts remain untouched until Issue 04.
   - Visibility in `visibleToolNamesFor`: exposed to any non-viewer Lead session that is either `isLeadActiveCase` OR `isLeadWorkspaceReady` (so Lead can call `bizsim_methods` on an empty workspace before H0 AND inside any active case); hidden from workers, subagents (`origin === 'subagent'`), read-only viewers (`isHostViewSession`), and non-workspace unbound sessions.
   - Monotonic `ctx.tools.guard()` enforces the exact same predicate (`isLeadActiveCase || isLeadWorkspaceReady`) and denies all others fail-closed with `BIZSIM_TOOL_ROLE_DENIED`.
   - `retry-breaker.ts`: automatically treats `bizsim_methods` as read-only exempt via `isReadOnlyBizSimHostTool` and adds `'bizsim_methods'` to `GATE_TRIP_ALLOWED_TOOLS` so Lead can still inspect engine schemas when `gateStreak` trips.
2. **`ctx.bizsim` Manifest & Guide Facade**:
   - Extend `BizSimHostService` (`src/host/bizsim-service.ts`) with `listMethodManifests()`, `getMethodManifest(id)`, `getMethodGuide(id)`, and `describeMethod(id)` (returning `{ manifest, guide_markdown, minimal_example }` using `SIMULATION_METHOD_MANIFESTS`, `SIMULATION_METHOD_GUIDES`, and `getNodeSimulationMethod(id).minimalExampleJson()`).
3. **`bizsim_case({ action: 'method_set' })`**:
   - Case-level write action (`WORKSPACE_CASE_ACTIONS` excludes it; `BIZSIM_HOST_TOOL_READONLY.bizsim_case` returns `false` for `method_set`), delegating with `shell: false` to `['method', 'set', runDir, '--method', method, ...(reason ? ['--reason', reason] : []), '--json']`.
4. **Priority-Preserving `case-anchor.ts` Truncation**:
   - When `[...core, ...flags, tail]` exceeds `MAX_CASE_ANCHOR_BYTES` (250 B) due to a very long `run_id`, compute the UTF-8 byte budget left for `run=<id>` after reserving the fixed fields (`phase`, `status`, `iter`, `lang`, `method=<id>`, `blocked=1`, `pending=<type>`, `tail`) and truncate `runId` first (never dropping `method=<id>` unless fixed non-run fields alone somehow exceed 250 B, in which case standard fallback + UTF-8 trim still enforces `<= 250 B`).
5. **Static Lead-Only `sim-engines/SKILL.md` + Drift Check (Reinforced S1)**:
   - Retire the single-engine `multi-period-cashflow` Lead skill and create `presets/lead/skills/sim-engines/SKILL.md` (with `description: Use ...` without unquoted `: `).
   - Extend `tools/build/method-manifests.ts` (`checkMethodManifests`) to verify `presets/lead/skills/sim-engines/SKILL.md` exists (not symlinked) and references every registered method ID, `artifact_file`, and `bizsim_methods` so the `pack` gate catches any drift between `ENGINE.md` specs and the Lead discovery skill.
   - Keep `lead/preset.patch.yml` (`+17 B` for `bizsim_methods`), `start/SKILL.md` (`<= 6270 B`), `basis/SKILL.md` (`<= 4096 B`), `simulate/SKILL.md` (`<= 4096 B`), and `sim-engines/SKILL.md` (`<= 4096 B`) strictly within `R-015` budgets and refresh `snapshots/surface/assembled.json` via `tsx checks/release/profile-smoke.ts --record-surface`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `bizsim_methods` role & scope guard | Missing `action` fails schema/decoder before returning data | Unknown `action` or unknown `method` on `describe` fails closed with explicit error | Unbound non-workspace session, worker preset (`analyst`/`critic`/`panelist`/`validator`), or `origin === 'subagent'` hidden and denied (`BIZSIM_TOOL_ROLE_DENIED`) | Non-viewer `lead` on workspace (even 0 cases) or active bound case sees and executes `list`/`describe` read-only | Read-only viewer session (`isHostViewSession`) denied (`BIZSIM_TOOL_ROLE_DENIED`); new Lead session on workspace/case allowed | After invalid `method` error, retry with valid registered method succeeds cleanly without side effects |
| `bizsim_case(method_set)` scope guard | Missing `method` fails closed before spawning `bsim` | Non-string or unregistered `method` fails closed without writing `state.json` | Unbound Lead, worker, subagent, viewer, or v11 / post-`basis_authorize` run denied fail-closed | Active bound Lead case in `intake/framed/basis` with `basis_digest === null` and unapproved ledger delegates to `bsim method set --json` | Session-scoped active case check; non-owner or viewer session refused | After fixing missing/invalid method or removing conflicting scenario file, retry succeeds cleanly |
| `method-manifests --check` (`sim-engines` drift) | Missing `presets/lead/skills/sim-engines/SKILL.md` fails `pack` gate | Missing any registered method ID or `artifact_file` or `bizsim_methods` mention fails `pack` gate | Stale `sim-engines/SKILL.md` after registering a new engine fails `pack` gate | Synced `sim-engines/SKILL.md` covering all registered methods passes cleanly | Pure deterministic repo gate (sessionless) | Updating `sim-engines/SKILL.md` restores green `pack` gate |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `bizsim_methods` & `bizsim_case(method_set)` | `method_set` delegates to `bsim method set` which refuses symlinked `state.json`, `DECISIONS.md`, and `scenarios/*` (`G18`) | Unreadable `state.json` or corrupt `DECISIONS.md` fails closed before mutating state |
| `method-manifests --check` (`sim-engines`) | Symlinked `presets/lead/skills/sim-engines/SKILL.md` refused via `lstatSync` (`isSymbolicLink()`) | Non-file or unreadable `SKILL.md` fails closed with explicit error |

## Alternatives

- Global `ctx.skills.registerProvider` exposing 5 per-engine skills: rejected because it leaks engine skills to all 4 worker presets (`R-014`) and bypasses static `surface-source` byte metering (`R-015`).
- Promote to openspec/rejected/: no (existing R-014, R-015, R-017 already govern these boundaries)

## Risks / Trade-offs

- `start/SKILL.md` is at `6240 / 6270 B` and total `patchBytes` at `16436 / 16500 B`. Adding concise pocket-ledger triage + 5-engine guidance requires careful wording compression while preserving every existing contract assertion verified by `kickoff-briefing.spec.ts`, `presets.spec.ts`, `preset-instruction-truth.spec.ts`, `agent-preset-default.spec.ts`, `run-settings.spec.ts`, and `multi-period-cashflow.spec.ts`.

## Migration Plan

none
