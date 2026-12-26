# Tasks

## 1. Reconnect State Machine, Trajectory Smells & High-Risk Eval Slices

- [x] 1.1 Add RED tests in `tests/contracts/dsh-whole-client-reconnect.vitest.ts` (5/5 RED in `wt-07-brief`) and `tests/lib/evidence/trajectory-diagnose.spec.ts` + known-bad fixtures (RED in `wt-07-eval`).
- [x] 1.2 Implement `BindState` reconnect machine & `BindFailedBanner` in `brief.tsx`, `<AskOptions>` guard in `dossier-sections.tsx`, `onOpenCases` wiring in `types.ts`/`registration.tsx`, bilingual `brief.bindFailed.*` keys, `outside-case-read` / `tool-desc-language-drift` in `trajectory-diagnose.ts`, and 3 high-risk slices in `probes/eval/cases/`. Cherry-picked `007a4d01` + `d4b7191b` cleanly with additive merges preserved.
- [x] 1.3 Verify `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`, `pnpm verify --strict-warnings`, and independent `research` subagent audit.

## 2. Sighting

- [x] 2.1 Real entry: Decision Desk `brief.tsx` auto-bind/reconnect banner, `pnpm probe:trajectory`, and `pnpm probe:eval -- --self-check`.
- [x] 2.2 Falsifier: verify known-bad fixtures trigger `outside-case-read` and `tool-desc-language-drift`, valid `bsim` CLI calls do not, `cat -n`/`sed -n`/`grep -n`/`rg -n`/`wc -c`/`sort -n` are caught, and `false -> true` reconnect recovers `failed` state without bothering blank `idle` sessions.

## Delivery Record

- 外部行为: `brief.tsx` exposes explicit `idle | binding | bound | failed` binding state, auto-resets/rebinds on `wsConnected` `false -> true`, renders calm bilingual `BindFailedBanner` (`relink` + `openCases`) only on repeated matched-case failures, and suppresses `<AskOptions>` on `blocked`/`legacy`. `trajectory-diagnose.ts` adds allowlisted/deduped `outside-case-read` (`T-035`) and `zh`-only Lead `tool-desc-language-drift` (`T-036`). `probes/eval/cases/` adds 3 high-risk slices (`26 -> 29`).
- 影响面: `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `probes/eval/fixtures.ts`, `probes/eval/cases/basis-incomplete-image-pdf-materials/case.json`, `probes/eval/cases/basis-conflicting-numbers-hard-constraint/case.json`, `probes/eval/cases/compact-restricted-rerun-iter2-basis/case.json`, `tests/contracts/README.md`, `tests/contracts/dsh-whole-client-reconnect.vitest.ts`, `tests/contracts/cockpit-first-screen.spec.ts`, `tests/fixtures/session/README.md`, `tests/fixtures/session/outside-case-read.known-bad.v4.jsonl`, `tests/fixtures/session/tool-desc-language-drift.known-bad.v4.jsonl`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/checks/eval/eval-self-check.test.ts`
- 验收面: L0, L1, L3
- 证据等级: deterministic test
- 失败类: stranded blank panel after transient WS drop / false error on blank intake / missed out-of-case read or `zh` tool description drift / unregressed high-risk eval stages
- 选层理由: whole-client reconnect vitest exercises the real DSH client store + WS transition; `trajectory-diagnose.spec.ts` exercises known-bad v4 logs; `probe:eval -- --self-check` validates slice determinism and hygiene without live API keys
- 台阶: 2
- 实际跑了什么: `BSIM_TEST_WORKERS=5 pnpm test:spec` (184/190 PASS, 1916/1937; fixed `cockpit-first-screen.spec.ts` + post-fix re-ran all 5 affected specs 5/5 59/59 PASS + 3 targeted post-fix specs `trajectory-diagnose`/`trajectory-interrupted`/`cockpit-async-interleaving` 3/3 26/26 PASS); `BSIM_TEST_WORKERS=5 pnpm test:e2e` (73/74 PASS, 688/691; `lifecycle.e2e.ts` re-run 1/1 7/7 PASS); `pnpm test:checks` (117/119 PASS, 1019/1021; fixed `multi-period-cashflow.spec.ts` `path.resolve` -> `at(...)` -> `portable-paths`/`fresh-start`/`multi-period-cashflow` 3/3 34/34 PASS); `pnpm test:client:whole` (6/7 PASS, 54/55; `dsh-whole-client-decision.vitest.ts` standalone 1/1 14/14 PASS); `pnpm probe:eval -- --self-check` (PASS 29/29, `evalSetSha=35397b67d007`); `pnpm dup` (0 clones across 345 files); `pnpm verify --strict-warnings` (32/32 PASS); independent `research` audit `subagent:fa98bb89-df75-4546-b86a-228a858788a0` (`VERDICT: APPROVED` after fixing `COMMAND_VALUE_FLAGS` and `useAutoBindCase` `bindRef` race)
- 证据坐标: `runtime/logs/i07-spec.log`, `runtime/logs/i07-e2e.log`, `runtime/logs/i07-checks.log`, `runtime/logs/i07-whole.log`, `runtime/logs/i07-eval.log`, `runtime/logs/i07-verify.log`
- 先红检查: confirmed RED in `wt-07-brief` (5/5 tests failing) and `wt-07-eval` (3/15 tests failing)
- 未执行的检查: `pnpm test:mutants` (CI owns mutants), `T-027` live recorded tool-call session (awaiting signed-in model), `T-023` human L4 walkthrough (human-owned)
- 删除项: 移除 `brief.tsx` 中 `bindAttemptsRef` 3 次失败后静默退出的死胡同分支，改由显式 `BindState` 状态机与可恢复横幅统一承载；`T-027` / `T-023` 边界保持诚实开放。

## Deviation Register

- none: scoped directly to Issue `07` (`change_count: 1`).
