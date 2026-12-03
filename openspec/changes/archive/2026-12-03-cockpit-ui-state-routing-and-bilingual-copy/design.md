# Design: cockpit-ui-state-routing-and-bilingual-copy

## Context

`packages/bizsim-pack/src/lib/decisions.mjs::DECISION_OPTIONS` is the single source of truth for HITL decision types and options, and `packages/bizsim-pack/src/client/helpers.mjs::projectionState` is the single classifier for projection states (`loading`, `run-set`, `no-case`, `error`, `ready`). Five UI surfaces drifted from those single sources:
1. `dictionaries-{zh,en}.mjs` omitted 3 `DECISION_TYPES` and 5 `DECISION_OPTIONS` keys (`BUG-352`).
2. `decision-studio.mjs`, `charts.mjs`, and `process.mjs` rendered hardcoded English `(critical)`, `minor`/`major`/`critical`, and raw `item.materiality` enums (`BUG-411`).
3. `process.mjs`, `settings.mjs`, and `cases.mjs` rendered internal `HTTP 500` diagnostic error strings directly into UI error banners (`BUG-413`).
4. `cases.mjs::CaseDetailPane` bypassed `projectionState(view)` and `p.legacy`, mislabeling HTTP 500 / corrupt JSON / `run-set-as-workspace` as `brief.unreadable` and rendering empty `briefDocument` on `legacy` and `200 { code: 'no-run' }` runs (`BUG-372`, `BUG-414`).

## Goals / Non-Goals

- **Goals:**
  - Achieve 100% `zh`/`en` dictionary coverage over `decisions.mjs::DECISION_OPTIONS` pinned by an automated contract oracle.
  - Localize Decision Studio critical gap tags, `BasisRefChip` materiality enums, and Process PEV severities in both locales.
  - Keep HTTP status strings purely in internal hook diagnostics while all UI surfaces render localized dictionary error copy.
  - Route `CaseDetailPane` through `projectionState(view)` and `p.legacy` identically to `Brief`.
- **Non-Goals:**
  - Changing internal hook diagnostic `error` fields (`useProcess`/`useCases`/`useSettings`) or backend HTTP routes.

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-352` | Dynamic `hitl.<type>` / `hitl.option.<opt>` lookup | Renders raw `candidate_selection`, `block_disposition`, `select`, `block` | `tests/contracts/cockpit-client.spec.mjs :: bilingual hitl dictionaries cover every DECISION_TYPES and DECISION_OPTIONS member from decisions.mjs` |
| `BUG-372` | Selecting a `legacy: true` run in `Cases` | Renders broken empty `briefDocument` instead of `brief.legacy` | `tests/contracts/cockpit-cases-client.spec.mjs :: CaseDetailPane renders legacy state and FINAL link for legacy runs instead of empty briefDocument` |
| `BUG-411` | Rendering critical gap, `BasisRefChip` materiality, or PEV severities | Hardcoded English `(critical)`/`minor`/`major`/`critical` and raw `decision_critical` | `tests/contracts/cockpit-studio.spec.mjs :: Decision Studio gaps, BasisRefChip materiality, and Process PEV severities localize cleanly in zh and en` |
| `BUG-413` | HTTP 500 on `detail=process`, `/bizsim/run-settings`, or `/bizsim/cases` | Panels print raw `process HTTP 500` / `settings HTTP 500` / `cases HTTP 500` | `tests/contracts/cockpit-client.spec.mjs :: ProcessTab, SettingsTab, and Cases never render raw HTTP 500 strings on server failure` |
| `BUG-414` | HTTP 500, corrupt JSON, `run-set-as-workspace`, or `200 no-run` in `CaseDetailPane` | Mislabeled as `brief.unreadable` or falls through to empty `briefDocument` | `tests/contracts/cockpit-cases-client.spec.mjs :: CaseDetailPane classifies HTTP 500, corrupt JSON, run-set-as-workspace, and 200 no-run via projectionState` |

1. **Reuse `process.critical` alongside new `process.minor`/`process.major`**: Keeps `dictionaries-zh.mjs` and `dictionaries-en.mjs` at 399 lines (within the 400-line reading budget) while localizing all three PEV severities and Decision Studio gaps consistently.
2. **Keep hook-level diagnostic strings, scrub UI banners**: Preserves `useProcess`/`useCases` error diagnostics while widening `cockpit-client.spec.mjs` to assert zero raw HTTP status rendering across `Brief`, `ProcessTab`, `SettingsTab`, and `Cases`.

## Alternatives

- **Splitting `dictionaries-{zh,en}.mjs` into multiple files**: Deferred because trimming 1-2 header lines keeps both dictionaries cleanly under 400 lines (399 lines) without touching `client-modules.spec.mjs` or `src/client/README.md` module maps.

## Risks / Trade-offs

- `dictionaries-{zh,en}.mjs` sit at 399/400 lines; future dictionary additions beyond 1 key should split the dictionaries cleanly by domain.
