# Design: fix-studio-whatif-and-tornado-math

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-439` | `calc.ltv.v1` `margin > 0.67` or tight denominator base | `driverBounds` exceeds `margin <= 1` (`max=1.2`), dropping LTV KPI | `tests/contracts/cockpit-charts-whatif.spec.mjs :: WhatIf driverBounds respects margin <= 1 and strict-positive denominator domains without dropping KPIs` |
| `BUG-469` | `base * 0.5` is not divisible by `step` (`45000`, `232`) | HTML5 `<input type="range">` snaps off `base` on mount | `tests/contracts/cockpit-charts-whatif.spec.mjs :: WhatIf driverBounds aligns min and max on an exact step grid containing base` |
| `BUG-455` | Mixed scale effects (`+200k` vs `+1.5M`, `¥50万` vs `¥2亿`, `±10%`) | `SensitivityTornado` ranks `200k` above `1.5M` and drops `±10%` | `tests/contracts/cockpit-charts-whatif.spec.mjs :: parseEffect scales k/M/B/万/亿 magnitude suffixes and supports plus-minus prefix while SensitivityTornado sorts proportionally` |

## Context

`packages/bizsim-pack/src/client/what-if-calc.mjs` and `packages/bizsim-pack/src/client/surfaces/charts.mjs` run strictly client-side (read-only Studio). Conforms to `cockpit/ui::Decision Studio renders evidence visuals, provenance hover, and read-only What-If`.

## Goals / Non-Goals

- Goals: Keep every slider step in `[min, max]` valid under all referencing formulas' domain checks; guarantee `(base - min) / step` and `(max - min) / step` are exact integers so HTML5 range controls never snap away from `base`; parse magnitude suffixes (`k`, `m`, `b`, `万`, `亿`) and `±` cleanly in `parseEffect`.
- Non-Goals: Cross-currency conversion (`EUR` vs `CNY`) inside `SensitivityTornado`.

## Decisions

1. Aggregate `DRIVER_DOMAIN_RULES` across all `studio.model.derived` entries referencing each driver ID (`min`, `max`, `strictPositive`), then choose integer step counts `kDown`, `kUp` around `base` (`min = base - kDown * step`, `max = base + kUp * step`, shrinking `step` when `abs <= 0.2` or sitting on a boundary).
2. Capture optional magnitude multiplier `(k|m|b|万|亿)` in `parseEffect` ONLY before `$|[\s/$€£¥%元]` so multi-letter unit words (`months`, `bp`) never misparse as `m` or `b`, and treat leading `±` as non-negative magnitude.

## Alternatives

- Clamping `margin` post-hoc via `Math.min(1, max)`: breaks HTML5 `(max - min) / step` integrality when `base = 0.67` or `0.85` unless `kUp` uses `Math.floor((domainMax - base) / step)`.

## Risks / Trade-offs

- Mixed currency/percent rows in one tornado list continue comparing their numeric scalar magnitudes (`±10%` -> `10`), matching existing unit-less tornado design.

## Migration Plan

`none`
