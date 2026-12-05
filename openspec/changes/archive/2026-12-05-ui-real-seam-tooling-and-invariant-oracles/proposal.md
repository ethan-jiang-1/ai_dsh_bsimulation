# Proposal: ui-real-seam-tooling-and-invariant-oracles

## Why

Wave 3 (`BUG-548..593`, 45 UI/UX defects including `BUG-552` and `BUG-574` P0s) erupted immediately after `2026-12-05-post-ux-escape-autopsy` landed. Forensics in `_backlog/research/2026-12-05-ui-ux-regression-prevention/` established three infrastructure blind spots:
1. `tools/backlog/prove-red.mjs` hardcodes `node --test --test-name-pattern`, mechanically blocking `*.vitest.ts` and `probes/e2e/dom-replay.mjs` regressions and forcing 43/46 Wave 3 bugs back into fake-React/fake-`ctx` `.spec.mjs` suites.
2. `tests/contracts/dsh-client-contracts.spec.mjs` checks only 7 DSH service method names/arities and omits `conversation`, `sessions`, `workspaces`, `workspaceFiles`, and nested TypeScript payload/prop shapes (`PartialArguments`, `ToolResultNode.callTime`, `MarkdownLabels`); `dshIcon` also returns `null` silently in tests.
3. Cross-surface projection invariants (`Cases` / `Brief` / `Decision Studio` / `Process` / `Ambient`) and full-surface 390px/1280px geometry + keyboard focus/Escape contracts are untested as horizontal matrices.

## 可观察断言

- 入口: `pnpm backlog:prove-red`, `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:page`, and `tools/dev/hooks/pre-push`
- 看到: `prove-red` executes `.vitest.ts` and `dom-replay.mjs --only` regressions cleanly; `dsh-client-contracts.spec.mjs` typechecks real `vendor/dsh` client contracts in-process via `ts.createProgram`; real-React disk-matrix parity oracle + expanded 66-plugin journeys + `surfaceMatrix` Chrome geometry/focus check all pass green; `pre-push` triggers `pnpm test:page` when client/cockpit files change.
- 反例: Break `ToolResultNode.callTime` or `MarkdownLabels.code` shape in the TS bridge probe, break `dshIcon` strict check, leak a recommendation on `not_ready`/`legacy`, drop focus on `AskOptions` `Escape`, or pass an unknown `--only` view to `dom-replay.mjs` — the corresponding guard goes red.

## What Changes

- Upgrade `tools/backlog/prove-red.mjs` to support `.vitest.ts` and `probes/e2e/dom-replay.mjs --only <view>` regressions, classify `dom-replay.mjs` as `entry` in `probes/analyze/escape-rate.mjs`, and add tests in `tests/checks/backlog/prove-red.test.mjs`.
- Add real `vendor/dsh` TS boundary bridge (`dsh-client-bridge.d.ts` + `tsconfig.client-bridge.json`) checked in-process via `ts.createProgram` inside `tests/contracts/dsh-client-contracts.spec.mjs`, expand checked DSH services (`conversation`, `sessions`, `workspaces`, `workspaceFiles`), and add `setStrictPrimitivesCheck(enabled)` in `packages/bizsim-pack/src/client/dsh-primitives.mjs` (enabled in `dsh-whole-client.vitest.ts`).
- Add real-React cross-surface disk-fixture parity oracle (`cockpit-surface-parity.spec.mjs`), expand `tests/contracts/dsh-whole-client.vitest.ts` with 4 new real-runtime UI journeys, add `--only` + `surfaceMatrix` (390×820 & 1280×800 geometry + DshInput + `AskOptions` keyboard focus/Escape) to `probes/e2e/dom-replay.mjs`, and add path-scoped `pnpm test:page` to `tools/dev/hooks/pre-push`.
- Add the 3-table UI/UX design checklist to `openspec/schemas/bizsim/templates/design.md` and document the fake-stub freeze + real-seam rules in `docs/engineering/testing.md`.
- 明确不做：Does not rewrite `packages/bizsim-pack/src/client/` into TypeScript files, does not modify `vendor/dsh/`, does not put Chrome into `pnpm test` (`R-046`), and does not introduce the client ViewModel refactor (owned by Issue 2).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/prove-red.mjs`, `probes/analyze/escape-rate.mjs`, `tests/checks/backlog/prove-red.test.mjs`, `checks/types/` bridge files, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-client-contracts.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tools/dev/hooks/pre-push`, `openspec/schemas/bizsim/templates/design.md`, `docs/engineering/testing.md`, `checks/test/suite-census.json`
- Compatibility: Production runtime behavior of `dsh-primitives.mjs` defaults `strictPrimitivesCheck` to `false` (preserving graceful fallback); CLI/pack behavior unchanged.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm openspec:check`, `pnpm test`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:mutants`.

## Decomposition

- source_issue: `2026-12-05-ui-real-seam-tooling-and-invariant-oracles`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Tooling unblocker (`prove-red`), real `vendor/dsh` TS boundary verification, cross-cutting invariant suites, and pre-merge UI/UX contract together form one cohesive real-seam verification foundation.
- not_split_because: `prove-red` multi-runner support and the Vitest/Chrome invariant suites verify each other in one round without leaving unprovable intermediate states.
- landing_order: 1. ui-real-seam-tooling-and-invariant-oracles

## Change Focus

- primary owner: `tools/backlog/prove-red.mjs`, `tests/contracts/dsh-client-contracts.spec.mjs`, `probes/e2e/dom-replay.mjs`
- seam: gate
- bounded question: Can UI/UX regressions land in real-runtime Vitest and Chrome assets, fail on real `vendor/dsh` type/payload mismatches, and enforce cross-surface invariants before push?
- adjacent contracts: `cockpit/projection`, `platform/host-boundary`
- evidence seam: in-process `ts.createProgram` + real React SSR parity spec (`*.spec.mjs`), 66-plugin `dsh-whole-client.vitest.ts`, single-Chrome `dom-replay.mjs`
- not in scope: Client ViewModel / `SessionMode` architectural refactor (Issue 2); editing `vendor/dsh/`
- triggered policies: `docs/engineering/testing.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/ui-real-seam-tooling-and-invariant-oracles/`
- discovery entry: `docs/engineering/testing.md`
- earliest capture layer: `tests/contracts/dsh-client-contracts.spec.mjs`
