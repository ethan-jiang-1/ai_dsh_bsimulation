# Design

## Context

The client bundle is generated from `src/client/parts/*.js`; each locale has 250
keys and `cockpit-client` asserts key parity plus a few concrete labels. The
new-simulation form (`51-surfaces-cases.js`) posts `{question, slug, bpText,
runType, workspace}`; `src/cockpit/new-case.mjs` calls `initRun`; the route
forwards five fields. `bilingual-run-language` adds `state.language` and
`initRun --language`, so the form is the missing entry.

The copy rule currently lives in `45-cockpit-copy` and the client README; neither
is in the day-one entry chain (`AGENTS.md`/`CHARTER.md`). The test does not check
that a `tr` key resolves and does not scan for CJK literals outside the zh
dictionary.

## Goals / Non-Goals

- Goal: a new UI string cannot land in one language unnoticed; the rule has one
  owner, a day-one entry, and a detector.
- Goal: the new-case form can request English, defaulting to the active UI
  locale (`zh` fallback).
- Non-goal: localizing the host preset descriptions (host schema limitation),
  CLI copy, `FINAL` structure, or existing cases.

## Decisions

- Add a `language` select to the form's basic fields; default
  `localeOf(props)` (`zh` fallback). It is explicit because the browser language
  is not the deliverable language.
- Forward `language` through `createCase`/`initRun` (the field is already
  validated by `assertLanguage` from change 2); invalid values return 400 before
  a case is created.
- The copy rule is one owner (`45-cockpit-copy`) with four carriers:
  CHARTER invariant (owner + detector + anti-pattern), one AGENTS rule line,
  the client README how-to, and the cockpit spec requirement. No fifth doc.
- The detector extends `tests/contracts/cockpit-client.test.mjs`:
  key parity (existing); every static `tr(t, '…')`/`t('…')` key exists in both
  dictionaries (dynamic keys use a prefix allowlist or a runtime harness); a
  scan of `parts/*.js` outside `10-dictionaries-zh.js` finds no CJK literal.
- A fully literal English label is a review rule, not machine-proven: a key
  test catches a used-but-untranslated key and the CJK scan catches Chinese
  literals, but an English string written directly in code has no reliable
  static signature. The delivery record states this limit.

## Alternatives

- No selector; use the UI locale at submit: a Chinese-UI user could not request
  an English deliverable, and the UI would silently decide the case language.
- Host `Accept-Language`: it describes the browser, not the deliverable, and is
  not explicit in the case record.
- A literal-copy allowlist for the whole client: class names, style values, and
  test fixtures make it noisy; the key-resolution test plus the CJK scan plus
  review is the practical detector.
- A language gate on prose: language is not a shape; it would grade prose and
  produce false negatives.

## Risks / Trade-offs

- [English literal bypasses the CJK scan] → documented review rule; the key
  test catches a used key missing on one side.
- [Dynamic keys escape static extraction] → use a prefix allowlist for
  `phase.`/`level.`/`readiness.`/`recommendation.`/`confidence.` etc. or record
  keys through a runtime harness; the change tests the chosen subset.
- [New test churn] → add the selector keys to both dictionaries and keep the
  existing parity test; update the form test for the payload.
- [Host preset descriptions remain Chinese] → recorded host gap, not fixed in
  this pack; no vendor edit.

## Migration Plan

No data or case migration. The form adds a field with a default; existing cases
keep their recorded language. A new case defaults to the UI locale/`zh`; the
selector can override it before creation.
