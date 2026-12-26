# Tasks

## 1. Review binding + structured packet

- [x] 1.1 Permanent tests for review expiry, cutoff grandfather, isolated scope, no CI/no-cache bypass, and Attention/Dropped rendering in `tests/checks/openspec/closeout.test.ts`
- [x] 1.2 Implement `review-binding.json` capture, `reviewBindingErrors`, and derived packet sections; extract `tools/openspec/review-binding.ts` and enforce it from `closeout()` (shared by `--apply` and `openspec:archive`)
- [x] 1.3 Update the review flow docs in `docs/engineering/dev-loop.md`

## 2. Page-evidence UI digest

- [x] 2.1 Tests for UI digest scope (docs don't move it, client-imported shared TS does), mismatch, legacy v2 grandfather, in `tests/checks/release/page-evidence.test.ts` and `handoff.test.ts`
- [x] 2.2 Implement `computePageUiDigest` from the client tree plus `tsconfig.client.json` include (shared TS), v3 `source.uiDigest`, probe write and checker/handoff wiring
- [x] 2.3 Update `docs/distribution/release.md`, `docs/engineering/evaluation.md`

## 3. Receipt-bound closeout lane evidence

- [x] 3.1 Rewrite the lane-evidence test to create a temp git repo, record receipts and prove prose alone no longer passes
- [x] 3.2 Replace tasks.md prose matching with codeDigest receipt lookup in `checks/gates/openspec.ts`; keep CI/no-cache bypass and non-shipped exemption
- [x] 3.3 Update `docs/engineering/testing.md`

## 4. Mechanical research archive

- [x] 4.1 Fixture test: dry-run, `git mv`, banner, both indexes, link repair, idempotent rerun, unknown/ambiguous slug, invalid calendar date, failed git mv leaves the live thread untouched (`tests/checks/backlog/research-archive.test.ts`)
- [x] 4.2 Add `tools/backlog/research-archive.ts` and the `research:archive` package script
- [x] 4.3 Document the command in `_backlog/research/README.md` and the dev-loop command list

## 5. Sighting

- [x] 5.1 Real seam seen through tests: `applyCloseout` and `closeout()` reject a stale/missing `review-binding.json` (even with `--no-cache`/CI); `renderReviewPacket` prints Attention/Dropped; `pageEvidenceProblems` rejects a changed UI digest (incl. shared TS); `closeoutLaneEvidenceErrors` resolves a receipt; `archiveResearch` moves a fixture thread
- [x] 5.2 Falsifier applied and reverted: remove the digest comparison / receipt lookup -> the named test goes red; restore it

## 6. Review remediation (round 2)

- [x] 6.1 Remove the cache-bypass escape from review binding; fail closed when a record exists but the current digest is uncomputable; share enforcement through `review-binding.ts` + `closeout()`
- [x] 6.2 Require a binding for changes created on/after 2026-12-27; keep older changes grandfathered
- [x] 6.3 Derive the UI digest file set from the client tree + `tsconfig.client.json` include (adds shared TS); test a shared edit changes the digest
- [x] 6.4 `research:archive` date validation and git-mv-before-write

## Delivery Record

- 外部行为: review-packet 写 `review-binding.json`；`--apply` 与 `openspec:archive` 的共享 closeout 路径在评审后改 code 时报 `review expired`（CI/no-cache 不豁免；created ≥ 2026-12-27 的新 change 缺 binding 报错）；packet 增结构化 `Attention`/`Dropped`；page evidence 绑 client UI digest（含 tsconfig include 的 shared TS，docs/archive 提交不失效，v2 仍读）；closeout lane 证据改读 `codeDigest` receipt；新增 `pnpm research:archive <slug>` 机械归档
- 影响面: `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `checks/release/handoff.ts`, `tools/dev/closeout-receipt.ts`, `tools/openspec/closeout.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/review-binding.ts`, `tools/release/handoff.ts`, `probes/e2e/dsh-page.ts`, `tools/backlog/research-archive.ts`, `package.json`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `docs/engineering/evaluation.md`, `docs/distribution/release.md`, `_backlog/AGENTS.md`, `_backlog/research/README.md`, `openspec/AGENTS.md`, `tests/checks/README.md`, `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/backlog/research-archive.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: tooling drift — 评审、页面证据或 closeout lane 可指向过期的 code；研究归档可漂移
- 选层理由: `tests/checks/**/*.test.ts` 直接跑真实的 digest、receipt、git mv 与 gate helper；更便宜的 lint/doc 检查看不到 codeDigest 失配
- 台阶: n/a
- 实际跑了什么: `pnpm vitest run --config vitest.config.ts tests/checks/openspec/closeout.test.ts tests/checks/openspec/archive-change.test.ts tests/checks/release/page-evidence.test.ts tests/checks/release/handoff.test.ts tests/checks/dev/closeout-receipt.test.ts tests/checks/backlog/research-archive.test.ts` PASS (72 tests); `pnpm openspec:check` PASS; `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm verify:fast` PASS; `pnpm test:checks` PASS; `pnpm test:docs` PASS
- 证据坐标: `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/backlog/research-archive.test.ts`, `runtime/logs/closeout-review-binding-r2-verify-fast-2.log`, `runtime/logs/closeout-review-binding-r2-test-checks.log`, `runtime/logs/closeout-review-binding-r2-test-docs.log`
- 先红检查: Round 1 (each reverted after red): review digest compare -> `review binding expires...` red; UI digest compare -> `a changed client UI digest expires...` red; receipt lookup -> lane-evidence test red; link rewrite -> `research:archive moves the thread...` red. Round 2 (each reverted after red): shared closeout() check removed -> `closeout() enforces the review binding...` red; cutoff rule forced false -> `a change created on/after the cutoff...` red; fail-open !current -> uncomputable-digest assertion red; tsconfig/shared dropped from UI digest -> shared-TS digest test red; re-adding a --no-cache skip -> no-cache assertion red
- 未执行的检查: `pnpm verify` (full pack-install matrix), `pnpm test`, `test:spec`, `test:e2e`, `test:entry`, `test:client:whole`, `test:page`, `test:coverage`, `test:mutants` — repo-side tooling only, no shipped pack source moved
- 删除项: 删除 `closeoutLaneEvidenceErrors` 的 `tasks.md` 散文正则与 `CLOSEOUT_NEGATION`/`positiveClauseMentions` helper，换成按当前 `codeDigest` 读 receipt 的证据校验
- 归属文件: `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `checks/release/handoff.ts`, `tools/dev/closeout-receipt.ts`, `tools/openspec/closeout.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/review-binding.ts`, `tools/release/handoff.ts`, `probes/e2e/dsh-page.ts`, `tools/backlog/research-archive.ts`, `package.json`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `docs/engineering/evaluation.md`, `docs/distribution/release.md`, `_backlog/AGENTS.md`, `_backlog/research/README.md`, `openspec/AGENTS.md`, `tests/checks/README.md`, `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/backlog/research-archive.test.ts`

## Deviation Register

- none: scoped strictly to `closeout-review-binding` (issue change 1/4); no product spec or shipped-pack source touched
