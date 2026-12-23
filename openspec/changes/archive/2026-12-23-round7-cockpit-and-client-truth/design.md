# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1103` | `EACCES`/`ENOSPC` on cockpit write routes | Leaks raw errno and host paths | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `redacts raw EACCES errno and host paths on cockpit write routes` |
| `BUG-1104` | `run-set-as-workspace` / `invalid-run` / `projection-unreadable` | Retains stale data marked `syncStale` | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `clears stale data on run-set-as-workspace, invalid-run, and projection-unreadable codes` |
| `BUG-1105` | `syncSettingsLocale` with unsaved draft | Rebuilds from `persisted`, wiping draft | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `preserves unsaved user settings draft when syncSettingsLocale persists locale` |
| `BUG-1106` | Trailing slash on workspace path | Matches wrong workspace | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `normalizes trailing slashes before prefix matching in viewer-lock` |
| `BUG-1107` | Zero-effect row in `SensitivityTornado` | Renders `width="NaN"` | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `renders finite SVG width instead of NaN for zero-effect SensitivityTornado rows` |
| `BUG-1108` | Non-array `basis.items` / `sources.sources` | Silently empty with `errors: []` | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `records errors for non-array basis.items and sources.sources in buildStudioDetail` |
| `BUG-1109` | Referenced Basis item beyond `CAPS.basis = 60` | Drops `unit`/`label` for what-if | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `preserves referenced Basis unit and label beyond CAPS.basis = 60 in buildStudioDetail` |
| `BUG-1110` | Corrupt `basis/basis.json` or `panel/verdicts/*.json` | `readCases` reports `error: null` | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `surfaces corrupt basis.json and panel/verdicts/*.json errors on readCases` |
| `BUG-1111` | Oversized/unreadable `VALIDATE.md` | Reports `validation.state === 'missing'` | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `reports reliability.validation as unreadable instead of missing on oversized VALIDATE.md` |
| `BUG-1112` | `""` coercion or `Number.MIN_VALUE` | Creates `0` base or `NaN` bounds | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `rejects empty-string coercion and handles subnormal MIN_VALUE without NaN bounds` |
| `BUG-1113` | `recommended: 0`, null verdict, `NaN` elapsed, empty `basis.json` | Wrong label, danger tag, `NaNs`, skipped fallback | `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `fixes askOptions recommended 0 fallback, null verdict tag tone, NaN elapsed, and empty basis.json fallback` |

## Context

- Cockpit projection and client UI/contract plane (`packages/bizsim-pack/src/cockpit/`, `src/client/`).
- Checked rejected: `R-037`, `R-038`, `R-041`, `R-042`, `R-043`, `R-044`, `R-045` — all fixes preserve read-only projections, zero direct browser FS access, and `rolldown` ESM bundling.

## Goals / Non-Goals

- Close all 11 verified P1 cockpit/client defects with minimal surgical diffs.
- Non-goal: changing CSS/layout or `vendor/dsh/`.

## Decisions

- Extract `redactCockpitFsError` shared across `newCaseRoute`, `runSettingsRoute` POST, and `intakeImportRoute`.
- Extract `matchesWorkspacePath` shared across `resolveTargetWorkspace` and `resumePendingCaseInChat`.
- Extract `referencedBasisIdsOf` in `studio.ts` so referenced items stay intact beyond `CAPS.basis = 60` while keeping `truncated: true`.
- Extract `checkCaseArtifactReadErrors` in `cases.ts` to surface corrupt `basis/basis.json` and `panel/verdicts/*.json`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Surfaces corrupt artifact errors | Keeps `recommended: 0` fallback | Preserves `B-*` unit/label past cap, avoids `NaN` | Neutral tag for `verdict: null` | Normalizes trailing slash |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `workspaces.list.getSnapshot` | `src/client/contract/viewer-lock.ts` | Trailing slash normalized on match |

- [x] Failure & degraded error paths verified without unhandled rejection
- [x] Rapid double-click / race concurrency unchanged (draft preserved on locale sync)
- [x] Layout/CSS untouched (SVG `width` finite only)
- [x] Keyboard Enter / Escape behavior untouched

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes conforming to existing specs)

## Risks / Trade-offs

- Tighter `cases.ts` and `studio.ts` checks surface previously hidden corrupt artifacts as errors.

## Migration Plan

none
