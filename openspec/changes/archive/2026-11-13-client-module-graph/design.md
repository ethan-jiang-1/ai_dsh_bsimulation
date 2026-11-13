# Design

## Context

`packages/bizsim-pack/src/client/` was 17 fragments concatenated into one
`window.__ModuleLoader__.load` wrapper. Tests read the wrapper as text and ran it
with `new Function` and a fake loader; coverage and `static-shapes` excluded the
directory. The fragments shared one scope, so a function could open in one file
and close in another, and every boot re-evaluated the bundle (module state was
implicitly fresh). The real mount path is `bootClient` → `cordis Loader` →
`unwrapExports`, which prefers `.default`.

## Goals / Non-Goals

**Goals.** Real modules with explicit imports/exports; one entry
(`createClient`); tests import instead of eval; coverage records and type checks
for the client; an export-shape guard against the real loader; the shipped
`client.js` unchanged in shape.

**Non-Goals.** A client coverage floor (owner `product-file-floor`); the real
browser entry lane (owner `client-entry-lane`); a registry bundler; product
behavior.

## Decisions

**D1. One module per former part, under `src/client/`.** The parts were already
coherent (dictionaries, style, store, cases, settings, primitives, shell,
helpers, five surfaces, registration); each becomes an ES module with a named
export surface. The 400-line reading budget stays, and the module map lives in
`src/client/README.md`. `dictionaries` splits in two so each stays under the
budget.

**D2. A React runtime seam, not a React dependency.** `react.js` exports a live
`let React` plus `setReact`; `createClient(react)` installs the loader's React in
the browser and a stub in tests. Modules read the binding at render time. This
keeps the keyless suites renderer-free and makes the injection point explicit
instead of a `var React = require('react')` buried in the factory.

**D3. Tests import the module.** `loadClientBundle` calls `createClient(react)`
and reads the generated bundle only as text for the source assertions. The
contract suites no longer evaluate text; the one remaining `new Function` is in
the export-shape test, where the subject is the shipped artifact.

**D4. The build stays an ordered concatenation, verified.** A general bundler
would resolve the graph; the offline registry made adding one impossible for
this change. Instead `checks/build/client.mjs` declares `ORDER`, strips
`import`/`export`, and emits the wrapper; `buildClient()` is pure and
`client-modules.test.mjs` compares it with the committed artifact, so a module
left out of `ORDER` fails. The module graph is what Node imports and what
`static-shapes` checks; the build is the browser transport.

**D5. Per-boot reset.** The old eval gave every boot a fresh scope. `createClient`
now calls `resetStore()` and `resetSettings()` so a boot starts clean; production
boots once, so the reset is a no-op there. This keeps the suites' isolation
explicit rather than accidental.

**D6. Coverage is split, not lowered.** The host floor keeps its scope and its
97.17/86.02; `src/client/**` is excluded there and measured by
`test:coverage:client` (68.34/68.22/72.57 over 18 modules, informational). The
number exists, which it never did; the floor follows in `product-file-floor`,
where the modules can be brought up without lowering the host floor.

**D7. Shape checks follow source, not artifacts.** `productFiles` keeps the host
half for coverage; `clientModules` + `checkedFiles` add the client modules to
`static-shapes`, excluding only the generated `client.js`.

**D8. The export guard uses the real Loader.** `@deepseek-ai/cordis-plugin-loader`
is a workspace dependency (the same class of vendored link as `@deepseek-ai/cordis`);
the test calls `Loader.prototype.unwrapExports` on both the module's client object
and the artifact. A default export is the red control.

## Alternatives

- **Add esbuild/rollup.** The registry is unreachable offline and pnpm cannot
  resolve the metadata; the ordered build is the interim, documented as such.
- **One giant real module.** Meets the evidence acceptance but breaks the repo's
  own 400-line reading budget and the module map; rejected.
- **Keep the eval and add coverage another way.** The eval is the bug class; no
  coverage tool attributes `new Function` to a file.
- **Real React + react-dom in tests.** Would let components render but requires a
  renderer and a rewrite of the five suites; the stubs prove data flow and the
  real browser entry (next card) proves rendering.

## Risks / Trade-offs

- **Ordered concatenation relies on hoisting.** It preserves the old part order,
  and the full suite plus the build-freshness test catch a broken order; a module
  added to the directory but not to `ORDER` fails the test.
- **Cycles** (primitives ↔ helpers) are legal for function declarations and are
  the same calls the old shared scope allowed.
- **Client coverage is not gated yet.** Recorded as debt with an owner
  (`product-file-floor`); the number is visible and must not regress silently.
- **Per-boot reset changes module lifetime.** It matches the previous per-eval
  isolation; a second client on one page would share state, as it does today.
- **Vendored loader lib.** The test resolves the workspace package's `lib/`,
  which the repo already needs for `@deepseek-ai/cordis`; no new portability class.

## Migration Plan

1. Modules + `index.js` land; `parts/` is deleted in the same change.
2. `build:client` emits from `ORDER`; the freshness test pins it.
3. Helpers/tests import `createClient`; the export guard lands.
4. Coverage splits; `static-shapes` gains the modules.
5. Rollback is the inverse move plus restoring the old build script; `client.js`
   keeps its wrapper shape throughout.
