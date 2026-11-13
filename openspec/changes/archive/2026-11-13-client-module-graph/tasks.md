# Tasks

## 1. Modules and build

- [x] 1.1 Red test first: `tests/contracts/client-modules.test.mjs` fails while `index.js` has a default export (the namespace assertion) and while `client.js` is not the build of `ORDER`.
- [x] 1.2 Create the 18 client modules under `packages/bizsim-pack/src/client/` with explicit imports/exports; `react.js` is the runtime seam; `index.js` exports `createClient(react)`.
- [x] 1.3 Delete `parts/`; rewrite `checks/build/client.mjs` to emit `client.js` from `ORDER` and export `buildClient()`.
- [x] 1.4 Delete the per-boot eval: `tests/helpers/client-bundle.mjs` imports `createClient`; the contract suites read the bundle only as text.

## 2. Evidence

- [x] 2.1 `client-modules.test.mjs`: build freshness, 400-line budget + module map, namespace/artifact export shape against the real `Loader.prototype.unwrapExports`.
- [x] 2.2 `checks/gates/product-files.mjs`: `clientModules()` + `checkedFiles()`; `static-shapes` checks the client modules, the bundle stays out.
- [x] 2.3 `checks/test/run.mjs`: `test:coverage` keeps the host scope and excludes `src/client/**`; `test:coverage:client` records the client half (18 modules).
- [x] 2.4 `package.json`: `@deepseek-ai/cordis-plugin-loader` (workspace) and `test:coverage:client`.

## 3. Sighting

- [x] 3.1 Real entry: `pnpm test:unit` — 60 files, 1,132-case suite green (client suites import `createClient`); `pnpm test:coverage:client` — 18 client records, 68.34% lines / 68.22% branches / 72.57% functions; `pnpm typecheck` — PASS including the client modules.
- [x] 3.2 Falsifier: append `export default createClient;` to `src/client/index.js`; `node --test tests/contracts/client-modules.test.mjs` exits 1 (freshness + namespace default); remove it and the suite is 4/4 green.

## Delivery Record

- 外部行为: the client source is a real ES module graph that tests import; `createClient(react)` is the entry. `client.js` is still the same `window.__ModuleLoader__.load` wrapper, built from the module graph and pinned fresh. The client half now has a coverage number and a type check, and the export shape is guarded against the real cordis Loader.
- 影响面: `packages/bizsim-pack/src/client/**` (18 modules; `parts/` deleted), `checks/build/client.mjs`, `checks/gates/product-files.mjs`, `checks/gates/static-shapes.mjs`, `checks/test/run.mjs`, `package.json`, `pnpm-lock.yaml`, `tests/helpers/client-bundle.mjs`, `tests/contracts/client-modules.test.mjs` (renamed from `client-parts`), `tests/contracts/client-harness.test.mjs`, `tests/contracts/cockpit-client.test.mjs` (dictionary scan + section map), `tests/checks/{coverage-scope,static-shapes}.test.mjs`, `tests/README.md`, `packages/bizsim-pack/src/{README.md,client/README.md}`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` — 153 files, 1,132 pass, 0 skipped, 28.5s; `node checks/test/run.mjs --lane unit` — 60 files, 4.2s; five client suites — 30 + 15 + 9 + 3 + 6 + 2 green; `pnpm test:coverage` — host 97.17 / 86.02 / 98.27, `coverage: PASS (87 product file(s))`; `pnpm test:coverage:client` — 18 records, 68.34 / 68.22 / 72.57; `pnpm typecheck` — PASS; `pnpm verify:fast` — 15 gates PASS.
- 证据坐标: `runtime/reports/test/junit.xml`, `junit-unit.xml`, `runtime/reports/test/lcov.info`, `runtime/reports/test/lcov-client.info`, `runtime/reports/verify/latest.json`.
- 先红检查: `export default createClient` added to `src/client/index.js` → `client-modules.test.mjs` fails `client.js is the fresh build` and `the module namespace has no default export`; restored → 4 pass. The harness guard also fails if `new Function(` returns to `tests/helpers/client-bundle.mjs`.
- 未执行的检查: the client per-file coverage floor (owner `product-file-floor`); the real-browser entry lane (owner `client-entry-lane`); `pack-artifact`/`pack-install` skipped by the fast gate (the change does not touch the pack artifact). No live page/model run was needed.

## Deviation Register

- deviation: no registry bundler; `checks/build/client.mjs` concatenates the modules in a declared `ORDER` and strips `import`/`export`. Basis: the registry is unreachable offline and pnpm cannot resolve a new build dependency; the freshness test + full suite guard the order. Landing place: replace the ordered build with esbuild/rollup when the registry is available (recorded in `design.md` D4).
- deviation: the client coverage number is informational (`test:coverage:client`), not a gate. Basis: mixing 18 UI modules into the host floor would drop the global branch below 85 and weaken the host gate. Landing place: `product-file-floor` brings the client modules under per-file floors.
