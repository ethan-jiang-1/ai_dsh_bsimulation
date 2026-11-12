# Design

## Context

`dom-replay` renders the decision document with `react-dom/server`, writes a
static HTML file, and reads the DOM back from headless Chrome. That proves the
document and its copy; it cannot prove a component whose text is derived after
an effect settles. The composer entry is that component: `SettingsEntry` reads
the workspace through `useSessionWorkspace`, subscribes through `useRunSettings`,
and renders `settingsEntryLabel(t, view)` — the label is `设置 · <pace>` only
after the settings read resolves.

The mutation that must be caught is the one that shipped: render the constant
`props.label` instead of `settingsEntryLabel(props.t, view)`. A static render
would see `loading` and show the bare label for both the correct and the mutated
code, so it cannot distinguish them.

## Goals / Non-Goals

**Goals.**

- Mount the component the host actually registers, in a real browser, with real
  React and real effects.
- Assert the label against the recorded pace in zh (CI locale) and keep the en
  path working where the dictionary provides it.
- Fold the assertion into the existing PR job; no new dependency, no new job.

**Non-Goals.**

- A general browser test runner or jsdom; the repo has one Chrome probe and this
  stays inside it.
- Coverage of the client bundle; that is a separate, larger problem.
- Fixing the pre-existing `en` decision-copy assertion (see Risks).

## Decisions

**D1. Mount, do not render to string.** The page loads React 18 UMD, ReactDOM
UMD, the shipped `client.js`, and a loader shim; it calls `apply(ctx)` with a
capturing `slots.register`, then `createRoot(...).render(<entry/>)`. `fetch` is
the only stub, so the store's own `loadSettings` path runs. This is the same code
the host mounts; the difference is only where the props come from.

**D2. The subject is the shipped bundle, not the parts.** `client.js` is
generated and `client-parts` proves it matches `parts/`; the probe reads the
bundle, so a parts-only edit cannot silently ship. Mutating `parts/` alone did
*not* turn the probe red — the bundle was unchanged — which is why the acceptance
proof mutates the bundle and then reverts. `pnpm build:client` remains the way to
regenerate.

**D3. Assert the derived label, computed from the dictionary.** The expected
string is `settings.entryWith` with `{entry}` and `{pace}` substituted from the
same registered dictionary; hardcoding `设置 · 快` would pass on a stale copy. The
mutated bundle produces the bare `设置`, so the check separates the two states.

**D4. One report, one exit code.** The decision document and the entry are
checks in one `report.json`; `ok` requires both. `dom-smoke` already uploads
`runtime/e2e/dom/`, so both screenshots travel with the run and the PR check name
does not change.

## Alternatives

- **Assert `settingsEntryLabel(t, view)` directly.** Rejected: it passes on the
  mutation, because the bug was the component not calling it.
- **Extend the fake hooks runtime to render the entry.** Rejected: it is the
  artifact under suspicion; a fake runtime agreeing with itself is not evidence.
- **Add jsdom.** Rejected: a new dependency and a second rendering path for one
  assertion; the repo already spawns Chrome for this job.
- **A new CI job for the entry.** Rejected: the existing job already installs,
  checks out, and runs the probe; a second job doubles the setup for the same
  binary.

## Risks / Trade-offs

- **The `en` replay fails on a pre-existing copy assertion.** Recorded, not
  fixed: running `--locale en` gives `copy: false` on the decision document while
  the entry check passes (`showsRecordedPace: true`). Owner:
  `probes/e2e/dom-replay.mjs` copy expectation. CI runs zh, so this does not
  block; it is named here so nobody reads "en verified" into this change.
- **Chrome in CI could time out.** The entry page mounts one component with a
  promise stub; `--virtual-time-budget=2000` is well inside the job's 10 minutes.
- **The stub returns settings for every URL.** That is deliberate: the entry only
  reads the run-settings route and a locale write; both must resolve, and the
  assertion is about the label, not the transport.

## Migration Plan

No data migration. Sequence: extend the probe, run it zh (green), mutate the
bundle (red), revert (green), then `pnpm verify:fast` + `pnpm test`; archive with
`--skip-specs` and close the card.
