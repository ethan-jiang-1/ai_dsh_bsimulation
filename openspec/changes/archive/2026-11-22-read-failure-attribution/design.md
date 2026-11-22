# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-194 | `_run-settings.json` is truncated or unreadable | the route answers the defaults and the page writes them back | `tests/lib/run/run-settings.spec.mjs` :: `an unreadable settings file is not replaced by defaults` |
| BUG-195 | `assessment/DECISION.json` parses to `null` | readiness says `missing:brief` / "not written" | `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a null brief is unreadable, not missing` |

## Context

Both readers answer "the file is not usable" with the value for "the file is not
there": `readRunSettings` has a catch-all returning defaults, and `readBrief`
returns `{ brief: null }` for any parsed value. The route then 200s, the entry
claims `auto`, and the client's locale handoff (a metadata patch over the
persisted snapshot) writes the defaults over the file. On the brief side the
readiness vocabulary already has `unreadable:brief`; it is simply unreachable for
a parsed non-object.

## Goals / Non-Goals

Goals: one discriminated read result for the settings file; an unreadable file
is a read failure and is not auto-replaced; the route names it; the entry falls
back; a brief that parses to a non-object reads as unreadable with a why naming
the required object; the client bundle is rebuilt.

Non-goals: a new dictionary key, a new write path, changing the atomic rename, or
touching legacy-schema readiness.

## Decisions

1. **One result.** `readRunSettingsResult(workspace)` returns
   `{ ok:true, absent:true, settings }` for a missing file, `{ ok:true,
   absent:false, settings }` for a readable one, and `{ ok:false, code:
   'settings-unreadable', error }` for a read/parse failure. `readRunSettings`
   throws on `ok:false` (the raw reader), and `writeRunSettings`/
   `resolveDeliveryLanguage` use the result to degrade deliberately.
2. **The route names the failure.** `GET` answers 500 with
   `code: settings-unreadable`; a missing file still answers 200 with the
   defaults. `POST` is an explicit user write and may replace a corrupt file; it
   preserves the recorded locale only when it can read one.
3. **The client does not write a failed read back.** The locale handoff already
   requires `persisted`; on a failed read it stays null, so no automatic write is
   attempted. The entry's label gives the error priority over the null snapshot,
   so the first-load failure renders `settings.entryUnread` (existing key) rather
   than the bare base label.
4. **A non-object brief is invalid, not absent.** `readBrief` throws a
   shape error after a successful parse when the value is not a plain object;
   `briefStatus` catches it into the existing `unreadable:brief` branch, so
   `null`, an array, and a scalar all read as unreadable with a why naming the
   required object. Missing stays `missing:brief`; a bad field stays field-level.
5. **Rebuild the artifact.** `pnpm build:client` regenerates `client.js`; the
   `client-modules` guard proves freshness.

## Alternatives

- **Return defaults with a flag** (lost): callers ignore flags; the route would
  still need a branch and the bug is the silent value, not the missing flag.
- **Treat a corrupt file as missing** (lost): that is the current bug; the entry
  claims a pace the file does not record.
- **Add a dedicated `settings.corrupt` key** (lost): `settings.entryUnread`
  already means "the file could not be read" in both locales; a second key is a
  second copy of the same sentence.

## Risks / Trade-offs

- A corrupt settings file now blocks the locale handoff until it is replaced by an
  explicit save; that is the intended fail-closed behavior and the entry says so.
- The label change makes an initial read failure visible where it previously
  showed the bare `Settings` label while loading; loading (`!view.settings &&
  !view.error`) keeps the base label.
- A legacy (< v9) run with a null brief still reads `legacy` because readiness
  checks the schema first; no legacy behavior changes.

## Migration Plan

No migration. A corrupt file is repaired by an explicit save (which overwrites
it) or by deleting it; a null brief is repaired by writing the brief.

## Open Questions

none: the result shape, the route status, the label priority, and the brief shape
rule are decided here.
