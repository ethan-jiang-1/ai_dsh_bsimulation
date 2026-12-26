# Tasks

## 1. Review binding + structured packet

- [x] 1.1 Permanent tests for review expiry / grandfather / isolated / CI-no-cache and Attention/Dropped rendering in `tests/checks/openspec/closeout.test.ts`
- [x] 1.2 Implement `review-binding.json` capture, `reviewBindingErrors`, and derived packet sections in `tools/openspec/closeout.ts`
- [x] 1.3 Update the review flow docs in `docs/engineering/dev-loop.md`

## 2. Page-evidence UI digest

- [x] 2.1 Tests for UI digest scope (docs don't move it), mismatch, legacy v2 grandfather, in `tests/checks/release/page-evidence.test.ts` and `handoff.test.ts`
- [x] 2.2 Implement `computePageUiDigest`, v3 `source.uiDigest`, probe write and checker/handoff wiring
- [x] 2.3 Update `docs/distribution/release.md`, `docs/engineering/evaluation.md`

## 3. Receipt-bound closeout lane evidence

- [x] 3.1 Rewrite the lane-evidence test to create a temp git repo, record receipts and prove prose alone no longer passes
- [x] 3.2 Replace tasks.md prose matching with codeDigest receipt lookup in `checks/gates/openspec.ts`; keep CI/no-cache bypass and non-shipped exemption
- [x] 3.3 Update `docs/engineering/testing.md`

## 4. Mechanical research archive

- [x] 4.1 Fixture test: dry-run, `git mv`, banner, both indexes, link repair, idempotent rerun, unknown/ambiguous slug (`tests/checks/backlog/research-archive.test.ts`)
- [x] 4.2 Add `tools/backlog/research-archive.ts` and the `research:archive` package script
- [x] 4.3 Document the command in `_backlog/research/README.md` and the dev-loop command list

## 5. Sighting

- [x] 5.1 Real seam seen through tests: `applyCloseout` rejects a stale `review-binding.json`; `renderReviewPacket` prints Attention/Dropped; `pageEvidenceProblems` rejects a changed UI digest; `closeoutLaneEvidenceErrors` resolves a receipt; `archiveResearch` moves a fixture thread
- [x] 5.2 Falsifier applied and reverted: remove the digest comparison / receipt lookup -> the named test goes red; restore it

## Delivery Record

- 外部行为: review-packet 写 `review-binding.json` 并在评审后改 code 的 `--apply` 报 `review expired`；packet 增结构化 `Attention`/`Dropped`；page evidence 改绑 UI-only digest（docs/archive 提交不失效，v2 仍读）；closeout lane 证据改读 `codeDigest` receipt；新增 `pnpm research:archive <slug>` 机械归档
- 影响面: `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `checks/release/handoff.ts`, `tools/dev/closeout-receipt.ts`, `tools/openspec/closeout.ts`, `tools/release/handoff.ts`, `probes/e2e/dsh-page.ts`, `tools/backlog/research-archive.ts`, `package.json`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `docs/engineering/evaluation.md`, `docs/distribution/release.md`, `_backlog/AGENTS.md`, `_backlog/research/README.md`, `openspec/AGENTS.md`, `tests/checks/README.md`, `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/backlog/research-archive.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: tooling drift — 评审、页面证据或 closeout lane 可指向过期的 code；研究归档可漂移
- 选层理由: `tests/checks/**/*.test.ts` 直接跑真实的 digest、receipt、git mv 与 gate helper；更便宜的 lint/doc 检查看不到 codeDigest 失配
- 台阶: n/a
- 实际跑了什么: `pnpm vitest run --config vitest.config.ts tests/checks/openspec/closeout.test.ts tests/checks/openspec/archive-change.test.ts tests/checks/release/page-evidence.test.ts tests/checks/release/handoff.test.ts tests/checks/dev/closeout-receipt.test.ts tests/checks/backlog/research-archive.test.ts` PASS (72 tests); `pnpm openspec:check` PASS; `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm verify:fast` PASS; `pnpm test:checks` PASS; `pnpm test:docs` PASS
- 证据坐标: `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/backlog/research-archive.test.ts`, `runtime/logs/closeout-review-binding-verify-fast-4.log`, `runtime/logs/closeout-review-binding-test-checks-3.log`, `runtime/logs/closeout-review-binding-test-docs-2.log`
- 先红检查: Temporary fault injections (each reverted after seeing red): severing the review digest compare made `review binding expires when code changes after the packet...` red; severing the UI digest compare made `a changed client UI digest expires the record...` red; removing the receipt lookup made the lane-evidence test red; severing link rewrite made `research:archive moves the thread...` red
- 未执行的检查: `pnpm verify` (full pack-install matrix), `pnpm test`, `test:spec`, `test:e2e`, `test:entry`, `test:client:whole`, `test:page`, `test:coverage`, `test:mutants` — repo-side tooling only, no shipped pack source moved
- 删除项: 删除 `closeoutLaneEvidenceErrors` 的 `tasks.md` 散文正则与 `CLOSEOUT_NEGATION`/`positiveClauseMentions` helper，换成按当前 `codeDigest` 读 receipt 的证据校验
- 归属文件: `checks/gates/openspec.ts`, `checks/release/page-evidence.ts`, `checks/release/handoff.ts`, `tools/dev/closeout-receipt.ts`, `tools/openspec/closeout.ts`, `tools/release/handoff.ts`, `probes/e2e/dsh-page.ts`, `tools/backlog/research-archive.ts`, `package.json`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `docs/engineering/evaluation.md`, `docs/distribution/release.md`, `_backlog/AGENTS.md`, `_backlog/research/README.md`, `openspec/AGENTS.md`, `tests/checks/README.md`, `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/release/page-evidence.test.ts`, `tests/checks/release/handoff.test.ts`, `tests/checks/backlog/research-archive.test.ts`

## Deviation Register

- none: scoped strictly to `closeout-review-binding` (issue change 1/4); no product spec or shipped-pack source touched
