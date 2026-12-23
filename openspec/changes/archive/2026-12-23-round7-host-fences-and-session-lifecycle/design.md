# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1062` | `apply_patch` header with `\u0085` NEL | Bypasses HITL/role/state fences | `tests/lib/host/round7-host-fences.spec.ts` :: `denies apply_patch headers carrying Unicode NEL whitespace` |
| `BUG-1063` | Symlinked `runs/case-link` | Dropped from `cases` and `unreadable`, failing open | `tests/lib/host/round7-host-fences.spec.ts` :: `fails closed when runs/ contains a symlinked case directory` |
| `BUG-1064` | Symlinked or foreign-workspace `workingDirectory` | Trusted by `resolveRunForSession` and `sessionDirectoryOf` | `tests/lib/host/round7-host-fences.spec.ts` :: `rejects symlinked and cross-workspace workingDirectory bindings` |
| `BUG-1065` | `deliverables/presented` from foreign/view/subagent | Stamps foreign `logs/present.jsonl` | `tests/lib/host/round7-host-fences.spec.ts` :: `ignores deliverables/presented outside session workspace or from view/subagent sessions` |
| `BUG-1066` | `enterSession(mode:'reset')` with sync `session-link` | Re-attaches single unowned case | `tests/lib/host/round7-host-fences.spec.ts` :: `does not claim unowned case during enterSession reset` |
| `BUG-1067` | Dormant `enterSession(mode:'bind', takeover:true)` | Leaves prior owner in `state.json` | `tests/lib/host/round7-host-fences.spec.ts` :: `releases prior owner on dormant bind takeover` |
| `BUG-1068` | `"Adopt without revision"` at `reviewed` | Bypasses `h2AdoptGuardReason` | `tests/lib/host/round7-host-fences.spec.ts` :: `guards Adopt without revision and w/o revision at reviewed` |
| `BUG-1069` | `basis/sources.json` = `{"sources":"restricted"}` | `shellEgressDecision` fails open | `tests/lib/host/round7-host-fences.spec.ts` :: `fails closed when basis/sources.json sources is not an array` |
| `BUG-1070` | `user-questions/request` from view or subagent | Silently answers headlessly | `tests/lib/host/round7-host-fences.spec.ts` :: `delegates view sessions and subagents to next() on user-questions/request` |
| `BUG-1071` | Failed `str_replace_editor` or cwd-relative verdict write | Wedges panelist `ownedVerdicts` | `tests/lib/host/round7-host-fences.spec.ts` :: `releases panelist verdict reservation on failed str_replace_editor and cwd-relative writes` |
| `BUG-1072` | Unreadable `reset-sessions/<id>.json` (`EACCES`) | Fails open (`false`) | `tests/lib/host/round7-host-fences.spec.ts` :: `fails closed when reset session mark is unreadable` |
| `BUG-1073` | `question.id = "__proto__"` | Reads `Object.prototype` in `readOperatorAnswerBatch` | `tests/lib/host/round7-host-fences.spec.ts` :: `rejects prototype keys in readOperatorAnswerBatch` |
| `BUG-1074` | Switch `workingDirectory` to symlink alias of same case | Resets tripped retry breaker | `tests/lib/host/round7-host-fences.spec.ts` :: `keeps breaker tripped across canonical and symlinked runDir aliases` |

## Context

- Deterministic host/HITL runtime plane (`packages/bizsim-pack/src/host/`, `src/hitl/`, `src/index.ts`).
- Checked rejected: `R-001`, `R-004`, `R-006`, `R-007`, `R-014`, `R-016`, `R-017` — all fixes stay strictly inside read-only `vendor/dsh` boundary and existing monotonic `ctx.tools.guard()` contract.

## Goals / Non-Goals

- Close all 13 verified Round 7 host/HITL/lifecycle defects without modifying `vendor/dsh/`.

## Decisions

- Match DSH `parsePatch` `\p{White_Space}` trimming in `argPathsOf`.
- Reuse `runInsideWorkspace` + `lstatOrNull` uniformly across `resolveRunForSession`, `sessionDirectoryOf`, and `receipts.ts`.
- Mirror `isHostViewSession` fail-closed semantics in `isHostResetSession`.
- Canonicalize both `current.stateRunDir` and `runDir` in `retry-breaker.ts`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `argPathsOf` | returns `[]` | ignores empty target | trims `\u0085` | extracts path | same | pure |
| `shellEgressDecision` | allows absent `sources.json` | denies non-array `sources` | denies restricted | denies unreadable | same | denies until fixed |
| `user-questions/request` | delegates to `next()` | delegates | denies view/subagent | answers Lead only | same | pure |
| `readOperatorAnswerBatch` | returns `null` | rejects `__proto__` | rejects invalid schema | returns own answer | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `runsIn` | sets `unreadable: true` | sets `unreadable: true` |
| `isHostResetSession` | `lstatOrNull` detects link | returns `true` (fail closed) |
| `resolveRunForSession` | rejects symlinked `effective` | falls through safely |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes conforming to existing host-boundary specs)

## Risks / Trade-offs

- Tighter `runsIn` / `resolveRunForSession` / `receipts` guards are strictly fail-closed; valid in-workspace non-symlink runs remain allowed.

## Migration Plan

none
