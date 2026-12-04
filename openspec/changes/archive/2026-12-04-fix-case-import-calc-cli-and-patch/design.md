# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-517` | Corrupt `state.status`/`phase` in tar or `runs/unprefixed-dir` | Imported invalid state/dir silently | `tests/lib/case/case-export.spec.mjs :: import rejects invalid state enums and non-case directory names inside a run set` |
| `BUG-506` | `$100K` vs `USD`, `EUR M/month` vs `EUR`, or paired `EUR/year` | `validateMetricUnits` missed scale/period mismatch | `tests/lib/method/calc.spec.mjs :: computeMetric catches prefixed-currency scales, compound rate scales, and matched non-monthly burn periods` |
| `BUG-493` | `bsim feedback <run> --text --foo` / `--text --help` | `--foo` errored missing value; `--help` printed help | `tests/cli/commands-errors.e2e.mjs :: feedback accepts --foo and --help as valued flag strings without triggering help hijack` |
| `BUG-502` | CRLF `cordis.patch.yml` passed to `findBlockRow` / `removeRows` | Trailing `\r` broke row matching & removal | `tests/installation/profile-patch.spec.mjs :: findBlockRow, hasBlockRow, and removeRows handle CRLF line endings cleanly` |

## Context

Consolidates four deterministic pack runtime/CLI/installer parsing bugs across `lib/case-export.mjs`, `lib/calc.mjs`, `scripts/bsim/{args,cli,profile-patch}.mjs`.

## Goals / Non-Goals

- Validate imported `state.json` via `validateState` and enforce `case-*` slug naming inside `runs/`, without breaking standalone case-dir imports.
- Detect prefixed currency and slash-rate unit scales in `calc.mjs` without false-matching `month`, and unconditionally reject non-monthly burn units in `calc.runway.v1`.
- Treat `--`-prefixed tokens as valid values for valued flags unless they name a sibling flag in `schema`, and inspect positional/flag slots before triggering `--help`.
- Normalize CRLF/CR line endings in `profile-patch.mjs` via `splitLines`.
- Non-goals: prohibiting standalone non-`runs/` `bsim import` paths.

## Decisions

1. `case-export.mjs`: keep standalone targets supported while guarding `runs/` children with `/^case-/` (reusing `validateState` for archive state validation) rather than setting `checkRunSetChild: true` which rejects standalone targets tested by `export.e2e.mjs` & `case-export.spec.mjs`; also align shared test fixture `defaultBasisRow` (`tests/helpers/bundle/basis.mjs`) from `'EUR/seat/year'` to `'EUR'` so `writeScenarios`'s `calc.runway.v1` helper passes real monthly validation.
2. `calc.mjs`: match `[kK]` and uppercase `M`/`B` (plus `m` immediately preceding currency codes) before `(?=$|[\s/$€£¥]|EUR|...)` without `/i` leakage into `'month'`.
3. `cli.mjs` / `args.mjs`: `isHelpRequest(raw)` skips value slots of known non-boolean flags so `--text --help` delivers `'--help'`, while `parseCommand` checks `Object.hasOwn(schema, next.slice(2))` before raising `missing --<key>`.
4. `profile-patch.mjs`: share `splitLines` normalizing `\r\n`/`\r` across all line scanners.

## Alternatives

- Setting `checkRunSetChild: true` in `case-export.mjs`: rejected because it breaks standalone `bsim import <tar> /tmp/.../case` workflows already covered by `export.e2e.mjs:162` & `case-export.spec.mjs`.
- Keeping `cash.raw !== burn.raw` workaround in `calc.mjs`: rejected because it silently bypasses annual burn errors when both inputs use `EUR/year`.

## Risks / Trade-offs

none

## Migration Plan

none

## Open Questions
