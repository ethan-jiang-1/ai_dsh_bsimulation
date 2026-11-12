# Design

## Context

H0 now happens in the Lead session on the project workspace: the human pastes a
BP, the Lead reads `<workspace>/runs/_run-settings.json` and proposes a pace,
and only after confirmation does `bsim init` create the case. The interface
locale is a browser fact; the Lead is a model process and has no direct read of
it. `initRun` therefore needs a file the Lead can read at creation time.

Three candidates existed in the defect card: a structured prefix in the first
message, session metadata, or a bounded host route that hands the locale to the
creation path.

## Goals / Non-Goals

- Goal: an English interface produces `language: en` through the ordinary
  `start` command, with no model-supplied flag and no new page control.
- Goal: a missing source is visible (warning + recorded provenance), not
  silently reported as an explicit `zh`.
- Goal: explicit `--language` still wins, and old files/runs keep reading `zh`.
- Non-goal: per-case language override or a language selector.
- Non-goal: a new file, a new route, or a `state.json` field.

## Decisions

1. **Record the locale in the existing settings file.** `_run-settings.json` is
   already the workspace-level handoff between the cockpit and the Lead, already
   fetched by the settings page, and already read by `start`. A `locale` field
   reuses one bounded route and one writer. A separate `_ui-context.json` or
   `startup.json` would be a second source with its own reader, which the
   admission checks reject without a second consumer.
2. **The client writes the locale on observation.** The composer settings entry
   is session-scoped and mounts before H0; it looks at the shared settings
   snapshot, and when `settings.locale` differs from the active locale it does a
   normal settings POST with the locale merged. Locale changes while the session
   is open re-sync. No extra route.
3. **The server preserves a locale the caller did not mention.** A settings
   save that carries no `locale` keeps the recorded one, so the page's three
   groups cannot wipe the handoff by accident.
4. **Resolution happens once, in `run-settings.mjs`.** `resolveDeliveryLanguage`
   returns `{ language, source }`: explicit value → `explicit`; recorded locale
   → `settings`; otherwise `zh` → `default`. `bsim init` and `createCase` both
   call it, and `initRun` writes `language=<x> language_source=<source>` to
   `logs/checks.md`. The CLI warns on stderr for `default`.
5. **The H0 card names the delivery language.** The `start` skill reads the same
   field before the card; when it is absent it says the fallback is `zh` and
   offers `--language` as the explicit override at creation. A human who wants
   the other language speaks at H0; the Lead passes `--language`.

## Alternatives

- **First-message visible prefix** (the archived card's sketch): keeps no
  storage, but the locale would be a string the human or model can delete,
  reorder, or mistype, and the Lead would have to parse it. The defect card
  requires a source that does not depend on a model guess; a file read is
  deterministic and testable, so it wins.
- **Session metadata / a host service**: no public DSH API exposes the browser
  locale to a bash-running CLI, and inventing one would be a host feature
  request. Rejected as unavailable, not as undesirable.
- **`--language` from the skill**: requires the model to transcribe a fact it
  does not have before creation. Rejected as the primary path; kept as the
  explicit override.

## Risks / Trade-offs

- **A write on page mount.** The entry POSTs only when the locale differs from
  the recorded value, so it is one write per locale change, not per render. The
  route still validates the workspace and writes only the settings file.
- **A stale locale.** If the client cannot reach the route, init logs
  `source=default` and warns; H0 also states the fallback. The failure is
  visible, which is the card's negative criterion.
- **A hidden field on a user-visible file.** The field is documented in the spec
  and the page never renders it; a human reading the JSON sees `locale` next to
  the three groups.
- **Locale ids beyond zh/en.** The client maps `en` to `en` and every other
  active locale to `zh`, matching the only two delivery languages D118 allows.

## Migration Plan

- No migration: `locale` is optional, absent reads as no source, and
  `state.json` keeps its shape and `run_schema_version`.
- Old runs keep `language: zh` through `languageOf`; no file is rewritten.
- The route's POST accepts the field immediately and the old three-group saves
  keep working because the server preserves an omitted locale.
