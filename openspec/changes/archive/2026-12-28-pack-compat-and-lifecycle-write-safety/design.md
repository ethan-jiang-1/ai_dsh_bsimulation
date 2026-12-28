# Design

## Context

- Touched DSH plugin plane: deterministic software plane only (`packages/bizsim-pack/src/lib/`, `src/cockpit/routes.ts`, `scripts/bsim/commands/`). Zero `vendor/dsh/`, preset/skill, or client bundle changes.
- Checked rejected: R-019 (`bsim` stays sole atomic writer), R-024 (contained I/O preserved), R-026 (audit log writes unchanged), R-028 (historical, drifted, unpinned, out-of-range, and terminal cases stay untouched on disk unless explicitly migrated or accepted when active).

## Goals / Non-Goals

- Goals:
  - Stop infinite `accept-pack` retries on unpinned (`agent_pack` absent) runs by checking `pack_accept` before returning `'unpinned'`, and record `pack_accept.name`.
  - Block `accept-pack` on terminal (`closed`/`superseded`) cases across both CLI and `POST /bizsim/case/accept-pack`.
  - Make `bsim status` strictly zero-write (no lock, no `CURRENT.md` write) on terminal, out-of-range, unpinned, or mismatched runs, and restrict `describeManualDrift` to active `v14` runs.
  - Preserve `<14` source manuals and `reference/*` during `bsim migrate-case` and prevent `v9+` `DECISION.template.json` from entering `<9` runs during `bsim rerun`.
- Non-Goals:
  - Changing `bsim import` `0o644` handling for modified `bin/bsim` shims (security invariant verified by `round1-untrusted-input-containment.e2e.ts`).
  - Adding runtime exports to `src/lib/state.ts` (`PackAcceptRecord.name?` is type-only).

## Decisions

1. **Unpinned `pack_accept` resolution (`pack-id.ts`, `state.ts`, `pack-accept.ts`)**:
   - Add type-only `readonly name?: string | undefined` to `PackAcceptRecord` in `state.ts`.
   - Accept nullable `recorded` in `acceptedMatches`; check `acceptedMatches(accepted, null, current)` before returning `'unpinned'` in `compareAgentPack`, returning `{ status: 'accepted', recorded: {}, current, accepted, digest: 'full' }` when matched.
   - In `describeAgentPack`, format missing `name`/`version` as `'unpinned'` instead of `'unknown@unknown'`.
   - In `acceptPackForRun`, check `state.phase === 'closed' || state.status === 'superseded'` and throw `codedError('terminal-case', ...)`; persist `name: current.name` inside `draft.pack_accept`.
   - In `cockpit/routes.ts`, map `'terminal-case'` inside `ACCEPT_PACK_ERROR_MESSAGES` to `'terminal case cannot accept a pack update'`.
2. **Zero-write `bsim status` (`scripts/bsim/commands/lifecycle.ts`)**:
   - Read `state.json` unlocked first; compute `effectiveVersion = effectiveStateSchemaVersion(runDir, current) ?? 0`, `packResult = compareAgentPack(current.agent_pack, packIdentity(), current.pack_accept)`, and `isTerminal = current.phase === 'closed' || current.status === 'superseded'`.
   - Only when `isSupportedSchema(effectiveVersion) && !isTerminal && (packResult.status === 'match' || packResult.status === 'accepted')`, acquire `withLock` to re-read and `writeCurrent`.
   - Gate `describeManualDrift` on `!isTerminal && effectiveVersion === RUN_SCHEMA_VERSION`.
   - Wait: `checkAgentPack(runDir)` still runs unlocked for diagnostics; `bsim status` returns exit code `2` only for `problems.length > 0` as before.
3. **`v14`-only manual refresh (`scripts/bsim/commands/migrate.ts`)**:
   - Overwrite `MANUAL_FILES` and `reference/*` only when `effectiveStateSchemaVersion(rawSource, state) === RUN_SCHEMA_VERSION`; for `<14`, preserve the copied source manuals verbatim while still writing fresh `RUN.md`, `RUN_RECORD.md`, `CURRENT.md`, and `bin/bsim*` resolvers.
4. **`<9` template filter (`src/lib/write.ts`, `scripts/bsim/commands/rerun.ts`)**:
   - Add optional `skipTemplateFiles?: readonly string[] | undefined` to `rotateRunIterationDirs` (`fs.cpSync` `filter` callback matching normalized posix relative paths under `templateRoot`).
   - Pass `skipTemplateFiles: ['assessment/DECISION.template.json']` from `rerun.ts` when `(effectiveStateSchemaVersion(runDir, state) ?? 0) < 9`; keep the existing `/v4\+/` refusal message unchanged.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `compareAgentPack` unpinned acceptance | no `agent_pack` & no `pack_accept` -> `'unpinned'` | missing `name`/`version` formats `'unpinned'` | `v7..v9` with matching `pack_accept` -> `'accepted'` | drifted `current` vs `pack_accept` -> `'unpinned'` | pure function; session-independent | deterministic |
| `acceptPackForRun` terminal guard | active run allowed when mismatched/unpinned | invalid schema throws `unsupported-schema` | unpinned `v9` accepts once then throws `pack-already-accepted` | `closed`/`superseded` throws `terminal-case` (HTTP 400) | locked under `.bsim.lock`; session-independent | failed attempt leaves `state.json` untouched |
| `status` `canRefreshCompass` | active matched supported run refreshes `CURRENT.md` | unreadable state throws cleanly | unsupported, unpinned, drifted, or terminal skips lock & write | active matched/accepted `v14` writes `CURRENT.md` and checks manual drift | unlocked read for skipped cases | deterministic zero writes on skip |
| `migrate-case` manual refresh | `v14` refreshes `MANUAL_FILES` & `reference/*` | `<7` / `>14` refused before staging | `<14` preserves source manuals & `reference/*` | `v14` refreshes to current pack | staged copy; source untouched | staged failure cleans temp dir |
| `rerun` template skip | `v9+` copies full templates | `<4` throws `/v4\+/` | `v4..v8` skips `DECISION.template.json` | `v9..v14` keeps `DECISION.template.json` | locked with rollback `undo()` | retry-safe after rollback |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `status` / `acceptPackForRun` / `migrate-case` / `rerun` | existing `assertRealPath`, `withCaseMove`, `caseFiles` symlink refusals stay intact | `readState` throws typed errors without swallowing |

## Alternatives

- Force `bsim import` to set `0o755` on every imported `bin/bsim`: rejected — violates `round1-untrusted-input-containment.e2e.ts` which asserts untrusted modified shims MUST stay `0o644`.
- Always lock and write `CURRENT.md` in `bsim status` except on `closed`: rejected — still mutates drifted, unpinned, `superseded`, and out-of-range cases during read-only inspection.
- Promote to openspec/rejected/: no (local lifecycle write-safety tightening under existing R-028)

## Risks / Trade-offs

- A drifted `v11` run whose `CURRENT.md` is stale won't be overwritten by `bsim status` until the user explicitly runs `bsim accept-pack` or `bsim migrate-case`; that matches `R-028` zero-surprise read safety.

## Migration Plan

none — zero historical runs are modified on disk.
