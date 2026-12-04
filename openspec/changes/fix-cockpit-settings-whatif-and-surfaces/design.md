# Design: fix-cockpit-settings-whatif-and-surfaces

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-481` | Invoke `/pace` or `SettingsEntry.choosePace` before GET hydration | Client sends `evidence: 'auto', output: 'auto'` and `writeRunSettings` overwrites saved fields | `tests/contracts/cockpit-settings-client.spec.mjs :: pace slash command and SettingsEntry.choosePace send partial pace update before hydration without resetting evidence or output` |
| `BUG-482` | `numericBasis` outside `WHAT_IF_DOMAIN_CHECKS` (e.g. `margin: 64`) or `1e-13` strictPositive base | Emits impossible slider or `max < min` via `toFixed(12)` truncation | `tests/contracts/cockpit-charts-whatif.spec.mjs :: extractWhatIfDrivers excludes out-of-domain inputs and handles 1e-13 strictPositive bounds without max lt min` |
| `BUG-483` | `groupCases` sorts rows containing `updatedAt: null` or `undefined` | `'undefined'` / `'null'` sort ahead of `'2026-...'` ISO timestamps | `tests/contracts/cockpit-client.spec.mjs :: groupCases sorts null and undefined updatedAt rows after valid ISO timestamps` |
| `BUG-484` | Render `SensitivityTornado` with `+10万元/月` or `+50k/mo` | `parseEffect` returns `null`, omitting sensitivity bars | `tests/contracts/cockpit-charts-whatif.spec.mjs :: parseEffect supports Chinese currency and slash rate suffixes while preserving uncomputed non-scalars` |
| `BUG-485` | `buildProcessDetail` on `candidates` / `validated` in `current` or `blocked` state | `summaryOf` reports `candidatesDone` / `validatedDone` instead of pending | `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail never labels blocked or current candidates or validated phases as done` |
| `BUG-515` | Switch `runPath` while `WhatIfLab` holds slider overrides | Stale `overrides` carry into new case, corrupting slider & KPI | `tests/contracts/cockpit-studio.spec.mjs :: WhatIfLab resets stale slider overrides when switching runPath while preserving same-case polling updates` |
| `BUG-516` | Render `Brief` or `DecisionView` with projection omitting `readiness` | Uncaught `TypeError` reading `p.readiness.state` | `tests/contracts/cockpit-client.spec.mjs :: Brief and DecisionView fall back cleanly when projection payload omits readiness` |

## Context

Cockpit settings persistence (`src/lib/run-settings.mjs`), cockpit projection (`src/cockpit/process.mjs`), and browser bundle components (`src/client/**`, bundled to `client/client.js`). Both server and client planes are deterministic.

## Goals / Non-Goals

- Goals: Preserve stored settings across pre-hydration partial writes, enforce slider domain & precision invariants, sort null timestamps consistently last, parse CJK/rate effect scalars, classify unfinished phases accurately, isolate `WhatIfLab` state per `runPath`, and guard missing `readiness` projections.
- Non-Goals: Redesigning `WhatIfLab` formulas, changing `run-settings.json` schema, or touching `vendor/dsh`.

## Decisions

1. **Pre-hydration partial pace updates (`BUG-481`)**: When `rec.persisted` and `rec.settings` are both absent before GET hydration, `/pace` and `SettingsEntry.choosePace` post `{ pace }` without fabricating `evidence: 'auto', output: 'auto'`. `writeRunSettings` merges `{ ...recordedSettings, ...inputRecord }` so partial payloads preserve on-disk fields (`tests/lib/run/run-settings.spec.mjs` also pins server-side preservation).
2. **Bounded `WhatIf` extraction & precision (`BUG-482`)**: Raise `roundCoord` max precision from `12` to `20` (ECMA-262 max for `toFixed`), and skip formulas whose numeric baseline fails `domainCheck` specifically due to a param violating `rule.max` or `rule.strictPositive` — leaving negative values without a violating rule (like `B-NEG: -100` in existing specs) intact.
3. **Null-safe sort & CJK/rate effect regex (`BUG-483`, `BUG-484`)**: Replace `String(x)` with `String(x || '')` in `groupCases` so `null`/`undefined` become `''` and sort after ISO dates; extend `parseEffect` to accept optional `人民币`/`元`, optional `/unit` or `每unit` rate suffixes (`个月`/`年`/`天`/`日`/`mo`/`yr`).
4. **Strict `done` phase check, `WhatIfLab` reset, and `readiness` guard (`BUG-485`, `BUG-515`, `BUG-516`)**: Require `phase.state === 'done'` before emitting `*Done`; guard `React.useRef`/`React.useEffect` availability while resetting `overrides` on `props.runPath` change and keying `WhatIfLab` by `runPath || 'whatif'`; check `!p.readiness || p.readiness.state === 'not_ready'` in `Brief` and `DecisionView`.

## Alternatives

- Blocking `/pace` until GET finishes: harms responsiveness when settings UI is used right at session open; partial merge at both client and `writeRunSettings` solves it cleanly without blocking UX.
- Dropping all formulas on any negative input in `extractWhatIfDrivers`: rejected because `cockpit-charts-whatif.spec.mjs` explicitly requires supporting negative deltas/inputs when no driver domain rule is violated.

## Risks / Trade-offs

- Client hook mocks lacking `useRef`/`useEffect` still render `WhatIfLab` safely via `typeof` guards, while `key: runPath || 'whatif'` on `WhatIfLab` in `decisionDocument` also enforces clean remounts.

## Migration Plan

`none`
