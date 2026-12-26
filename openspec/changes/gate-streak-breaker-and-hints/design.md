# Design

## Context

- Touched DSH plugin plane(s): both deterministic software plane (`retry-breaker.ts`, `gate-hints.ts`, `typed-tools.ts`, `case-anchor.ts`) and model-visible agent plane (`presets/lead/skills/basis/SKILL.md`).
- Checked rejected: `R-001` (read-only `vendor/dsh/`), `R-006` (never mutate `tools/result` or append custom session events), `R-014` (5-role roster intact), `R-015` (zero edits to `preset.patch.yml`, stays `16,468 / 16,500 B`), `R-049` (`<= 2` caps, `<= 4` MODIFIED reqs), `R-060` (keep `SHELL_CHAIN` intact, zero Bash parser expansion).
- Linked triggers: `T-034` (gate field repair hints derived from gate constants), `T-036` (`lang=` in bounded case anchor).

## Goals / Non-Goals

- Goals: separate `gateStreak` from `toolStreak`; block looping gate checks and writes while sparing `read`/`bizsim_state`/`ask_user_question`; emit up to 5 constant-derived repair hints on `bizsim_check` failure; keep `case-anchor <= 250 B` with `lang=` and conditional flags; remove shell chaining from `basis/SKILL.md` and lock it in `carrier-consistency.spec.ts`.
- Non-Goals: no new verify gate (`GATE_LIST` stays 32), no `preset.patch.yml` edits, no UI rendering changes (Issue 06 owns UI).

## Decisions

1. **Mutually exclusive `toolStreak` vs `gateStreak`**: `OBSERVED_GATE_TOOLS = new Set(['bizsim_check'])` and `SHELL_TOOLS` matching `extractBsimCheckGate(args)` route exclusively to `gateStreaks` (unless `bash` had `result.isError === true`, which is a policy denial for `toolStreak`). Regular `edit`/`write`/`read`/non-check `bash` outcomes never clear `gateStreaks`. Only that gate passing (`ok: true` or exit 0), `turn/start`, `session/disposed`, or `state.json` change resets it.
2. **Non-deadlock gate trip allowlist**: when `gateStreak` trips (`sameErrorCount >= 3` or `totalCount >= 5`), `GATE_TRIP_ALLOWED_TOOLS` permits `BREAKER_EXEMPT_TOOLS` + `bizsim_state` + `ask_user_question`, denying repeat checks and mutating tools (`edit`, `write`, `bash`, `bizsim_calc`) with `BIZSIM_RETRY_CIRCUIT_BREAKER` (`kind: 'gate'`). Meanwhile `toolStreak` trips keep `bizsim_check` and read-only `bizsim_calc` exempt (`BUG-899`).
3. **Zero result mutation (`R-006`)**: observer reads `bizsim_check` JSON from `result.value` or `result.content` text block without mutating `result`. The 3x different-error warning is emitted via `bizsim:breaker` trace and appended cleanly inside `buildCheckTool`'s own `note` field at execution time via `readGateStreakHint`.
4. **Zero shadow schema for `hints[]`**: `src/lib/gate-hints.ts` imports `REQUIRED_COLUMNS`, `ROLES`, `MATERIALITIES`, `USE_MODES`, `STATUSES`, `BASIS_SECTIONS`, `V13_REQUIRED_COLUMNS`, `SOURCE_KINDS`, `SOURCE_READINESS`, `SOURCE_SENSITIVITY`, `SOURCE_COLUMNS`, `COVERAGE_COLUMNS`, `FRAME_SECTIONS`, `FRAME_TABLES`, `POSTURE_VALUES`, `PANEL_VERDICTS`, `PANEL_REPORTS`, `VERDICT_KEYS`, `RECOMMENDATIONS`, `CONFIDENCES`, `CRUX_STATUSES`, `EFFECT_KINDS`, `ROUTE_KINDS`, `SEVERITIES`, `V9_FINAL_SECTIONS`, `TABLES`, and `DECISION_OPTIONS` straight from their owners.
5. **Progressive `case-anchor` trimming within 250 B**: `core` holds `run`, `phase`, `status`, `iter`, `lang`; `statusFlags` holds conditional `method` (non-`what-if`), `blocked=1`, `pending=<type>`; `optional` holds `decision`, `candidate`. Trim `optional` first, then `statusFlags`, then UTF-8 truncate `core + tail`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `retry-breaker` (`gateStreak`) | no streak -> allow | non-JSON `bizsim_check` payload ignored safely | `toolStreak` keeps `BUG-899` `bizsim_check` exemption | `kind: 'gate'` blocks repeat check + writes, allows `read`/`bizsim_state`/`ask_user_question` | keyed per `sessionId` (LRU 512) | reset by gate `ok: true`, `turn/start`, `session/disposed`, or `state.json` change |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `retry-breaker` / `case-anchor` | `canonicalPath` matches symlinked `runDir` aliases | unreadable `state.json` yields `''` anchor and `'missing'`/`unreadable` fingerprint without throwing |

## Alternatives

- Relax `SHELL_CHAIN` in `egress.ts` to allow `$(...)`: rejected (`R-060`) because command substitution opens arbitrary shell execution.
- Add a 33rd top-level verify gate for skill chaining: rejected because `GATE_LIST` is capped at 32/32; `tests/contracts/carrier-consistency.spec.ts` already owns carrier hygiene.
- Promote to openspec/rejected/: no (reuses existing R-006, R-015, R-060)

## Risks / Trade-offs

- Switching step 4 of `host-reanchor-and-breaker.spec.ts` to non-check CLI commands ensures the `toolStreak` test exercises `toolStreak` directly while dedicated tests verify `gateStreak` end-to-end.
- `buildCheckTool` emits `hints` only when `!res.ok` (or `[]` when ok — let's check existing tests before deciding; optional schema property keeps backward compatibility).

## Migration Plan

none
