# Design

## Context

Current owners: the host cockpit read model in `src/cockpit/{projection,process,studio,cases,routes}.ts` and its browser twin in `src/client/contract/types.ts` both declare the wire DTOs; `src/shared/contracts.ts` is today only the *other* `ProjectionData` copy. `writeRunSettings()` in `src/lib/run-settings.ts` reads and rewrites `_run-settings.json` without a lock; `RunSettingsDto` there has zero callers while the client and lib each declare a drifting `RunSettings`. `src/lib/brief-core.ts` exposes one loose `DecisionBrief` (leaves `unknown`, index signature); the `brief-*` and `executive-brief-export` readers re-filter `Record<string, unknown>` to compensate.

Touched DSH plugin plane: **deterministic software plane** (host HTTP read model + client store/contract modules). No model-visible preset/skill/scaffold text changes.

- Checked rejected: R-037–R-046 (cockpit domain) and R-032–R-036 (artifacts domain) — none forbids this change; R-003 keeps the JSON narrowing zod-free, R-028 keeps `v7..v14` reads in memory only, and R-030 keeps runtime validation authoritative over static types.

## Goals / Non-Goals

Goals: one shared DTO declaration set for the host producer and client consumer; one zero-dependency wire-narrowing helper at the client boundary; a coded 400 for an unknown `detail`; one `RunSettings` type and a workspace-level lock around the whole settings read-modify-write; one `ValidatedBrief` parser whose legacy alias normalisation is read-only.

Non-Goals: discriminated `NoRunProjection | ActiveRunProjection`; removing `< v7` branches; external schema libraries; state/gate constructive-type work, write-path atomicity or shell-seam work (changes 2–4); `vendor/dsh` edits; changing the authored JSON or its digest.

## Decisions

1. **One shared DTO home.** Move the wire shapes of `ProcessDetail` (incl. gates/verdicts/scope/pev/hitl), `StudioData` (incl. basis/source/derived/verdict rows, now with `StudioBasisItem.route` and nullable confidence), `CaseRunRow`/`WorkspaceCasesRow`, and the canonical `RunSettings` into `src/shared/contracts.ts`. The client `types.ts` re-exports them; the host modules import the shared declarations and keep only narrower producer-local refinements where they need required fields (e.g. `RunProjection extends ProjectionData`). No converter file is added.
2. **`breaker` belongs to the producer.** `buildProjection(runDir, { retryBreaker, sessionId })` reads `readRetryBreakerSnapshot`; the route passes the tracker and the same session id it used before and no longer spreads `breaker` onto the response. Only a truthy snapshot adds the key, so absent-breaker JSON is unchanged. `RunProjection extends ProjectionData` is the compile-time check that the producer payload satisfies the shared wire type.
3. **Drift corrections at the shared leaf**: `ProcessGateEntry.last: string | null`, drop the client-only ghost `ProcessDetail.conditions` (the projection's `process.conditions` is the one source and `view-model` reads it), add `StudioBasisItem.route`, widen `StudioVerdictRow.confidence` to `number | null`, type process verdicts/confidence to the normalised string/number-or-null the host now emits, add the host-only optional fields (schema, at, risks, location, …) to the shared wire shape.
4. **Zero-dependency narrowing.** One new `src/client/contract/wire.ts`: a single `decodeWire` entry point plus per-endpoint shape guards/types; every `response.json() as T` in `src/client/**` is replaced with it. The guard validates the top-level object and the endpoint's wire-required discriminant plus the type of each known field it carries; a miss throws a `WireShapeError`, which falls into the caller's existing `.catch`/error state. No extra error surface, no Zod (R-003).
5. **`detail` validation.** At the top of `projectionRoute` (after the method check) accept only absent/`process`/`studio`; anything else answers `400 {error, code: 'invalid-detail'}` before any run or specimen read. Remove the `isRecord(payload) ? payload : {}` fallback in `casesRoute` because the surrounding guard has already proven the payload is an object (the BUG-1208 `readPostJsonObject` behaviour is untouched).
6. **Workspace-level settings lock.** Reuse the existing synchronous lock primitive shape (exclusive-create token, stale reclamation, `lockWaitMs()` cap) at a workspace/run-set-level path beside `_run-settings.json` (e.g. `<workspace>/runs/_run-settings.json.lock`), not `withLock(runDir)`. The lock wraps the entire validate → read → merge → normalize → tmp → rename sequence; the temp file is removed on failure. The synchronous wait bound is inherited from `lockWaitMs()`; a held lock fails closed rather than mutating. Re-entrance is not added (and the lock is not shared with the run lock).
7. **`ValidatedBrief`.** `parseValidatedBrief(raw, options)` runs the existing validation once and returns `{ ok, raw, value, errors, missing }`: `value` is the strongly-typed shared `ProjectionBrief` view (aliases folded in memory, extra authored fields spread through), `raw` is the parsed authored object. `readBrief` returns `{ brief: value, raw, text }`; `validateBrief` returns `{errors,missing}` from the parser. Production readers consume `value` (readiness, render, crosscheck, projection, executive export); only the write paths and digest source use `raw`. Legacy aliases (`against.dissent[].dissent`, `against.red_team[].criterion`, integer `ask.recommended`) normalise read-only (invalid integers become null); `v13+` cross-check strictness is unchanged. The brief-shape `Record<string, unknown>`/`isRecord` filters in the read path are gone; the validator input, separately parsed basis/scenario ledgers and raw write-path clones keep their runtime guards. Error messages and field names stay the same.
8. **Wire snapshot first.** Before touching `buildProjection`/routes, a characterization suite records the legal wire JSON (the `/bizsim/projection` route with and without breaker, the no-run answer, `buildProcessDetail`, `buildStudioDetail`, the cases rows and the settings read result) for a canonical run; only normalisations for unstable absolute paths/timestamps/digests are allowed. The snapshot must stay byte-identical after the producer refactor. Client JSON is narrowed through one zero-dependency helper; every `response.json()` site (not only `as T` casts) is routed through it and arrays are no longer accepted where the wire says object.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | unchanged rendering; reads only shared DTO fields | unchanged; malformed HTTP JSON now lands in the existing error banner | unchanged; studio detail only narrows on the wire | unchanged; ghost `conditions` read removed, projection conditions remain the source | unchanged; settings lock is server-side |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| DSH web server route seam (registration only, no `vendor/dsh` change) | existing `registerCockpitRoutes` handlers; client fetch only | SSE/poll contract unchanged; only JSON decoding is stricter |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection — malformed wire payloads reach the existing catch/error states (per-endpoint negative tests)
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery) — settings writes now serialise under the workspace lock; existing latest-wins code untouched
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap — no CSS/layout change
- [x] Keyboard Enter / Escape focus retention verified — no keyboard path change

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `GET /bizsim/projection?detail=` validation | absent / `process` / `studio` allowed | unknown value → `400 {code:'invalid-detail'}` before any read | same accepted values kept | only the three accepted values | same for any session/run | repeated request keeps 400 until corrected |
| client JSON wire narrowing (projection, process, studio, settings, cases, workspace, activate, create, accept-pack, intake) | well-formed payload passes unchanged | null/array/missing required top-level shape → existing error state | old valid payloads still accepted; optional fields stay optional | same per-endpoint contract | same guard for both | retry after a valid payload loads |
| workspace settings read-modify-write lock | lock acquired beside `_run-settings.json` | unreadable/symlink/non-object file → `settings-unreadable`, disk unchanged | pre-existing settings keep locale; normalised the same | same workspace path/lock | one workspace lock shared across sessions | stale lock reclaimed by the existing primitive; a held lock fails closed after `lockWaitMs()` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| workspace settings lock | `_run-settings.json` symlink stays `settings-unreadable` | unreadable/damaged settings fail closed without replacing the file |

## Alternatives

- **Zod / Valibot runtime schemas**: would reduce validator code but adds a runtime npm dependency and breaks the offline tarball contract — rejected by R-003. The zero-dependency helper is small enough for the handful of wire shapes.
- **Discriminated `NoRunProjection | ActiveRunProjection`**: would make absence explicit but churns every client reader and every test literal; the design defers it (not this change).
- **Keep `DecisionBrief` loose and cast to `ProjectionBrief` at the projection boundary**: cheap, but the host would still claim a shape it never proved — false single source. Use the validator as the only crossing.
- **Normalise legacy brief aliases back to `DECISION.json`**: would simplify later reads but mutates authored cases and changes digests, violating R-028 and the read-only run contract.
- **Reuse `withLock(runDir)` for settings**: wrong granularity (one run file vs a workspace-owned `_run-settings.json`) and would interleave with run writers. A separate lock beside the settings file is used instead.
- **Async backoff for the settings lock**: not introduced; the existing synchronous `Atomics.wait` primitive is reused as the design instructs, with the wait bound in Risks.
- **Write the breaker only in the route (status quo)**: leaves the host producer not assignable to the shared wire type; move it to the producer and pin it with the compile-time assertion.
- Promote to openspec/rejected/: no (`no durable new rejection; the alternatives above are local design trade-offs already covered by R-003/R-028`)

## Risks / Trade-offs

- [Synchronous settings lock blocks the host event loop up to `lockWaitMs()` (default 2000 ms) while a writer holds it] → the critical section is tiny (one small file read + JSON + rename), the wait bound is explicit via `BSIM_LOCK_WAIT_MS`, and a busy lock fails closed rather than waiting forever. A later async backoff can change only the primitive; no API shape depends on it.
- [Shared DTO tightening breaks client/test literals (e.g. newly nullable confidence, required producer fields)] → keep the shared wire shapes optional where the client view was optional; add the host-only fields as optional; compile and fix directly; the parity suite is switched to real payloads so a mismatch is caught at compile time.
- [Wire JSON changes for a legal request] → golden snapshot taken before the producer edit; only path/timestamp normalisation; refactor keeps field presence (breaker only when truthy).
- [Legacy brief digest changes because a normalised view is used] → `briefDigest` keeps receiving the raw authored object; alias normalisation is in-memory only and never written. `v7..v14` replay suites stay green.
- [Stricter client narrowing rejects a payload that used to work] → validate only the endpoint's wire-required top-level discriminant plus types of fields that are present; optional fields stay optional; real route responses are the positive fixtures.
- [Scope creep into changes 2–4] → explicitly out of scope; `RunSettingsDto` removal and the shared `RunSettings` are this change's single-type cleanup.

## Migration Plan

none: no existing run, profile, state schema or main-spec identity moves; legacy briefs and `_run-settings.json` keep their on-disk shape and read path.
