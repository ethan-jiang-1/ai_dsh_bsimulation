# Design: round6-cockpit-and-client-truth

## Context

- Both deterministic software plane (host cockpit routes + projections) and client UI/state plane (`store.ts`, `settings.ts`, `format.ts`, bilingual dictionaries).
- Checked rejected: `R-037`..`R-046` (read-only host projections, no client fs scan, `zh`+`en` key symmetry, Cordis disposal/race safety) and `R-050` (per-card `prove-red` + fix-only reverse patch).

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1034` | `POST /bizsim/case/accept-pack` on `DSH_HOME` run / non-run dir | Mutated protected root & leaked host path | `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/case/accept-pack refuses runs inside DSH_HOME and omits host paths` |
| `BUG-1035` | Anonymous `POST /bizsim/cases` on symlinked `runs` | Leaked resolved symlink target path | `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/cases refuses symlinked runs without leaking host or target paths` |
| `BUG-1036` | `POST /bizsim/run-settings` symlink/missing ws; `intake/import` missing ws | Leaked host paths (HTTP 500 preserved per `routes-adversarial.spec.ts:513`) | `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/run-settings returns portable 400 on symlinked settings and missing workspace` |
| `BUG-1037` | `G18` escaping symlink in candidate/basis | Put `G18` in `readErrors` & leaked external target | `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `G18 escaping symlinks stay out of readErrors and redact external targets` |
| `BUG-1038` | `syncSettingsLocale` retry after transient 500 | Dropped `patch` and overwrote concurrent remote `pace` | `tests/contracts/cockpit-settings-client.spec.ts` :: `syncSettingsLocale retry preserves concurrent remote pace updates` |
| `BUG-1039` | `404 not-a-run` / `400 state-unreadable` after load | Retained stale `ready` projection data | `tests/contracts/cockpit-client-store.spec.ts` :: `terminal not-a-run and state-unreadable responses clear stale projection data` |
| `BUG-1040` | Late projection response after last `subscribe()` unsubscribe | Mutated cache & fired `dataHooks` | `tests/contracts/cockpit-client-store.spec.ts` :: `late projection response after last unsubscribe does not mutate cache or fire dataHooks` |
| `BUG-1041` | `closed` + `blocked` / `closed_unpublished` | Reported `published: true` (terminal `accepted_working_view` preserved per `round2-projection-truth.spec.ts:107`) | `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `accepted_working_view and closed blocked runs are not reported as published` |
| `BUG-1042` | Corrupt `research/plan.json` | Closed `不修` (pinned by `projection-v9.spec.ts:165`; `blockers` with `kind: 'unreadable'` already surfaces it) | n/a (`不修`) |
| `BUG-1043` | Garbage/schema-less lines in `logs/present.jsonl` | Inflated `receiptCount` | `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `present.jsonl receiptCount ignores corrupt and non-FINAL lines` |
| `BUG-1044` | `PASS (0 failed)` and `NOT_PASS` in `logs/checks.md` | Substring regex misclassified gates | `tests/lib/cockpit/cockpit-process.spec.ts` :: `process gate aggregation anchors PASS and FAIL tokens` |
| `BUG-1045` | Numeric `ask.recommended` with filtered options | Wiped `1` to `null` and shifted `0` | `tests/contracts/cockpit-client.spec.ts` :: `askWithRecorded resolves numeric recommended indices before filtering options` |
| `BUG-1046` | `?run=&session=...` query string | `bindRoute` skipped `session=` lookup | `tests/lib/cockpit/routes-adversarial.spec.ts` :: `bindRoute resolves session when run query param is empty` |
| `BUG-1047` | Symlinked run/non-run on `projection`/`final`; same-ws symlink on `session/enter` | Symlink oracle & symlink bind | `tests/lib/cockpit/routes-adversarial.spec.ts` :: `read routes reject symlink runs before isRunDir and session enter rejects same-workspace symlink runs` |
| `BUG-1048` | Corrupt `DECISION.json` / `panel/verdicts/*.json` | Hidden in `readCases` / masked as `reviewedNone` | `tests/lib/cockpit/cockpit-cases.e2e.ts` :: `readCases surfaces corrupt DECISION.json and process distinguishes corrupt verdicts from reviewedNone` |

## Goals / Non-Goals

- **Goals**: Close all 15 cockpit/client bugs cleanly with minimal changes, rebuild `packages/bizsim-pack/lib/`, verify all spec/e2e/whole-client suites, and obtain independent review + 15/15 `prove-red`.
- **Non-Goals**: Do not edit `vendor/dsh/`; do not weaken existing pinned contract tests.

## Decisions

- **Portable path redaction across routes and read models**: `portableProjectionText` is exported from `projection.ts` and shared by `process.ts` and `studio.ts` to redact external `G18` symlink targets (`<external>`). All route refusals redact absolute host paths and emit coded messages while logging raw details via `emitHostTrace`.
- **`symlinkedRunRefusal` ordering and OS symlink guard**: checks symlinks before `isRunDir` to close the run/non-run oracle; skips `ELOOP`/`ENAMETOOLONG`/`EACCES` (staying `404 not-a-run` per `routes-adversarial.spec.ts:584`) and depth-1 OS symlinks (`/tmp`, `/var`, `/etc`).
- **Pinned-contract compatibilities documented honestly**:
  - `BUG-1036`: `POST /bizsim/run-settings` keeps HTTP `500` on `settings-unreadable` (`routes-adversarial.spec.ts:513`) with redacted message.
  - `BUG-1041`: `accepted_working_view` is BizSim's terminal published status written by `publishRun()` and pinned by `round2-projection-truth.spec.ts:107`; only non-`accepted_working_view` statuses (such as `closed`+`blocked` and `closed_unpublished`) report `published: false`.
  - `BUG-1043`: valid `schema: 1` receipts with non-empty `session_id` and `path` remain counted (matching `round2-projection-truth.spec.ts:84`).

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Surfaces corrupt `DECISION.json` error | Resolves numeric `recommended` before filter | Redacts external `G18` targets | Anchors `PASS`/`FAIL`; shows `reviewedUnreadable` | Sync retry merges remote `pace`; clears stale data on terminal codes |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| Host `webServer.register` & `connection` | Existing `registerCockpitRoutes` contract | Zero changes to `vendor/dsh/` |

- [x] Failure & degraded error paths verified (`not-a-run`, `state-unreadable`, `settings-unreadable`, `G18`, corrupt `plan.json`/`DECISION.json`/`verdicts`)
- [x] Concurrency / race guards verified (`syncSettingsLocale` retry GET-merge, `subscribe` unsubscribe `bump(current.seq)`)
- [x] Responsive / button overlap unchanged (no layout CSS edits)
- [x] Keyboard focus retention unchanged (no modal/focus handler edits)

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `acceptPackRoute` boundary | rejects non-abs `run` | rejects NUL / non-run (no host path) | refuses `DSH_HOME`/protected root | accepts valid workspace run | n/a | re-POST succeeds once valid |
| `symlinkedRunRefusal` | skips null/missing | `ELOOP`/`ENAMETOOLONG`/`EACCES` → `404 not-a-run` | refuses symlinked run and runs dir | allows real non-symlink run | n/a | n/a |
| `store.ts` terminal codes | clears on `no-run`/`no-case` | clears on `state-unreadable`/`state-invalid` | clears stale `data` | retains transient `syncStale` on 5xx | unsubscribe bumps `seq` | reload recovers cleanly |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `acceptPackRoute` / `projectionRoute` / `finalRoute` | refuses symlink before `isRunDir` | returns coded portable refusal |
| `validateEnterTarget` | refuses same-workspace symlinked `run` | returns error without binding |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes aligned with existing `R-037`..`R-046` and `R-050`).

## Risks / Trade-offs

- None beyond documented pinned-contract compatibilities (`BUG-1036` HTTP `500`, `BUG-1041` `accepted_working_view`, `BUG-1043` schema-1 non-`FINAL` receipts).

## Migration Plan

none
