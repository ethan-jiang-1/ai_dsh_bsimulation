# Tasks

## 1. Dual-track Breaker, Repair Hints, Case Anchor & Zero-Chain Skill

- [x] 1.1 Update RED tests in `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/retry-breaker-edge-paths.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, and `tests/contracts/carrier-consistency.spec.ts` and confirm RED.
- [x] 1.2 Implement `ProjectionBreakerSnapshot` extension, dual-track `retry-breaker.ts`, `src/lib/gate-hints.ts` (exporting constants from `gates/{basis,sources,panel}.ts`), `typed-tools.ts` + `index.ts` wiring, `case-anchor.ts` `lang`/`method`/`blocked`/`pending`, `basis/SKILL.md` zero-chaining rewrite, and `src/README.md` registration.
- [x] 1.3 Run targeted Vitest suites, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify --strict-warnings`, and `pnpm probe:eval -- --self-check`.

## 2. Sighting

- [x] 2.1 Real entry: `bizsim_check` / `bash ./bin/bsim check` executed through `ctx.tools.guard()` + `sysPrompt.assemble` on bound Lead session + `basis/SKILL.md` carrier audit.
- [x] 2.2 Falsifier: interleave `edit` between failing `bizsim_check` calls (breaker trips on 3rd failure) and pass synthetic `DIGEST=$(./bin/bsim digest <run>); ./bin/bsim decide` into the carrier zero-chain guard (throws).

## Delivery Record

- 外部行为: splits `retry-breaker.ts` into mutually exclusive `toolStreak` and `gateStreak` (3 identical / 5 varying with warning at 3, sparing `read`-family/`bizsim_state`/`ask_user_question`), attaches up to 5 constant-derived `hints[]` on `bizsim_check` failures, adds `lang=` and conditional `method=`/`blocked=1`/`pending=` to `<= 250 B` `case-anchor`, removes `$()`/`;` chaining from `basis/SKILL.md`, and locks zero-chaining in `carrier-consistency.spec.ts`.
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/case-anchor.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/lib/gates/basis.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/src/README.md`, `snapshots/surface/assembled.json`, `tests/contracts/carrier-consistency.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/retry-breaker-edge-paths.spec.ts`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: retry loop evasion / shell-chain guard collision / gate hint drift / anchor truncation / language drift
- 选层理由: in-process DSH `ToolsService` + `AgentLoop` + `carrier-consistency.spec.ts` verify exact guard/observer/schema/skill behavior without live LLM flakes
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm exec tsx checks/release/profile-smoke.ts --record-surface`, `npx vitest run` targeted (5/5, 52/52 PASS), `pnpm test:spec` (189/189 files, 1905/1905 PASS), `pnpm test:e2e` (74/74 files, 685/685 PASS), `pnpm probe:eval -- --self-check` (PASS, 26 slices, evalSetSha=9d82a2533339), `pnpm verify --strict-warnings`
- 证据坐标: `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/retry-breaker-edge-paths.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `runtime/logs/change1-spec.log`, `runtime/logs/change1-e2e.log`, `runtime/logs/change1-eval.log`
- 先红检查: confirmed 5/5 new assertions RED before production edits in `task-124` (`host-reanchor-and-breaker.spec.ts`, `retry-breaker-edge-paths.spec.ts`, `host-typed-tools.spec.ts`, `carrier-consistency.spec.ts`).
- 未执行的检查: `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page:dsh`, `pnpm test:mutants`, live LLM turns (deferred to Change 3/3 / full closeout).
- 删除项: removes the `$()` / `;` shell-chaining recipe from `presets/lead/skills/basis/SKILL.md` in favor of standalone commands reusing `bizsim_check.digest` or `./bin/bsim digest <run>`.

## Deviation Register

- none: scoped directly to Change 1/3 of Issue `04`.
