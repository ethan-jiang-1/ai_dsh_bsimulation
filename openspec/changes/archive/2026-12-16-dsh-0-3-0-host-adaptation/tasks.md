# Tasks

## 1. Host typed tools

- [x] 1.1 Add a red-first host test/fake for per-Agent visibility on the 0.3.0 `include`/`set` contract (Lead active-case visible, worker/unbound hidden, direct calls still guard-denied) and update the existing `tests/lib/host/host-typed-tools.spec.ts` to the 0.3.0 tool API
- [x] 1.2 Implement the structural `AgentToolRegistry` equivalent and event-driven recompute in `packages/bizsim-pack/src/host/typed-tools.ts` (no new peer; keep `ctx.tools.guard()`)
- [x] 1.3 Keep `HostToolsServiceLike`/`HostContext`/`HostChildContext` structural event types and disposal clean; verify plugin unload removes the included registry and listeners
- [x] 1.4 Replace the removed model `working_directory` tool with the bounded host `bizsim_enter_case` tool (Lead + workspace case visibility, containment/owner checks, role guard), update the Lead start skill to call it before binding, and test the entry/refusal paths

## 2. Route admission and read auth

- [x] 2.1 Update route tests/helpers from `requestRejection` to `admit` (`{ peer }`, `{ rejection }`, missing service/method fail-closed) and add red-first assertions for `auth: 'anonymous'` read routes and the run-settings method selector
- [x] 2.2 Implement `callerRefusal` via `connection.admit`, add `auth` declarations in `routes.ts`, and keep write routes' default `required`
- [x] 2.3 Update real Cordis composition/adversarial tests for the new route admission shape

## 3. Client, contracts, snapshots, docs

- [x] 3.1 Update `dsh-client-contracts.spec.ts` (`ui-primitives/src/client/index.ts`), whole-client expected disabled list, bundle composition lists, and React 19 type usage
- [x] 3.2 Re-record `snapshots/surface/assembled.json` and the page fixture for 0.3.0; update `docs/architecture/cockpit.md` version/requestRejection wording and pack README notes
- [x] 3.3 Update the two spec deltas (`platform/host-boundary`, `cockpit/projection`) and re-check spec-trace rows

## 4. Sighting

- [x] 4.1 Real entry: boot the composed 0.3.0 profile on an isolated home and exercise a Lead active-case session, a worker preset, read routes, and a write route
- [x] 4.2 Falsifier: restore `{ when }` or `requestRejection`, or drop a read route's anonymous declaration; tool-parity/host/route tests go red

## Delivery Record

- 外部行为: on 0.3.0 the Lead sees `bizsim_calc`/`bizsim_state`/`bizsim_check` only after entering its active case, sees `bizsim_enter_case` before binding when its workspace contains a case, and workers/unbound sessions/viewers see neither; case entry refuses outside/symlinked/foreign-owned runs; route writes use the host `connection.admit` decision with an injected `connection.authentication` context while reads stay anonymous; the composed client mounts under React 19 slot wrappers.
- 影响面: `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/host/`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/presets/`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `checks/gates/`, `checks/mutants/`, `tools/build/`, `tools/dev/`, `tools/release/`, `tests/`, `docs/`, `snapshots/`, `probes/`, `vendor/MANIFEST.json`, `vendor/dsh`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `README.md`, `AGENTS.md`, `_backlog/`, `openspec/changes/`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: host API/protocol drift and client contract drift (per-Agent tools registry, route admission service access, React 19/slot wrappers)
- 选层理由: the packaged failure modes only appear through the real Cordis ToolsService/AgentLoop and real composition (0.3.0 rejects uninjected nested service reads, per-Agent registry visibility is live, and the client mounts through real SlotRegistry), so rungs 2–4 are the lowest lanes that see them; route/unit fakes alone are blind to the strict Cordis proxy and the shipped client bundle. The keyless real web profile in `pnpm probe:eval --self-check` exercises the route write path end to end.
- 台阶: 2, 3, 4, 5 (行为 spec / 注册生命周期 / REAL composition / 组装转录; the case-entry tool is not part of the recorded `lead-short` turn, so its surface is proved by the host/AgentLoop tests rather than a recorded transcript)
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/host/host-typed-tools.spec.ts tests/lib/cockpit/routes-adversarial.spec.ts tests/contracts/dsh-loader-composition.spec.ts tests/contracts/dsh-whole-client-assembly.vitest.ts tests/contracts/cockpit-client-interactions.spec.ts tests/contracts/cockpit-surface-parity.spec.ts tests/checks/eval/eval-runner.test.ts tests/checks/eval/eval-self-check.test.ts tests/checks/e2e/page-fixture.test.ts tests/contracts/carrier-consistency.spec.ts` (PASS on each file); `pnpm exec vitest run --config vitest.config.ts --project whole-client` (45 tests PASS); `pnpm exec tsx checks/release/profile-smoke.ts --record-surface` (PASS); `BSIM_SNAPSHOT_REFRESH=1 pnpm exec vitest run --config vitest.config.ts --project node tests/evidence/recorded-turn-replay.e2e.ts` (PASS, sidecars refreshed); final full `pnpm verify --strict-warnings` and `pnpm test` recorded in the closeout update.
- 证据坐标: `tests/lib/host/host-typed-tools.spec.ts` :: `bizsim_enter_case moves a Lead into a workspace case and exposes the calculation tools`, `bizsim_enter_case refuses outside, symlinked, and foreign-owned runs and stays hidden from workers and viewers`, `host plugin mounts bizsim_calc, bizsim_state, bizsim_check regardless of startup order and disposes cleanly`; `tests/lib/cockpit/routes-adversarial.spec.ts` :: `read routes declare anonymous auth while write routes keep the host-required default`; `tests/contracts/dsh-loader-composition.spec.ts` :: `real Loader write routes pass authenticated callers and fail closed without throwing on strict Cordis proxy`; `tests/contracts/dsh-whole-client-assembly.vitest.ts` :: `mounts the composed 66-plugin roster, switches locale live, opens Cases, asserts zero unmatched RPCs, and disposes/remounts cleanly`; `tests/checks/eval/eval-runner.test.ts` :: `runSelfCheck calibrates all 23 slices (No-op=0, Gold=1) and runs keyless DSH web-profile replay`; `tests/contracts/carrier-consistency.spec.ts` :: `shipped Lead carriers guide typed tool usage cleanly within byte ceilings`; `tests/checks/e2e/page-fixture.test.ts` (page fixture compatibility).
- 先红检查: (1) Dropped `auth: 'anonymous'` from `/bizsim/projection`; `tests/lib/cockpit/routes-adversarial.spec.ts` went red (`/bizsim/projection must stay readable without a caller credential`), then the route was restored. (2) During adaptation the real eval web profile failed `POST /bizsim/session/enter` with 400 because Cordis refused the uninjected `connection.authentication` read inside `connection.admit`; the injected-context callback fix made `pnpm exec vitest run ... tests/checks/eval/eval-runner.test.ts tests/checks/eval/eval-self-check.test.ts` pass. (3) `tests/contracts/carrier-consistency.spec.ts` failed `references unregistered typed tool "bizsim_enter_case"` until the new tool was registered in the alignment set.
- 未执行的检查: final full `pnpm verify --strict-warnings` and `pnpm test` after the 0.7.0 release cut/tag (pending at archive time; recorded in the closeout update); manual `pnpm test:page:dsh` (Chrome + installed host) not rerun in this upgrade — the regenerated page fixture is checked by `tests/checks/e2e/page-fixture.test.ts`, and `probes/e2e/dsh-page.ts` was updated to append `workspace-root/change`; no recorded-transcript case-entry tool call exists (labeled rung-5 gap T-027).

## Deviation Register

- page probe: `pnpm test:page:dsh` was not rerun (manual Chrome observation); `tests/fixtures/page/session.v4.jsonl.zstd` and `session-cache.json` were regenerated from the keyless 0.3.0 `lead-short` replay (sanitized; header `session-p3a`/`/fixture/case-fixture`) and `tests/checks/e2e/page-fixture.test.ts` passes; the probe now appends the 0.3.0 `workspace-root/change` event.
- connection admission: `connection.admit` needs a Context that injected both `connection` and `connection.authentication` under Cordis' strict service proxy; the host now passes an admit callable from that injected child, with the direct connection fallback retained for plain/fake services. This goes beyond the original "call `ctx.connection.admit`" wording in the research note but preserves the fail-closed decision contract.
