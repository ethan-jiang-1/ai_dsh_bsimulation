# Proposal: ts-02-client-tsx-and-domain-graph

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

The web client under `packages/bizsim-pack/src/client/` still runs 39 `.mjs` files (`var`, manual `createElement`/`h()`, global `setReact` hack in former `react.mjs`, and `45.2 KiB` inline CSS strings in former `shell.mjs` & `studio-styles.mjs`), relies on a shallow `400`-line cutoff in `tests/contracts/client-modules.spec.mjs` instead of architectural boundaries (`20` cross-layer/sibling edges and `4` cycles currently frozen in `checks/quality/client-domain-graph.baseline.json`), shares DTOs manually across client/host via former `dsh-client-bridge.d.ts`, and keeps `4,491L` in former `dsh-whole-client.vitest.ts`.

## 可观察断言

- 入口: `pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:coverage:client && pnpm posttest:coverage && pnpm posttest:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants`
- 看到: Shared pure core under `packages/bizsim-pack/src/`, zero-debt 3-layer `.tsx`/`.ts` + CSS Modules client under `packages/bizsim-pack/src/client/` compiled by `tsdown` + `lightningcss` into `packages/bizsim-pack/client/client.js`, retired 400L cliff & client bridge, split whole-client Vitest suites, 10 client mutants killed on Vitest, and green `coverage:gate` + `dom-replay` browser geometry.
- 反例: Any new cross-domain client import or cycle fails `verify-client-domain-graph`; any new `.mjs` or stale legacy entry fails `language-discipline`; removing style disposal in client registration fails mutant `M45`.

## What Changes

- Extract zero-`node:*` shared projection DTO types, state/readiness/decision enums, and isomorphic validators/constants under `packages/bizsim-pack/src/` shared cleanly by `tsconfig.host.json` and `tsconfig.client.json`.
- Upgrade `tools/build/client.mjs` to `tsdown` + `lightningcss` CSS Modules compilation (preserving `window.__ModuleLoader__.load`, `{ apply, inject }` exports, `<style data-plugin="dsh-bizsim-pack">` HMR cleanup, and `packages/bizsim-pack/client/client.js` output target for now).
- Refactor all modules in `packages/bizsim-pack/src/client/` into a 3-layer strict DAG (`contract` <- orthogonal domain directories <- assembly), delete former `react.mjs`, move all former `shell.mjs` / `studio-styles.mjs` styles into multi-line CSS stylesheets/modules, and zero out `checks/quality/client-domain-graph.baseline.json`.
- After the structural guards pass with zero debt, remove the obsolete 400L line-count cap in `tests/contracts/client-modules.spec.mjs` and retire former `dsh-client-bridge.d.ts` (see `docs/reference/surface-redirects.md`).
- Split former `dsh-whole-client.vitest.ts` into reusable `tests/helpers/whole-client-harness.ts` + domain-scoped `tests/contracts/dsh-whole-client-*.vitest.ts` suites, upgrade `checks/test/run.mjs` & `vitest.config.ts` to execute Vitest client suites + `@vitest/coverage-v8`, migrate direct client `.spec` consumers to TSX/Vitest, and rewire all 10 client mutants in `checks/mutants/run.mjs`.
- 明确不做：不改变驾驶舱任何对外 UI/UX 交互与双语字典语义；不改变 `packages/bizsim-pack/package.json` 对外分发入口（不撤出 `packages/bizsim-pack/client/client.js` 与不改 `behaviorDigest`，留待 Issue 3 独占 `class: protected` 切点）；不拆解 `probes/e2e/dom-replay.mjs`（仅做最小兼容适配，留待 Issue 4）；绝对不碰 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/tsconfig.client.json`, `tools/build/client.mjs`, `checks/gates/pack.mjs`, `checks/quality/client-domain-graph.baseline.json`, `checks/quality/coverage-baseline.json`, `checks/quality/mjs-legacy-baseline.json`, `checks/mutants/run.mjs`, `checks/test/run.mjs`, `vitest.config.ts`, `tests/contracts/`, `tests/helpers/`, `docs/engineering/testing.md`, `probes/e2e/dom-replay.mjs`
- Compatibility: External cockpit routes, DOM hooks, bilingual keys, `packages/bizsim-pack/client/client.js` path, and Cordis plugin `{ apply, inject }` surface remain 100% compatible (`--conforms-to` `cockpit/ui` and `cockpit/projection`).
- Acceptance: `pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:coverage:client && pnpm posttest:coverage && pnpm posttest:coverage:client && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants` green with `vendor/dsh/` untouched.

## Decomposition

- source_issue: `2026-12-07-ts-02-client-tsx-and-domain-graph`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Client TSX conversion, CSS Modules extraction, domain-layer cycle removal, zero-Node shared core extraction, 400L-rule retirement, former `dsh-whole-client.vitest.ts` decomposition, and 10 client mutant rewiring form one cohesive UI/tooling conformance slice (`cockpit/ui` + `cockpit/projection`) without modifying the external tarball distribution surface.
- not_split_because: Removing the 400L cliff requires zero `verify-client-domain-graph` debt and CSS Modules separation in the same change ("new guard before retiring the old cliff"), and migrating 39 client modules plus coverage/mutant baselines together avoids settling client baselines twice.
- landing_order: `ts-02-client-tsx-and-domain-graph` (1/1)

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: How should the 39 client modules, inline CSS, shared DTOs, and Vitest whole-client harness be restructured into 3-layer TSX + CSS Modules aligned with `vendor/dsh` without altering shipped UX or breaking client coverage/mutant ratchets?
- adjacent contracts: `cockpit/ui`, `cockpit/projection`, `CHARTER.md`
- evidence seam: `pnpm test:client:whole` + `@vitest/coverage-v8` + `pnpm test:mutants` + `pnpm test:page`
- not in scope: Host/Lib/CLI TS migration, `lib/` distribution cutover (`client.js` git removal), `checks/`/`tools/`/`probes/` full TS migration
- triggered policies: `docs/engineering/code-discipline.md`, `docs/engineering/testing.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/README.md`
- discovery entry: `pnpm verify --strict-warnings && pnpm test:client:whole`
- earliest capture layer: `verify-client-domain-graph` + `tests/contracts/client-modules.spec.mjs` + `pnpm test:client:whole`
