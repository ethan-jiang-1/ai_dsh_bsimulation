# Tasks

## 1. Host Service, 8th Tool `bizsim_methods`, `bizsim_case.method_set`, and `case-anchor` Priority

- [x] 1.1 Write red-first tests in `tests/lib/host/host-typed-tools.spec.ts` and `tests/lib/host/host-reanchor-and-breaker.spec.ts` covering `ctx.bizsim` manifest/guide/describe queries, `bizsim_methods` (`list`/`describe`, Lead pre-case & in-case visibility, worker/subagent/viewer `BIZSIM_TOOL_ROLE_DENIED`), `bizsim_case({ action: 'method_set' })`, `BIZSIM_HOST_TOOL_READONLY` exhaustiveness, and `renderCaseAnchor` preserving `method=inventory-working-capital` under extreme long `run_id` within `<= 250 B`
- [x] 1.2 Implement `ctx.bizsim` manifest/guide methods (`src/host/bizsim-service.ts`), `bizsim_methods` (`src/host/typed-tools.ts`, `src/host/retry-breaker.ts`), `bizsim_case({ action: 'method_set' })` (`src/host/deep-tools.ts`), and priority-preserving `renderCaseAnchor` (`src/host/case-anchor.ts`)

## 2. Static `sim-engines` Skill, Drift Gate, Lead Skills Upgrade, and Surface Snapshot

- [x] 2.1 Write red-first tests in `tests/checks/gates/method-manifests.test.ts` (drift/symlink check for `presets/lead/skills/sim-engines/SKILL.md`) and `tests/contracts/preset-instruction-truth.spec.ts` / `tests/contracts/carrier-consistency.spec.ts` (pocket-ledger Pre-Case Triage, non-input `QuestionComposer` options, `sim-engines`, `bizsim_methods`, `method_set` disclosure, green/yellow/red ladder)
- [x] 2.2 Retire the single-engine `multi-period-cashflow` Lead skill, create `presets/lead/skills/sim-engines/SKILL.md`, wire drift verification into `tools/build/method-manifests.ts`, update `lead/preset.patch.yml`, `start`/`basis`/`simulate` skills, `scaffold/AGENTS.md`, `scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/src/README.md`, and `docs/architecture/roles-and-pev.md`
- [x] 2.3 Run `pnpm build:pack`, `pnpm catalog:gen`, and `pnpm exec tsx checks/release/profile-smoke.ts --record-surface` to refresh `snapshots/surface/assembled.json` cleanly within `R-015` byte ceilings

## 3. Sighting & Closeout Verification

- [x] 3.1 Real entry: execute `bizsim_methods` (`list` & `describe`) and `bizsim_case({ action: 'method_set' })` inside the real DSH `Agent` runtime harness on pre-case and active-case Lead sessions, and verify `surfaceOf` byte totals stay within `R-015` ceilings
- [x] 3.2 Falsifier: verify a worker/viewer calling `bizsim_methods` returns `BIZSIM_TOOL_ROLE_DENIED`, tampering with `sim-engines/SKILL.md` fails the `pack` gate, and a 180-char slug still retains `method=inventory-working-capital` in `renderCaseAnchor`
- [x] 3.3 Run targeted suites, `pnpm verify:closeout`, refresh Delivery Record via `pnpm closeout -- --sync-record`, complete fresh-context dual-axis review (`subagent:<id>`), and archive atomically

## Delivery Record

- 外部行为: Host `ctx.bizsim` 5-engine manifest/guide queries, Lead-only 8th read-only discovery tool `bizsim_methods` (pre-case & in-case), `bizsim_case({ action: 'method_set' })`, priority-preserving `case-anchor`, drift-checked static `sim-engines` skill replacing `multi-period-cashflow`, and one-pass `start`/`basis`/`simulate` upgrade with ≤3-question pocket-ledger triage and degradation guidance.
- 影响面: `_backlog/issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md`, `_backlog/research/2026-12-29-simulation-engine-architecture/engine-manifest-and-five-engines.md`, `docs/architecture/roles-and-pev.md`, `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/sim-engines/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/host/case-anchor.ts`, `packages/bizsim-pack/src/host/deep-tools.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/README.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/AGENTS.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/method-library.md`, `snapshots/session/lead-short/skill-catalog.expected.md`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/session/lead-short/tool-schemas.expected.json`, `snapshots/surface/assembled.json`, `tests/checks/gates/method-manifests.test.ts`, `tests/contracts/preset-instruction-truth.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tools/build/method-manifests.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / prompt / protocol / gate / role-isolation / rule drift
- 选层理由: Real DSH `ToolsService`/`Agent` runtime tests, `surface-source` byte-budget checks, `pack` drift checks, and cross-carrier contract specs directly exercise tool visibility, role guards, byte ceilings, and prompt-gate alignment; static text inspection alone cannot prove runtime `ctx.tools.guard()` isolation or CLI delegation.
- 台阶: 2
- 实际跑了什么: `pnpm verify --strict-warnings` (PASS); `pnpm test` (PASS)
- 证据坐标: `openspec/changes/lead-engine-discovery-and-pocket-elicitation/`, `snapshots/surface/assembled.json`, `tests/lib/host/{host-typed-tools,host-reanchor-and-breaker}.spec.ts`, `tests/checks/gates/method-manifests.test.ts`, `tests/contracts/{carrier-consistency,preset-instruction-truth,presets,tool-parity}.spec.ts`
- 先红检查: Section 1 (`host-reanchor-and-breaker` + `host-typed-tools` 5 failed RED -> 25/25 GREEN); Section 2 (`method-manifests` + `preset-instruction-truth` 3 failed RED -> GREEN)
- 未执行的检查: none
- 删除项: Retired the single-engine `multi-period-cashflow` Lead skill in favor of drift-checked 5-engine `presets/lead/skills/sim-engines/SKILL.md` backed by `bizsim_methods`.

## Deviation Register

- none: implementation follows approved proposal and design without deviations.
