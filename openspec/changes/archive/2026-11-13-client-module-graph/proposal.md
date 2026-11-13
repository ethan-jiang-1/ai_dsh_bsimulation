# Proposal: client-module-graph

## Why

The client is 35% of the product (6,240 lines) and the only half a keyless test
could not really run. Its source was 17 fragments concatenated into one bundle;
the contract suites read that bundle as text and evaluated it with `new Function`
against a hand-made loader. Two consequences were structural, not stylistic:

- Coverage and `static-shapes` excluded `src/client/**`, so the half where 13 of
  the 2026-11-12 wave's 26 bugs landed had neither an execution floor nor a type
  check.
- The real client mount goes through `bootClient` → `cordis Loader` →
  `unwrapExports`, which prefers `.default`; the fake loader never unwraps, so a
  stray `export default` would drop `inject` in production while every contract
  suite stayed green (the postmortem-0001 bug class).

The fragments also forced the test to re-evaluate the whole bundle per boot,
which is why module state had to be implicitly fresh every time. A real module
graph makes the evidence surface match the shipped one: import the module, read
the number, check the shape.

## 可观察断言

- 入口: a developer reads `packages/bizsim-pack/src/client/index.js`, runs
  `pnpm test:unit` and `pnpm test:coverage:client`.
- 看到: the contract suites import `createClient`; the client modules appear in
  `runtime/reports/test/lcov-client.info` (18 records, 68.34% lines / 68.22%
  branches / 72.57% functions); `pnpm typecheck` checks them; `client.js` is a
  fresh build of the module graph, not a fragment concatenation.
- 反例: append `export default createClient;` to `src/client/index.js`;
  `tests/contracts/client-modules.test.mjs` fails on the namespace default and
  the stale artifact; remove it and both pass.

## What Changes

- `packages/bizsim-pack/src/client/`: 18 real ES modules (`react.js`,
  `constants.js`, `dictionaries-zh.js`, `dictionaries-en.js`, `style.js`,
  `store.js`, `cases.js`, `settings.js`, `primitives.js`, `shell.js`,
  `helpers.js`, `surfaces/{brief,cases,actions,process,settings}.js`,
  `registration.js`, `index.js`); `parts/` is deleted.
- `checks/build/client.mjs`: builds `client.js` from the module graph in a
  declared `ORDER`, stripping `import`/`export`; `buildClient()` is pure so the
  freshness test can compare.
- `tests/helpers/client-bundle.mjs`: imports `createClient`; the contract suites
  no longer evaluate text.
- `tests/contracts/client-modules.test.mjs` (renamed from `client-parts`):
  build freshness, module budget + map, namespace/artifact export shape against
  the real `Loader.prototype.unwrapExports`.
- `checks/gates/product-files.mjs`: `clientModules()` + `checkedFiles()`; the
  coverage floor keeps the host half, `static-shapes` gains the client modules.
- `checks/test/run.mjs`: `test:coverage` excludes `src/client/**`;
  `test:coverage:client` measures it informationally.
- `package.json`: `@deepseek-ai/cordis-plugin-loader` (workspace) for the real
  loader round-trip; `test:coverage:client`.
- Docs: `src/client/README.md` module map; `tests/README` coverage split;
  `packages/bizsim-pack/src/README.md`; `docs/testing.md` client row.
- 明确不做：the client per-file floor (owner `product-file-floor`); the real
  browser entry lane (owner `client-entry-lane`); a registry bundler (the build
  stays an ordered, verified concatenation until one is available offline); no
  product behavior change.

## Capabilities

### New Capabilities

- none: the change shapes the client source and its evidence; no product
  capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/**`, `checks/build/client.mjs`,
  `checks/gates/product-files.mjs`, `checks/gates/static-shapes.mjs`,
  `checks/test/run.mjs`, `package.json`, `pnpm-lock.yaml`, `tests/helpers/client-bundle.mjs`,
  `tests/contracts/client-modules.test.mjs`, `tests/contracts/client-harness.test.mjs`,
  `tests/contracts/cockpit-*.test.mjs` (dictionary scan + section map), `tests/README.md`,
  `packages/bizsim-pack/src/README.md`.
- Compatibility: `client.js` keeps the `__ModuleLoader__.load({id, factory})`
  shape and the same exports; `createClient(react)` is new and is what tests
  import. `pnpm test:coverage` keeps its host scope and totals (97.17/86.02);
  the client number is additive. `pnpm typecheck` now checks the client modules.
- Acceptance: the module suites pass; the client lcov has 18 records; the export
  guard fails on a default export and passes on the real Loader round-trip.

## Decomposition

- source_issue: `2026-11-13-test-evidence-shape`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: three independent landing surfaces; this one is the client
  source and its evidence, separate from the lanes that run it and the
  model-visible assets that do not touch it.
- not_split_because: the module graph, the build, the test entry, and the export
  guard are one surface: a graph without the build ships nothing, and a guard
  without the real module proves the old artifact.
- landing_order: `test-lane-grammar` → `client-module-graph` → `model-visible-evidence`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/index.js`
- seam: ui
- bounded question: can the client half be imported, measured, type-checked, and
  exported through the real Loader without evaluating bundle text?
- adjacent contracts: `checks/build/client.mjs`; `tests/helpers/client-bundle.mjs`;
  `checks/gates/product-files.mjs`; the DSH client loader contract.
- evidence seam: `tests/contracts/client-modules.test.mjs`.
- not in scope: the browser entry lane; the client coverage floor; a bundler.
- triggered policies: none: tooling/source-shape change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/index.js`
- discovery entry: `pnpm test:unit` and the client lcov
- earliest capture layer: the module namespace / export-shape test
