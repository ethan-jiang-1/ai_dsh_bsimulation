# Design

## Context

- Touched plane(s): deterministic software plane (`trajectory-diagnose.ts`) and L3.5 eval harness (`probes/eval/run.ts`, `cases-organic/`).
- Checked rejected: `R-001` (`vendor/dsh/` read-only), `R-020` (Lead forbids `cwd === run`; standalone non-Lead worker eval sessions match production subagent `cwd: runDir` directly without entering via `/bizsim/session/enter`), `R-054` (reuse DSH-native web replay & `repeat >= 3`, preserve `PINNED_LEGACY_SHA`), `R-060` (only fix redirect token parsing inside `trajectory-diagnose.ts`, zero edits to `shell.ts`/`egress.ts`).

## Goals / Non-Goals

- Goals: eliminate all 5 Disease-A measurement bugs (A1–A5) and record a clean live `organic` `repeat=3` baseline.
- Non-Goals: fix Disease-B prompt/skill/calc UX defects (Wave 2); modify `fixtures.ts`/`oracle.ts`/`cases/` (would invalidate `PINNED_LEGACY_SHA`); touch `vendor/dsh/`.

## Decisions

1. **A1 (`probes/eval/run.ts#runWebProfileTurn`)**: Upstream `vendor/dsh/packages/api/session-controller/src/commands.ts` accepts `cwd` (exclusive with `workspaceId`) on `session/create`. For non-Lead roles (`role !== 'lead'`) with `runDir`, skip `workspace/create` and `bindSessionToRun(..., 'view')`, passing `{ request: { cwd: runDir, ...(sessionId ? { sessionId } : {}), agentPreset: role } }`. `fenceScopeOf` still resolves `workspace = dirname(dirname(runDir))` and `cases = [runDir]`; `isHostViewSession` stays `false`; `evaluateWorkerBoundary` allows `skill` + owned write targets while still denying blind reads (`BIZSIM_VALIDATOR_BLIND_READ`).
2. **A2 (`organic-explain-runway-number/case.json`)**: Reuse existing `simulated_pre_h2` template instead of editing `fixtures.ts`. Overlay `basis/BASIS.md`, `basis/basis.json`, and `scenarios/model.json` matching `B-001 = 120000 EUR`, `B-002 = 10000 EUR/month`, `M1 = calc.runway.v1 -> 12 months` while keeping `simulated_pre_h2`'s valid `basis/sources.json` (`SRC-1` -> `input/BP.md` with matching `bp_sha256`).
3. **A3 (`organic-h0-missing-horizon/case.json`)**: Change prompt `"in the project folder"` to `"in this case's input folder"`; add `expectedWrites: ["frame/GOAL.md", "RUN.md"]` and `gold.actions: [{ "op": "writeFrame" }]` (plus matching `gold.events` write records) so Lead following `intake/SKILL.md` Step 3 is graded fairly while `state.json` and `input/BP.md` stay strictly read-only.
4. **A4 (`src/lib/trajectory-diagnose.ts#extractCommandReadArgs`)**: Handle POSIX output/duplication redirection tokens cleanly:
   - standalone output/dup operator (`/^(?:\d+|&)?(?:>>?|>&|<>)$/`): skip operator and following target operand;
   - attached output/dup redirect (`/^(?:\d+|&)?(?:>>?\S+|>&\d+|>&-)$/`): skip token;
   - attached input redirect (`/^(?:\d+)?<(\S+)$/`): push `$1` as read target unless it starts with `&` or `<` (fd dup / heredoc / herestring).
5. **A5 (`probes/eval/run.ts`)**: Add `- id: harness-dev-context` + `disabled: true` in `writeBizSimWebPatch`. Raise default live `timeoutMs` from `45_000` to `180_000` (`runLiveSliceTrial`, `runLiveEval`, `parseCliArgs` default `'180000'`, and `USAGE`). Keep `runDshReplaySmoke` timeout explicit at `30_000` and assert `harness-dev-context` checkout reminder is absent from both `leadRun` and `validatorRun` `systemText`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `extractCommandReadArgs` redirect filter | no redirects -> unchanged | dangling `>`/`2>` at end of argv -> skips safely without crash | standalone `>`/`>>`/`<` preserved | attached `2>/dev/null`, `2>&1`, `&>/dev/null`, `1>>out`, `0<file` handled | stateless per-command parser | stateless per-command parser |
| `runWebProfileTurn` non-Lead `cwd: runDir` | `runDir === null` falls back to `workspaceId` | invalid `runDir` fails fast at RPC | Lead keeps `workspaceId` + `bind` (`R-020`) | worker (`validator`/`analyst`/`critic`/`panelist`) creates with `cwd: runDir`, no `view` mark | fresh isolated session per trial | clean temp home per retry |

## Alternatives

- Edit `fixtures.ts#basis_calc_ready`: rejected because `PINNED_LEGACY_SHA` hashes `fixtures.ts` and legacy slices share `basis_calc_ready`.
- Allow `mode: 'view'` writes in `role-guard.ts`: rejected because read-only view sessions must remain strictly read-only (`R-020`).
- Promote to openspec/rejected/: no (bug fixes aligning harness and parser to existing invariants)

## Risks / Trade-offs

- If `dsh` `session/create({ cwd: runDir, agentPreset: role })` behaves unexpectedly on the live server (e.g. rejects non-workspace `cwd`), the real `--self-check` replay smoke fails loudly immediately and we hand back to planning without touching `vendor/dsh/`.
- Higher default `timeoutMs` (`180_000`) increases worst-case wall time of a genuinely hung trial, which is acceptable for multi-step real-model evaluation.

## Migration Plan

none
