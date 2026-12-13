# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-724 | Tampered `computed.series` non-CF fields, fractional `cash_trough_period`, or non-scalar anchor/`basis_refs` types | `checkCashflowScenario` returns `PASS scenario` or silently strips tampered values | `tests/lib/method/multi-period-cashflow.spec.ts :: checkCashflowScenario fails closed on every tampered computed.series field and non-scalar anchor or basis_refs types` |
| BUG-725 | `百万元`/`十万元`, compact `kCNY`/`kUSD`, adjective/unslashed periods (`CNY quarterly`), or flow/untyped cash anchors | `parseUnitSpec` collapses scale/drops currency/misses period (`R-033` bypass) | `tests/lib/method/multi-period-cashflow.spec.ts :: parseUnitSpec and cashflow unit consistency fail closed on 百万元/十万元 scale collisions, compact kCNY/kUSD currencies, and adjective period units` |
| BUG-727 | Unknown `formula_ref` or `decision_review` `verified` crux with registered `formula_ref` and `refs: []` | Accepts fabricated `cf.hallucinated.v99` while rejecting valid `cf.min_cash.v1` in `decision_review` | `tests/lib/method/multi-period-cashflow.spec.ts :: validateBrief rejects unregistered crux formula_ref values and applies consistent verified formula_ref rules across run types` |
| BUG-728 | >8 strategies in `timeseries.json` with `'base'` at index >= 8 | `buildCashflowStudioModel` drops `'base'`, crashing `CashflowLab` | `tests/lib/method/multi-period-cashflow.spec.ts :: buildCashflowStudioModel always retains base strategy under STUDIO_STRATEGY_CAP so CashflowLab never crashes` |
| BUG-729 | `run_schema_version: 12` `state.json` missing `simulation` key | `validateState` passes and silently downgrades to `what-if`, emitting bogus `Driver Tree` errors | `tests/lib/method/multi-period-cashflow.spec.ts :: validateState rejects v12 state.json missing simulation while keeping v7..v11 fallback read-only` |
| BUG-730 | `--method multi-period-cashflow` case checked via `CURRENT.md`, `bsim status`, skills, `reference/*` | All Lead carriers and `bsim status` omit `simulation` / `scenarios/timeseries.json` routing | `tests/contracts/carrier-consistency.spec.ts :: multi-period-cashflow cases expose simulation method in CURRENT.md and bsim status and route simulate carriers to timeseries.json` |
| BUG-731 | `CashflowLab` in `zh`/`en` with 7-digit balances and explicit numeric `safety_buffer` | Raw `P1`/`P12`, English draft keys, Y-axis label overlap, half-width squishing, hidden buffer | `tests/contracts/cockpit-studio.spec.ts :: CashflowLab localizes SVG axes and zh drafts, displays explicit safety_buffer, and keeps Y-axis labels clear of plot area` |

## Context

- Deterministic software plane + model-visible agent plane + Cockpit client UI (`CashflowLab`).
- Checked rejected: `R-015, R-028, R-032, R-033, R-037, R-042, R-046`

## Goals / Non-Goals

- Goals:
  - Enforce full 11-column + exact integer period verification and strict schema parsing in `checkCashflowScenario` (`BUG-724`).
  - Fix compound Chinese scale precedence, compact currency prefix boundaries, full period keyword coverage, and cash stock anchor checks without auto-conversion (`BUG-725`, `R-033`).
  - Register-validate `crux[].formula_ref` via shared registry helper and unify `verified + formula_ref` across all run types (`BUG-727`, `R-032`).
  - Preserve `'base'` when capping Studio cashflow strategies to 8 (`BUG-728`).
  - Require `simulation` on `v12` state while keeping `v7..v11` read-only and short-circuiting downstream scenario errors when state fails (`BUG-729`, `R-028`).
  - Expose `simulation` in `bsim status` and `CURRENT.md` (with snapshot oracle + `structure` gate parity), route `simulate`/`basis`/`reference/*` cleanly within `R-015` byte caps (`BUG-730`).
  - Localize `CashflowLab` SVG axes and `zh` ask drafts, give SVG Y-axis labels dynamic gutter margin and right alignment, span `.bsim-cashflow-lab` full grid width, display explicit numeric `safety_buffer`, and add Chrome 390/1280 checks in `probes/e2e/dom-replay.ts` (`BUG-731`, `R-042`, `R-046`).
- Non-Goals:
  - Adding new exports to `packages/bizsim-pack/src/lib/state.ts`.
  - Editing `vendor/dsh/` or running Chrome inside `pnpm test`.

## Decisions

1. **Unit Parser & Cash Anchor Precedence (`BUG-725`)**: Evaluate compound Chinese magnitudes (`千亿`, `百亿`, `十亿`, `千万`, `百万`, `十万`) before single characters (`亿`, `万`, `千`) and never bare `百`; match ISO codes preceded by start/whitespace/punctuation/compact scale char (`kKmMB`); require cash stock anchors (`opening_cash_basis_ref`, `safety_buffer_basis_ref`) to have matching currency, `base` scale, and `period === null`.
2. **Closed Registry Formula Validation & Decision Brief Parity (`BUG-727`)**: Export `isRegisteredFormulaId(id)` from `packages/bizsim-pack/src/shared/methods/registry.ts` (single owner of `calc.*.v1` and `cf.*.v1`), reject non-string or unregistered `formula_ref` in `validateCrux`, and accept `verified` cruxes carrying a registered `formula_ref` in `decision_review` identically to `quick_review` and `stress_test`.
3. **Full Series & State Fail-Closed Checks (`BUG-724`, `BUG-728`, `BUG-729`)**: Strict scalar/array parsing in `parseTimeseriesDocument`; verify integer `t`, all 10 numeric period fields, and integer `summary.cash_trough_period`; preserve `'base'` under `STUDIO_STRATEGY_CAP = 8`; require `simulation` when `run_schema_version >= 12` while keeping `v7..v11` read-only fallback; fail `checkScenario` immediately when `state.json` is invalid.
4. **Single-Owner Lead Carrier & Snapshot Sync (`BUG-730`)**: Project `simulation` on `bsim status` and `- simulation:` on `CURRENT.md` (both `deriveCurrent` and `deriveCompass`), update `compassErrors` with `< 12` exemption, document conditional `multi-period-cashflow` (`scenarios/timeseries.json`) across `simulate`, `basis`, and `reference/{PHASES,OWNERS,EVIDENCE,method-library}.md` within `R-015` byte limits, and sync `snapshots/session/lead-bsim-init/workspace.expected/`.
5. **Bilingual Full-Width `CashflowLab` & Chrome Replay (`BUG-731`)**: Add `studio.cashflowDraftStrategy` symmetrically in `zh`/`en` intake dictionaries; dynamically size `padLeft` with `textAnchor="end"` Y-axis labels at `x={padLeft - 6}`, localize SVG X-axis period labels via `formatPeriodToken`, display explicit numeric `safety_buffer > 0` in `.bsim-cashflow-meta`, add `.bsim-cashflow-lab { grid-column: 1 / -1; }` in `studio.css`, and assert 390/1280 CashflowLab DOM geometry in `probes/e2e/dom-replay.ts`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Unchanged | Unchanged | `CashflowLab` spans full studio width (`.bsim-cashflow-lab`), renders localized SVG X-axis period tokens (`formatPeriodToken`), non-overlapping right-aligned Y-axis labels, and explicit numeric `safety_buffer` in meta bar; degraded/invalid inputs render localized error banner cleanly without throwing | Unchanged | Ask-in-chat fills localized `studio.cashflowDraft` + `studio.cashflowDraftStrategy` template in `zh`/`en` without English snake_case leaks |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` / `ctx.locale.register` | `studio.css` grid layout, `dictionaries-{zh,en}-intake.ts` key parity, `studio.cashflow*` templates | Both SSR (`cockpit-studio.spec.ts`) and headless Chrome (`probes/e2e/dom-replay.ts` at `390x820` + `1280x800`) render zero overflow and non-overlapping SVG axes without host Chrome dependencies |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Promote to openspec/rejected/: no (reuses existing R-015, R-028, R-032, R-033, R-037, R-042, and R-046 guardrails)
- Auto-converting `百万元`/`CNY quarterly` inputs silently: rejected (`R-033` forbids silent rescaling/conversion).
- Splitting `CashflowLab` or keeping half-grid card with horizontal table scroll: rejected because spanning full width via `.bsim-cashflow-lab { grid-column: 1 / -1; }` eliminates horizontal table clipping at desktop width cleanly in CSS.

## Risks / Trade-offs

- Tightening `v12` `state.json` (`simulation` required) and `- simulation:` in `CURRENT.md` requires updating `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/CURRENT.md` and `reference/*.md` in lockstep; pre-v12 snapshots remain explicitly exempted.

## Migration Plan

none (historical `v7..v11` runs stay read-only compatible).
