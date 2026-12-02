# Design: calc-numeric-strictness-and-scenario-gate

## Context

`calc.mjs` already had a private `parseStrictNumeric` helper, yet `numericBasisValues` and `gates/scenario.mjs::numberFrom` bypassed it with `String(v).replaceAll(',', '')` + `Number(...)`. That simultaneously caused European decimal strings (`1.234,56`) to silently rescale by 1000×, JSON arrays (`[10, 20]`) to concatenate into `1020`, and hex strings (`0x10`) to evaluate as `16`. Separately, `gates/scenario.mjs` omitted `model.json` `formula_ref`/`unit` verification, used substring `columnIndex` matching that violated `CHARTER.md §3` (`not_<column>`), and allowed duplicate `base` rows or placeholder `no_alternative_reason` values.

## Goals / Non-Goals

- **Goals:**
  - Export one `parseStrictNumeric(raw)` from `calc.mjs` used by `numericBasisValues`, `computeMetric`, and `gates/scenario.mjs::numberFrom`.
  - Reject ambiguous European comma-decimal strings, malformed thousands groupings, non-decimal radix strings (`0x`/`0o`/`0b`), arrays, booleans, and objects with fail-closed `null`.
  - Verify `model.json` `formula_ref` and `unit`, exact column names (`formula` / `formula / relation` allowed for `Driver Tree`), scenario row uniqueness, and non-placeholder `no_alternative_reason` in `gates/scenario.mjs`.
- **Non-Goals:**
  - Implementing unconfirmed currency conversion, sign-domain, or formula precision changes (deferred to `_backlog/issues/2026-12-03-calc-unit-consistency-and-sign-domain-contract.md`).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-343` | European comma-decimal `"1.234,56"` in `basis.json` | Silently rescaled 1000× to `1.23456` and passed scenario gate | `tests/lib/method/calc.spec.mjs :: numericBasisValues and scenario gate fail closed on European comma-decimal format instead of silently rescaling` |
| `BUG-421` | JSON arrays `[10, 20]` or hex `"0x10"` in `basis.json` / `computeMetric` | Coerced to `1020` / `16` and passed `calc` + `scenario` | `tests/lib/method/calc.spec.mjs :: numericBasisValues, computeMetric, and scenario gate reject JSON arrays and hex strings` |
| `BUG-422` | `model.json` `formula_ref`/`unit` drift, `not_<column>` headers, duplicate `base`, placeholder `no_alternative_reason` | All passed `bsim check --gate scenario` | `tests/lib/gates/scenario.spec.mjs :: scenario gate checks model formula_ref and unit, rejects not-prefixed columns, duplicate base rows, and placeholder no_alternative_reason` |

1. **Fail-closed strict decimal regex (`calc.mjs::parseStrictNumeric`)**: Matches only canonical decimals (`/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/`) or strict English thousands grouping (`/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/`). Because `"1,234"` vs `"1.234"` is inherently ambiguous without an external locale tag, rejecting European comma-decimal strings fail-closed prevents silent 1000× corruption without guessing.
2. **Exact column matching & helper extraction (`gates/scenario.mjs`)**: Extracted `checkDriverTree` and `checkScenarioMatrix` (keeping `checkScenario` complexity low), replaced substring `columnIndex` with `exactColumn(headers, ...allowedNames)`, added duplicate scenario name detection, and applied `isPlaceholderReason` to `no_alternative_reason`.

## Alternatives

- **Auto-parsing `1.234,56` as `1234.56`:** Rejected because `1.234` (3 digits after dot) is indistinguishable between English `1.234` and German `1234`; fail-closed refusal on non-canonical comma-decimal formats is unambiguous and matches `BUG-343`'s acceptance of fail-closed full-width digits.

## Risks / Trade-offs

- Any legacy `SCENARIOS.md` using a custom Driver Tree header outside `formula` / `formula / relation` / `formula/relation` would be rejected; repository-wide scan confirmed all templates and test fixtures use those exact headers.
