# Design

## Context

`numericBasisValues` already rejected non-string/non-number and blank string values before `Number(raw)`, whereas `computeMetric` in the same file passed `values[param]` straight into `Number(...)`, implicitly coercing `null`, `""`, `false`, `[]` to `0` and `true` to `1`.

## Goals / Non-Goals

- Goals: unify strict finite numeric parsing in `calc.mjs` via one `parseFiniteNumber(raw)` helper used by both `computeMetric` and `numericBasisValues`, and validate `isRecord(values)`.
- Non-Goals: no change to registered formula expressions, decimal rounding, or skipping non-numeric Basis items in `numericBasisValues`.

## Decisions

- Extract `parseFiniteNumber(raw)` returning `number | null`: accept only `typeof raw === 'number'` (when `Number.isFinite(raw)`) or `typeof raw === 'string'` with `raw.trim() !== ''` and finite `Number(raw)`.
- In `computeMetric`, reject non-record `values` (throwing `${formulaRef} parameters must be an object`) and reject `parseFiniteNumber(values[param]) === null` with `${formulaRef} parameter ${param} is not numeric`.

## Alternatives

- `none: shared parseFiniteNumber guarantees numericBasisValues and computeMetric agree on numeric validity`.

## Risks / Trade-offs

- Low risk: existing CLI and gate paths supply numbers from `numericBasisValues`.

## Migration Plan

- None required.
