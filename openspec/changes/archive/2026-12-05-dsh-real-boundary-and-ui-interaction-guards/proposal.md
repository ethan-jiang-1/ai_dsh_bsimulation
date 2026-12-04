# Proposal: dsh-real-boundary-and-ui-interaction-guards

## Why

Following the 10-day UI/UX expansion (`src/client` +138%, `src/host` +156%), 12-04~12-05 exploratory testing uncovered 10 DSH host/client contract mismatches (`BUG-425` P0, `BUG-458` P0, `BUG-546`, `BUG-547`, `BUG-435`, `BUG-478`, `BUG-503`) and 21 UI/UX interaction/state/layout bugs (`BUG-433`, `BUG-434`, `BUG-481`, `BUG-515`, `BUG-516`) while all unit tests, `static-shapes`, `dom-replay.mjs`, and `dsh-whole-client.vitest.ts` were green. The root causes documented in `_backlog/research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md` are: fake `ctx`/React stubs validating invented DSH APIs, a 1-test `dsh-whole-client.vitest.ts` excluded from `pre-push`, and `dom-replay.mjs` never measuring 390px composer toolbar/popover geometry.

## 可观察断言

- 入口: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:page`, and `tools/dev/hooks/pre-push`
- 看到: Real `vendor/dsh` UI-primitives/service/config AST checks pass in milliseconds, 66-plugin `dsh-whole-client.vitest.ts` exercises all core interactive UI/UX journeys, `dom-replay.mjs` verifies 390px composer zero-overflow/zero-overlap geometry, and `pre-push` runs `pnpm test:client:whole`.
- 反例: Replacing `layout.selectPanel` with `layout.openMainPanel` or `IconWarningOutlineRegular` with a nonexistent icon turns the new DSH client contract spec red; breaking 390px flex wrap turns the `dom-replay` geometry check red.

## What Changes

- Add an in-process real `vendor/dsh` client/host contract spec (`dsh-client-contracts.spec.mjs` under `tests/contracts/`) verifying `dshIcon`/`PRIMITIVES` exports, DSH client service method names & required arities (`layout`, `inputActions`, `sidebarRight`, `sidebarRightTabs`, `uiWorkspace`, `commandUi`, `shortcuts`), and host `Config` schema compatibility, with explicit negative tests.
- Expand `tests/contracts/dsh-whole-client.vitest.ts` from 1 mount smoke into a multi-journey 66-plugin interactive regression suite covering Quickstart/`/bizsim cases` -> `Cases` panel, `ImportFolderEntry` via real DSH `InputFacade` & dismissed-dock feedback, `/pace` pre-hydration safety, `ExpertToolCard` 4-role icons & `runPath` artifact open, and `WhatIfLab` cross-`runPath` reset + missing-`readiness` degradation.
- Wire `pnpm test:client:whole` into `tools/dev/hooks/pre-push`.
- Add `composerNarrow390` geometry assertions (zero horizontal overflow, pairwise zero button overlap, popover inside 390px viewport) to `probes/e2e/dom-replay.mjs` plus a known-bad negative test under `tests/checks/e2e/`.
- Update `docs/engineering/testing.md` and `tests/contracts/README.md` to forbid new hand-rolled fake `layout`/`inputActions`/`PRIMITIVES` stubs and route UI/UX interaction regressions to `dsh-whole-client.vitest.ts`.
- 明确不做：不修改 `packages/bizsim-pack/src/**` 产品运行时行为，不修改只读 `vendor/dsh/`，不改动既有假 `ctx` 历史测试文件。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tests/contracts/`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tests/checks/e2e/`, `tools/dev/hooks/pre-push`, `docs/engineering/testing.md`, `tests/contracts/README.md`, `checks/test/suite-census.json`
- Compatibility: No product/pack runtime changes; clean-clone `pnpm verify` unaffected; `pre-push` adds ~5s `test:client:whole`.
- Acceptance: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:checks`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-12-05-dsh-real-boundary-and-ui-interaction-guards`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All edits are `skip_specs: true` verification assets, probe geometry, pre-push hook, and testing docs closing one cohesive DSH UI/UX boundary blindspot.
- not_split_because: Static DSH boundary checks, 66-plugin interactive journeys, and 390px DOM geometry together form the single real-entry UI defense layer.
- landing_order: 1. dsh-real-boundary-and-ui-interaction-guards

## Change Focus

- primary owner: `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tools/dev/hooks/pre-push`
- seam: ui
- bounded question: How do we catch DSH client API/icon drift, UI interaction regressions, and 390px composer overlaps deterministically before merge without touching `vendor/dsh` or slowing commit hooks?
- adjacent contracts: `CHARTER.md` §11, `docs/engineering/testing.md`, `openspec/rejected/cockpit.md` (`R-041`, `R-046`), `openspec/rejected/repo.md` (`R-030`, `R-052`, `R-053`)
- evidence seam: in-process TS AST contract spec (`.spec.mjs`) + 66-plugin real DSH `TestClient.start` (`.vitest.ts`) + single-Chrome `dom-replay.mjs`
- not in scope: Modifying `packages/bizsim-pack/src/**`, flipping global `--noImplicitAny`, or rewriting legacy fake-`ctx` test files.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/testing.md` + `tests/contracts/`
- discovery entry: `AGENTS.md` -> `docs/engineering/testing.md`
- earliest capture layer: `pnpm test:spec` (DSH AST contract) + `pnpm test:client:whole` (pre-push) + `pnpm test:page` (dom-smoke)
