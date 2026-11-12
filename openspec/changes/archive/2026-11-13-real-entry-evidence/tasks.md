# Tasks

## 1. Entry evidence

- [x] 1.1 Red proof first: mutate the shipped `client.js` entry to render
      `props.label`; the probe exits 1 with `showsRecordedPace: false`; revert and
      it passes.
- [x] 1.2 Mount the registered composer entry in real Chrome — React 18 UMD, the
      real `apply(ctx)` registration, real effects, only `fetch` stubbed — and
      assert the label derived from the dictionary (`设置 · 快`).
- [x] 1.3 Fold the assertion into the existing `dom-smoke` PR job and name both
      documents in its comment; no new job, no new dependency.
- [x] 1.4 `docs/evaluation.md`: a `ui` / `skill` / `protocol` seam may claim
      `deterministic test` only with a real-entry assertion in CI.

## 2. Verification

- [x] 2.1 `node probes/e2e/dom-replay.mjs` (zh) green, `settings.checks` 5/5
- [x] 2.2 Mutation: bundle label → constant makes the probe exit 1; revert green
- [x] 2.3 `pnpm test`
- [x] 2.4 `pnpm verify:fast`
- [x] 2.5 `pnpm openspec:check`

## Delivery Record

- 外部行为: the shipped composer entry is mounted in real Chrome and its label
  must equal the recorded pace; a constant label makes
  `node probes/e2e/dom-replay.mjs` exit 1 with `showsRecordedPace: false`. The
  `dom-smoke` job runs it on every pull request and dispatch.
- 影响面: `probes/e2e/dom-replay.mjs`,
  `.github/workflows/release-canary.yml` (comment), `docs/evaluation.md`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node probes/e2e/dom-replay.mjs` (zh) — decision checks 8/8 and
  `settings.checks` 5/5, expected `设置 · 快`; mutated `client.js` top-level
  `settingsEntryLabel(props.t, view)` → `props.label` and re-ran: exit 1,
  `ok: false`, `showsRecordedPace: false`, then restored byte-identical (a
  parts-only mutation did not move the bundle, so the proof targets the shipped
  file; `client-parts` 3 pass keeps parts and bundle in sync);
  `node probes/e2e/dom-replay.mjs --locale en` — entry check passed
  (`showsRecordedPace: true`) while the decision document's pre-existing copy
  assertion returned `copy: false`; `pnpm test` (1098 pass, 0 fail);
  `pnpm verify:fast` (15 gates PASS); `pnpm openspec:check` PASS.
- 未执行的检查: none for this change's face. The `en` decision-copy assertion is
  red and is not this change's (owner: the probe's copy expectation, named in
  the design); CI runs the zh locale. The pack gates were not run — `verify:fast`
  skips them and this change touches no pack file.

## Deviation Register

- deviation: the acceptance proof mutates the shipped `client.js` bundle rather
  than `parts/54-surfaces-settings.js`, because the probe reads the bundle and a
  parts-only edit leaves it unchanged. Basis: `client.js` is generated and
  `client-parts` proves it matches `parts/`; the shipped subject is the bundle.
  No product code changed.
