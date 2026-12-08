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
- [x] 5.3 Full chain: `verify:fast` 27 gates, `test` 264 files / 2531 cases, `test:mutants` 61/61 KILLED, `test:client:whole` 41, `test:page` pass, lint/dup/typecheck pass; `test:coverage` host+client PASS after the approved instrument re-derivation (host branch 82.98%, floor 82; per-file ledger observed+2); Tier B report at `coverage-tier-b.md`.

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
- 实际跑了什么: 每一波均跑 `pnpm typecheck` PASS、`pnpm lint` 0 warnings、`pnpm dup` 0 clones、`pnpm verify:fast --strict-warnings` 27 gates PASS（`pack-artifact`/`pack-install` 按 fast 语义跳过）；收尾跑 `pnpm verify --strict-warnings` **29 gates PASS**、`pnpm test` **264 文件 / 2531 用例全绿**（`test:coverage` 同一批用例）、`pnpm test:mutants` **61/61 KILLED**、`pnpm test:client:whole` 41 用例 PASS、`pnpm test:page` 通过、`pnpm test:coverage` host+client 双 PASS（host 11008/11564 行、10202/12294 分支、1534/1599 函数；client 43 文件、floor 66）、`pnpm typecheck`/`lint`/`dup` PASS。子进程覆盖率桥有红先测试（真实 TS 子进程命中/未命中/分支行）；`tests/checks/test/coverage-scope.test.ts` 钉住仪器口径。提交钩子每波重跑 oxlint + `verify --skip-pack` PASS。
- 证据坐标: commits `d58bbd0a`（wave 1：`tools/build` + `tools/evidence`，`client.js` 字节级等价）、`09dd819e`（wave 2：`tools/release` ×7 + `tools/lib/json.ts`/`tools/lib/errors.ts`）、`755b0e30`（wave 3：`tools/backlog` + `tools/openspec` ×10，`Card.id` 与导出形状、共享 flag reader）、`1620c410`（wave 4：`tools/dev` ×4）、`3499584d`（wave 5：`probes/analyze` ×8 + `cli-io.ts`）、`509374b3`（wave 6：`probes/eval` + `probes/session` ×8）、`36a2138b`（wave 7：`probes/e2e` ×12 + `shared.ts`，`dom-replay` 保持单文件）、`7b5cebcf`（wave 8：子进程覆盖率桥 + `paths.ts` 去 `node:test`）、`61b06943`（wave 9：`tests/helpers` ×20 + fixture）、`e7ac9724`（wave 10：hitl/installation/entry/evidence ×14）、`b9a264b8`（wave 11：`tests/lib/run` ×20）、`b6911f3a`（wave 12：`tests/lib` 其余 ×53）、`e7d09d5e`（wave 13：`tests/cli` ×32）、`0f659482`（wave 14：退役双跑器 + 临时例外清零）、`6ae49bea`（CLI 固定端口测试串行化）、`4438a6af`（wave 14 记录）、`014da6b6`（wave 15：覆盖率仪器重推导）、`61f614da`（client 覆盖读取 Vitest 报告）；`checks/quality/mjs-legacy-baseline.json` 只摘除已迁移条目（0 放松）；`docs/reference/surface-redirects.md` 更新 7 行、删除 3 条无冻结引用的行。
覆盖仪器重推导（非静默放宽）：`0f659482` 退役 `node --test` 后，单 Vitest + 子进程 V8 仪器下 host 分支覆盖实测为 **10202/12294 = 82.98%**（校准跑 10203/12294 = 82.99%），故 `branchFloor` 由 85.5 改为 82，104 个 host 文件的 `maxUncovered` 按 observed + 2 行既有 allowance 重新生成，client 段（43 文件、66 底线）未动。独立审查（**reviewer: subagent:coverage-reviewer**）确认逐文件上限均不超过 observed + 2，82 底线仍保留约 0.98pp（约 121 个分支）的真实棘轮余量，且全量 264 文件 / 2531 用例下 `coverage: PASS (host, 104 file(s))`、`coverage: PASS (client, 43 file(s))` 均通过；该放宽在 `baseline-guard --base 4438a6af` 的 45 项上以 `BSIM_ALLOW_BASELINE_RELAX="user-approved instrument re-derivation; review coverage-reviewer"` 显式确认。
- 先红检查: 一次性全量改名实测 3967 个 `tsc` 错误 / 182 文件（本轮设计据此按波次拆分）；本轮起点工作区 `typecheck` 7 红（`market-index.test.ts` 读松类型 manifest），修复后转绿；surface 台账先因 3 条旧行指向 `.mjs` 目标而红，改指 `.ts` 并补 successor 命令后转绿。
- 未执行的检查: 无（`verify --strict-warnings` 29 gates、`test:coverage` host+client、`test:mutants`、`test:client:whole`、`test:page`、`test` 全量均已运行；Tier B 剩余未覆盖行见 `coverage-tier-b.md`）。

## Deviation Register

- The card's original step 3 asked to split `probes/e2e/dom-replay.ts` into three layers while migrating it. This change migrates it without restructuring: the split is a separate refactor with its own evidence, and bundling it would enlarge an already large wave. Recorded here rather than silently dropped.