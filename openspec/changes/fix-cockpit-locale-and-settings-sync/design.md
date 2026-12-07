# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-618` | DSH 0.2.2 non-Chinese locale (`ja`/`es`/`fr`/`de`/`ru`/`pt`) | `_run-settings.json` overwritten to `locale: "zh"` while UI renders English | `tests/contracts/cockpit-settings-client.spec.mjs` :: `settingsLocalePatch maps DSH 0.2.2 non-Chinese locales (ja/es/fr/de/ru/pt) to en instead of zh` |
| `BUG-619` | Cold-cache `/pace` or `SettingsEntry.choosePace` + HTTP 500 | Stale `pace_text` stays on disk; `/pace` resolves `null` on failure | `tests/contracts/cockpit-settings-client.spec.mjs` :: `/pace and SettingsEntry cold-cache quick switch clear stale pace_text and fail loud on error` |
| `BUG-620` | Missing workspace (`error === 'no-workspace'`) | `settingsEntryLabel` and `heroPaceLabel` show false unread error | `tests/contracts/cockpit-settings-client.spec.mjs` :: `settingsEntryLabel and heroPaceLabel render bare settings entry on no-workspace instead of unread error` |

## Context

- Deterministic software plane (`packages/bizsim-pack/src/client/`).
- Checked rejected: `R-001`, `R-042`.

## Goals / Non-Goals

- Goals: match DSH 0.2.2 locale fallback (`zh*` -> `zh`, all others -> `en`), clear `pace_text` on cold-cache preset switches and fail loud on `/pace` error, and avoid false unread badges on `no-workspace`.
- Non-Goals: adding new deliverable languages beyond `zh`/`en` or changing backend `_run-settings.json` schema.

## Decisions

1. Match Chinese prefix `/^zh(?:-|$)/i` in `settingsLocalePatch` (defaulting empty/missing to `'zh'`), mirroring `vendor/dsh/packages/client/locale/src/client/index.ts:584` (`fallback: 'en'`).
2. Keep cold-cache `patch = null` so unhydrated quick switches do not block on pending GETs while sending `{ pace, pace_text: '' }` for host merge; throw on `!saved` in `/pace`.
3. Exclude `error === 'no-workspace'` from unread error mapping in both `settingsEntryLabel` and `heroPaceLabel`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| no-workspace / cold-cache / 8-locale | unchanged | unchanged | unchanged | unchanged | neutral `Settings` label, clean `/pace` failure, accurate `_run-settings.json` locale |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-locale` | built-in locale catalog `ja/es/fr/de/ru/pt` (`fallback: 'en'`) | Non-Chinese locales render English UI |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Always GET+merge on cold cache before POST: rejected because an unhydrated GET pending in-flight would stall `/pace` and `SettingsEntry.choosePace`, breaking existing partial-POST tests while host `writeRunSettings` already merges fields.
- Promote to openspec/rejected/: no (local implementation detail)

## Risks / Trade-offs

- Minimal; strictly fixes incorrect locale fallback, stale custom text, and false error badges.

## Migration Plan

none
