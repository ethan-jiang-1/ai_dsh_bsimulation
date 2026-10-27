# Design

## Context

The client bundle exports pure document builders (`decisionDocument`) and the
surface CSS. The page probe remains the only real-DSH observation, but it needs
a built dist, an existing session, and manual invocation. The Phase 3 spike
tried P3a (npm dsh + temp home + seeded session/cache) and stopped at the
onboarding modal and empty sidebar; committing dev-home credentials or cache
would make the gate non-portable.

## Goals / Non-Goals

- Goals: a real Chrome DOM gate for the actual client document; no model; no DSH
  host; deterministic fixture; CI runnable.
- Non-goals: full DSH page/slot hydration, provider onboarding, session cache,
  pixel diff, or replacing `page-replay`.

## Decisions

- Use P3b, not P3a: render the actual exported `decisionDocument` with React and
  ReactDOMServer, then load the HTML in Chrome. This exercises the real component
  tree and CSS without inventing a DOM.
- Use `tests/fixtures/brief/valid.json` as the authored brief; build the
  projection shell in the probe. No case copy and no absolute customer data.
- Assert semantic DOM markers (`bsim-doc`, run id, recommendation) and absence of
  `undefined`/`[object Object]`, not pixels. Write a report and a screenshot.
- Run as `pnpm test:page` and a CI job; do not put Chrome in the keyless suite.

## Alternatives

- P3a: rejected for this change; it needs onboarding credentials and
  `session_projcache`, neither of which is portable. Keep it as a later trigger.
- jsdom: rejected; it is a DOM shim, not a real browser, and would repeat the
  fake-tree problem.
- Server-only string assertion: rejected; the gate would not prove the browser
  can parse/render the CSS and markup.

## Risks / Trade-offs

- [Chrome version/layout drift] → assertions are semantic, not pixel-based.
- [React vendor path changes] → resolve both root and vendor pnpm store; fail
  with the path named.
- [SSR is not hydration] → the report and docs state the boundary; full DSH page
  remains a probe, not this gate.
- [CI Chrome availability] → explicit `--chrome` flag and actionable failure.

## Migration Plan

none: test/tooling only; no persistent format or product behavior changes.
