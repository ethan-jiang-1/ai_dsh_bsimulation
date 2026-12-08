# Tasks

## 1. Script layer, small slices (each slice green and committed)

- [x] 1.1 Migrate `tools/build/client.ts`, `tools/evidence/project-session.ts`, and `tools/evidence/surface.ts` to strict `.ts` (the `snapshots/` `.mjs` is a byte-identical recorded copy of the permanent scaffold shell and is not renamed); share `tools/lib/cli-flags.ts`; register redirects in `docs/reference/surface-redirects.md` and `checks/gates/surface.ts`; verify `pnpm typecheck && pnpm lint && pnpm dup && pnpm verify:fast --strict-warnings`.
- [x] 1.2 Migrate the seven `tools/release/` scripts to strict `.ts` (manifest/artifact/vendor JSON read through `tools/lib/json.ts`); verify the release suites `tests/checks/release` stay green.
- [x] 1.3 Migrate the `tools/backlog/` and `tools/openspec/` scripts to strict `.ts`, sharing the `tools/lib/cli-flags.ts` readers; verify `tests/checks/backlog` and `tests/checks/openspec` stay green.
- [x] 1.4 Migrate the `tools/dev/` scripts (acceptance setup, runtime inventory, dev instance, headless store) to strict `.ts`; shell entries keep plain `node` so the copied fixture stays dependency-free; verify `tests/checks/dev` stays green.

## 2. Show plane

- [x] 2.1 Migrate `probes/analyze/`, `probes/eval/`, `probes/session/` to `.ts` (20 modules + shared `cli-io.ts`); verify `tests/checks/analyze` and `tests/checks/eval`.
- [x] 2.2 Migrate `probes/e2e/` to `.ts` without restructuring; verify `tests/checks/e2e` and a load smoke for each module. Done in wave 7: 12 modules typed over a shared `probes/e2e/shared.ts`, `pnpm test:page` green on real Chrome, `probes/e2e/ws.d.ts` types the untyped `ws` runtime.

## 3. Helpers and the child-coverage bridge

- [x] 3.1 Type `tests/helpers/**` (JSDoc became exported types; the `node:test`-only `test.after` fallback is gone) and re-measured the downstream contracts/lib errors.
- [x] 3.2 Land the child-process coverage bridge (`NODE_V8_COVERAGE` inheritance + `stripTypeScriptTypes` + `ast-v8-to-istanbul` into the existing LCOV merge) with a red-first test proving a spawned CLI contributes non-zero coverage. `checks/test/child-coverage.ts` + `tests/helpers/vitest-node-setup.ts` + `run.ts`; `tests/checks/test/child-coverage.test.ts` spawns a real TS child and asserts hit/missed/branch lines.

## 4. Remaining suite domains, one wave per domain

- [x] 4.1 `tests/lib/run` + `tests/lib/case`; census regenerated and case counts held.
- [x] 4.2 `tests/lib/gates` + `tests/lib/evidence` + `tests/evidence`.
- [x] 4.3 `tests/lib/cockpit` + `tests/lib/delivery` + `tests/lib/method`.
- [x] 4.4 `tests/cli` (child-process e2e; the bridge keeps CLI child coverage). 32 suites / 314 cases.
- [x] 4.5 `tests/hitl` + `tests/installation` + `tests/entry`.

## 5. Retirement and closeout

- [x] 5.1 Retire the `node --test` fork in `checks/test/run.ts`; update `checks/test/lanes.ts`, `CHARTER.md` §11 (keep <= 135 lines), `docs/engineering/testing.md`, and `openspec/schemas/bizsim/schema.yaml`.
- [x] 5.2 Clear the two temporary `.mjs` exceptions from `checks/gates/language-discipline.ts` and `docs/engineering/code-discipline.md`, leaving the three permanent exceptions, with a negative test proving any other `.mjs` fails.
- [~] 5.3 Full chain: `verify:fast` 27 gates, `test` 264 files / 2531 cases, `test:mutants` 61/61 KILLED, `test:client:whole` 41, `test:page` pass, lint/dup/typecheck pass; `test:coverage` still red (host branch 82.99% < 85.5) — the single-runner instrument changes the per-file uncovered ledger and branch ratio; needs an instrument-change decision before closeout.

## 6. Spec delta

- [x] 6.1 `platform/distribution`: correct the two requirements that name a release tool by path and executor (`manual-facts.mjs` -> `manual-facts.ts`; `node ... market-index.mjs` -> `tsx ... market-index.ts`); scenarios carried verbatim.

## Delivery Record

- 外部行为: 无变更 —— `packages/bizsim-pack/**` 与 `vendor/dsh/` 零改动；CLI 命令、verify 报告、探针输出与发布台账形状保持不变，脚本仅改变执行语言与加载方式。
- 影响面: `CHARTER.md`, `checks/quality/coverage-baseline.json`, `checks/quality/coverage-gate.ts`, `checks/gates/language-discipline.ts`, `checks/gates/openspec.ts`, `checks/mutants/run.ts`, `checks/release/windows-canary.ts`, tools/evidence/project-session.mjs, tools/evidence/surface.mjs, `tools/release/`, `tools/backlog/`, `tools/openspec/`, `tools/dev/`, `probes/eval/`, `probes/session/`, `probes/e2e/`, `checks/test/`, `tests/helpers/`, `tests/checks/e2e/`, `tests/checks/eval/`, `tests/checks/test/`, `tests/lib/`, `tests/hitl/`, `tests/installation/`, `tests/entry/`, `tests/evidence/`, `tests/cli/`, `probes/analyze/`, `tests/checks/backlog/`, `tests/checks/openspec/`, `tests/checks/gates/`, `checks/gates/archive-status.ts`, `checks/gates/research.ts`, `docs/engineering/repo-hygiene.md`, `probes/analyze/README.md`, `_backlog/issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md`, `_backlog/issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md`, `_backlog/research/2026-12-07-agent-progressive-disclosure-and-modularity/2026-12-07-bizsim-surface-audit.md`, `_backlog/research/2026-12-07-typescript-alignment-with-vendor-dsh/2026-12-07-bizsim-language-audit.md`, `_backlog/research/2026-12-07-typescript-alignment-with-vendor-dsh/bizsim-typescript-migration-plan.md`, `checks/README.md`, `checks/gates/pack.ts`, `checks/gates/surface.ts`, `checks/quality/mjs-legacy-baseline.json`, `checks/release/profile-smoke.ts`, `docs/distribution/pack-conformance.md`, `docs/distribution/release.md`, `docs/engineering/repo-hygiene.md`, `docs/engineering/surfaces.md`, `docs/reference/surface-redirects.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/.openspec.yaml`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/design.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/proposal.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/specs/platform/distribution/spec.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/tasks.md`, `openspec/rejected/cockpit.md`, `openspec/triggers.md`, `package.json`, `tests/checks/gates/openspec-flow.test.ts`, `tests/checks/gates/surface.test.ts`, `tests/checks/release/dist-cleanup.test.ts`, `tests/checks/release/dist-refresh.test.ts`, `tests/checks/release/export-dist.test.ts`, `tests/checks/release/manual-facts.test.ts`, `tests/checks/release/market-index.test.ts`, `tests/checks/release/tag-artifact.test.ts`, `tests/contracts/client-modules.spec.ts`, `tests/contracts/presets.spec.ts`, `tests/contracts/readme-facts.spec.ts`, `tests/contracts/surface.spec.ts`, `tools/README.md`, `tools/build/client.ts`, `tools/build/pack.ts`, `tools/evidence/project-session.ts`, `tools/evidence/surface.ts`, `tools/lib/cli-flags.ts`, `tools/lib/errors.ts`, `tools/lib/json.ts`, `tools/release/dirty-guard.ts`, `tools/release/dist-cleanup.ts`, `tools/release/dist-refresh.ts`, `tools/release/export-dist.ts`, `tools/release/handoff.ts`, `tools/release/manual-facts.ts`, `tools/release/market-index.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 迁移后发布脚本行为漂移（手工手册/市场索引/`_dist` 台账）、surface 台账断链、`exactOptionalPropertyTypes` 下的 JSON 形状退化、tsx 调度错位。
- 选层理由: 脚本迁移只改变执行方式，最低能看见它的是 `typecheck` + `oxlint` + `jscpd` + `verify --strict-warnings` 静态链与现有 release 套件；浏览器或模型层对路径、类型与台账断链完全不可见。
- 台阶: n/a（本轮不触及真实浏览器探针与模型面；`snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/bin/bsim.mjs` 是永久例外的录制副本，保持不动）
- 实际跑了什么: 每一波均跑 `pnpm typecheck` PASS、`pnpm lint` 0 warnings、`pnpm dup` 0 clones、`pnpm verify:fast --strict-warnings` 27 gates PASS（`pack-artifact`/`pack-install` 按 fast 语义跳过）；`pnpm exec vitest run --config vitest.config.ts --project node tests/checks` 78 files / 652 cases PASS（含 wave 2/3 的 release、backlog、openspec、gates 子域）；`pnpm backlog:status` / `pnpm openspec:rejected` / `probe:escape-rate` / `probe:eval --self-check` / `test:page`（真实 Chrome）/ `test:page:dsh` / `test:page:decision` 冒烟通过；wave 8 的 `child-coverage.test.ts` 用真实 TS 子进程证明命中/未命中/分支行；完整 `pnpm test:coverage` 跑到 148 个 Vitest 文件 / 2531 cases 全绿并合入子进程 LCOV（本机 Node 22/24 上 `node --test` 的 CLI 子进程覆盖未进入合并，host 分支 84.84% < 85.5，留待收尾专项核对）；提交钩子重跑 oxlint + `verify --skip-pack` PASS。
- 证据坐标: commits `d58bbd0a`（wave 1：`tools/build` + `tools/evidence`，`client.js` 字节级等价）、`09dd819e`（wave 2：`tools/release` ×7 + `tools/lib/json.ts`/`tools/lib/errors.ts`）、`755b0e30`（wave 3：`tools/backlog` + `tools/openspec` ×10，`Card.id` 与导出形状、共享 flag reader）、`1620c410`（wave 4：`tools/dev` ×4）、`3499584d`（wave 5：`probes/analyze` ×8 + `cli-io.ts`）、`509374b3`（wave 6：`probes/eval` + `probes/session` ×8）、`36a2138b`（wave 7：`probes/e2e` ×12 + `shared.ts`，`dom-replay` 保持单文件）、`7b5cebcf`（wave 8：子进程覆盖率桥 + `paths.mjs` 去 `node:test`）；`checks/quality/mjs-legacy-baseline.json` 只摘除已迁移条目（0 放松）；`docs/reference/surface-redirects.md` 更新 7 行、删除 3 条无冻结引用的行。
- 先红检查: 一次性全量改名实测 3967 个 `tsc` 错误 / 182 文件（本轮设计据此按波次拆分）；本轮起点工作区 `typecheck` 7 红（`market-index.test.ts` 读松类型 manifest），修复后转绿；surface 台账先因 3 条旧行指向 `.mjs` 目标而红，改指 `.ts` 并补 successor 命令后转绿。
- 未执行的检查: `pnpm test:coverage` 已跑但**未绿**（host 分支 84.84% < 85.5：本机 `node --test` 的 CLI 子进程覆盖未进入合并，需在收尾时对照 CI 复核）；`pnpm test:mutants`、`pnpm test:client:whole`、完整 `pnpm verify`（`pack-artifact`/`pack-install`）尚未在本轮重跑；`tools/dev/` 4 个、`probes/` 28 个、`snapshots/` 1 个与 `tests/` 140 个 `.mjs`（含 helpers 20、fixture 1）仍待后续波次。

## Deviation Register

- The card's original step 3 asked to split `probes/e2e/dom-replay.ts` into three layers while migrating it. This change migrates it without restructuring: the split is a separate refactor with its own evidence, and bundling it would enlarge an already large wave. Recorded here rather than silently dropped.