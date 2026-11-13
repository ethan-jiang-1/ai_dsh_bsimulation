# Proposal: test-cost-fence

## Why

The client contract suites each carry their own copy of the browser-loader
evaluation and the element-text extractor: four `loadBundle` definitions, four
`textOf` definitions, and a fifth loader in `client-hooks`. The duplication is
benign today and a drift hazard tomorrow: a change to the loader or to the text
extraction has to be repeated in five places, and the copies have already
diverged (one joins with a space and reads `label`/`value`/`title` props; the
others join with nothing and read only children).

The same helper also carries the classification problem. `client-hooks` says of
itself "not React and proves no rendering fidelity"; it is a data-flow harness and
must be read as `accepted-contract consistency`, not as the `ui` seam's
deterministic proof. There is no written rule that says the real-DOM probe is the
only entry proof, so the next author can add a browser suite for a logic
assertion without noticing the cost.

## 可观察断言

- 入口: `pnpm test` — the four client contract suites and
  `tests/contracts/client-harness.test.mjs`.
- 看到: the four suites import one shared `loadClientBundle` / `textOf`; a static
  fence fails if a local `function loadBundle` or `function textOf` returns; the
  `tests/README` cost table and D-class sentence exist; `client-hooks` is labeled
  `accepted-contract consistency`.
- 反例: re-add a local `function loadBundle` to one contract file (or drop the
  helper import) → `client-harness.test.mjs` goes red with the file name; restore
  and it passes.

## What Changes

- `tests/helpers/client-bundle.mjs`: one bundle loader (element-only and hooked
  React variants), one `textOf` with `separator` / `props` options.
- Four client contract files (`cockpit-{client,documents,shell,surface}`) call
  the shared loader and extractor; their behavior assertions are unchanged.
- `cockpit-settings-client` uses the shared `textOf` (its loader stays the
  `client-hooks` data-flow harness).
- `tests/contracts/client-harness.test.mjs`: static fence — the five files import
  the shared helper and define no local loader/extractor.
- `tests/helpers/client-hooks.mjs`: the comment says data-flow harness, not
  rendering evidence.
- `tests/README.md`: a cost-class table (U/I/C/D/E) and one D-class rule; a note
  that `client-hooks` tests are `accepted-contract consistency`.
- 明确不做：does not convert the real-timer waits (optional, recorded as a
  deviation); does not add jsdom/Playwright; does not down-shift CLI-driven
  suites; does not change product code or behavior assertions.

## Capabilities

### New Capabilities

- none: the change shapes the test harness; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `tests/helpers/client-bundle.mjs`,
  `tests/helpers/client-hooks.mjs`, `tests/contracts/client-harness.test.mjs`,
  `tests/contracts/cockpit-{client,documents,shell,surface,settings-client}.test.mjs`,
  `tests/README.md`.
- Compatibility: the shared extractor reproduces both existing shapes via
  `separator` and `props`; the loader returns `{ exported, source }` and an
  adapter wrapper keeps each file's call sites unchanged. No assertion text
  changes.
- Acceptance: the five files pass; the static fence is red when a local loader
  returns; `pnpm test`, `test:coverage`, `verify:fast`, `openspec:check` pass.

## Decomposition

- source_issue: `2026-11-13-test-cost-fence`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one test-harness surface (helper + five call sites + one fence +
  two documentation notes); no product contract.
- not_split_because: the helper, the call sites, and the fence must land together;
  the fence asserts the call sites, and the docs name the helper.
- landing_order: `test-cost-fence`

## Change Focus

- primary owner: `tests/helpers/client-bundle.mjs`
- seam: ui
- bounded question: can the client contract suites share one loader and text
  extractor without weakening any behavior assertion?
- adjacent contracts: `tests/README` test-type table; `docs/evaluation.md`
  evidence classes (the classification note must agree with it).
- evidence seam: `tests/contracts/client-harness.test.mjs`
- not in scope: timer refactor, CLI down-shift, branch units, product code.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/helpers/client-bundle.mjs`
- discovery entry: the static fence's failure message
- earliest capture layer: `tests/contracts/client-harness.test.mjs`
