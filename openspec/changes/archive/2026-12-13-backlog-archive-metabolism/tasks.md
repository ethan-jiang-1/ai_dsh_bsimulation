# Tasks

## 1. Slice 1 — Ledger schema, live link cleanup & 5 integrations

- [x] 1.1 Write red-first tests in `tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/escape-rate.test.ts`, and `tests/checks/gates/surface.test.ts` (ledger monotonic failure, `nextBugIdFloor`, `docs-links` pruned vs typo pointers, `escape-rate` bucket + rollup equivalence, `surface` `coveredRedirects`).
- [x] 1.2 Implement `tools/backlog/archive-ledger.ts` (schema v1, interval compression, 90d bucket folding, capacity stats, `backlogArchiveLedgerErrors`) and wire monotonic `nextBugId` in `tools/backlog/new.ts`.
- [x] 1.3 Clean 20 historical `_backlog/_archive/` prose-wall links in `_backlog/research/README.md` and stale retired `decisions.md` notes in `_backlog/_archive/README.md`.
- [x] 1.4 Integrate `_backlog/_archive/ledger.json` into `checks/gates/docs-links.ts`, `checks/gates/surface.ts`, `probes/analyze/escape-rate.ts`, `checks/gates/research.ts`, `checks/gates/openspec.ts` (validation + soft capacity warning `> 350` files / `> 120` bugs), and `probes/analyze/backlog.ts` (advisory `> 250` files).

## 2. Slice 2 — Deterministic GC CLI & L2 history probe

- [x] 2.1 Write red-first tests in `tests/checks/backlog/backlog-gc.test.ts` (`--dry-run`, live link/inline pointer guards, active card/change skip guards, uncommitted refusal, `--include-research` requirement, `--apply` idempotency, research cold summary) and `tests/checks/analyze/backlog-history.test.ts` (bug/issue/research Git restoration + missing ID + shallow-independent gates).
- [x] 2.2 Implement `tools/backlog/gc.ts` (`pnpm backlog:gc`) and `probes/analyze/backlog-history.ts` (`pnpm backlog:history`) and register both scripts in `package.json`.

## 3. Slice 3 — Initial pool-by-pool cutover, verification & docs sync

- [x] 3.1 Capture pre-GC `pnpm probe:escape-rate -- --json --now 2026-12-13`, execute `pnpm backlog:gc --apply` pool-by-pool (`bugs` -> `issues` -> `research --include-research`), assert exact zero-diff on `escape-rate`, verify `git ls-files _backlog/_archive` <= 250 files, and confirm second GC run is idempotent 0-op.
- [x] 3.2 Update `_backlog/AGENTS.md` (<= 55 non-empty lines), `_backlog/_archive/AGENTS.md`, `_backlog/README.md`, `_backlog/bugs/README.md`, `tools/README.md`, `probes/README.md`, `probes/analyze/README.md`, `tests/checks/README.md`, `openspec/triggers.md` (`T-033`), and `openspec/changes/archive/STATUS.md` process-only row for closeout.
- [x] 3.3 Run `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:docs`, `pnpm test:spec`, `pnpm lint`, `pnpm typecheck`, `pnpm openspec:check`, and independent adversarial subagent review before `pnpm openspec:archive`.

## 4. Sighting

- [x] 4.1 Real entry: `pnpm backlog:gc --dry-run` reports bounded steady state (`<= 250` files); `pnpm backlog:history BUG-001` restores full text from `epochs[0].parentSha`; `pnpm probe:escape-rate` matches pre-GC baseline exactly.
- [x] 4.2 Falsifier: Decreasing `watermark.nextBugIdFloor` in `_backlog/_archive/ledger.json` makes `pnpm openspec:check` fail (`tests/checks/backlog/backlog-gc.test.ts`); citing a bogus `_backlog/_archive/issues/2099-01-01-<typo>.md` in an archived card fails `docs-links`; dropping `coveredRedirects` triggers `surface` warnings.

## Delivery Record

- 外部行为: `_backlog/_archive/` now keeps a bounded L0 hot window (`bugs <= 60`, `issues <= 32`, `research <= 37` threads; `242` tracked files total), while `_backlog/_archive/ledger.json` (24 lines, 9.8 KB) seals monotonic `nextBugIdFloor`, `coveredRedirects`, and parent-SHA `epochs[]` (deriving `prunedIds` in memory), and `_backlog/_archive/escape-stats.json` (33 lines, 18.7 KB) isolates `escape-rate` buckets. `_backlog/_archive/AGENTS.md` documents local rules, `pnpm backlog:gc` compacts via `git rm` with fail-closed guards (steady-state `--dry-run` `pruned=0`), and `pnpm backlog:history <id> [--pool bugs|issues|research]` restores pruned entries from Git history.
- 影响面: `tools/backlog/archive-ledger.ts`, `tools/backlog/gc.ts`, `tools/backlog/new.ts`, `tools/lib/cli-flags.ts`, `probes/analyze/backlog-history.ts`, `probes/analyze/escape-rate.ts`, `probes/analyze/backlog.ts`, `probes/analyze/README.md`, `probes/README.md`, `tools/README.md`, `checks/gates/docs-links.ts`, `checks/gates/surface.ts`, `checks/gates/research.ts`, `checks/gates/openspec.ts`, `_backlog/_archive/AGENTS.md`, `_backlog/_archive/README.md`, `_backlog/_archive/research/README.md`, `_backlog/_archive/ledger.json`, `_backlog/_archive/escape-stats.json`, `_backlog/AGENTS.md`, `_backlog/README.md`, `_backlog/bugs/README.md`, `_backlog/research/README.md`, `_backlog/issues/2026-12-13-backlog-archive-metabolism.md`, `docs/engineering/repo-hygiene.md`, `openspec/triggers.md`, `package.json`, `tests/checks/README.md`, `tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/backlog-history.test.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/gates/surface.test.ts`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: archive watermark regression / escape metric drift / dangling live pointer / surface strict-warning false positive / research index mismatch / colliding stem ambiguity
- 选层理由: Pure ledger, AST/regex, and temp-git invariants are directly exercised in `tests/checks/` (`checks` lane) without host spawn overhead, supplemented by live pool GC + byte-for-byte `escape-rate` comparison on real repo history.
- 台阶: n/a
- 实际跑了什么: Pool-by-pool real GC (`bugs` 650, `issues` 117, `research` 45 pruned across 4 epochs; `_backlog/_archive/` 1,141 -> 242 tracked files; `ledger.json` 24 lines / 9,831 B; `escape-stats.json` 33 lines / 18,709 B); byte-for-byte `assert.deepStrictEqual` on `probe:escape-rate -- --json` and `--families --json`; steady-state `pnpm backlog:gc --pool all --include-research --now 2026-12-13 --dry-run` and `pnpm backlog:gc --dry-run` both report `pruned=0`; `pnpm backlog:history` verified on `BUG-001`, colliding stem `2026-10-29-bizsim-product-journey` (`--pool issues` & `--pool research --list`), and trailing-slash path hints; `pnpm openspec:check` PASS; `pnpm verify --strict-warnings` 31/31 gates PASS; `pnpm test:checks` 99 files / 819 cases PASS; `pnpm test:docs` 140/140 PASS; `pnpm test:spec` 138 files / 1392 cases PASS; `pnpm lint` PASS; `pnpm typecheck` PASS; independent adversarial closeout review `subagent:ed280890-15fe-4c8f-94c4-66a0ef82451f` PASS.
- 证据坐标: `tests/checks/backlog/backlog-gc.test.ts`, `tests/checks/analyze/backlog-history.test.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/gates/surface.test.ts`, `_backlog/_archive/ledger.json`, `_backlog/_archive/escape-stats.json`.
- 先红检查: `npx vitest run tests/checks/analyze/escape-rate.test.ts tests/checks/gates/surface.test.ts` initially RED before Slice 1 implementation; `tests/checks/backlog/backlog-gc.test.ts` and `tests/checks/analyze/backlog-history.test.ts` verify negative/falsifier branches (watermark regression, ledger/stats deletion bypass, bogus typo IDs, colliding stems, `..` traversal, gitignored local artifact skip, dirty file refusal).
- 未执行的检查: Release tarball / L2-L4 host GUI runtime flows (no `packages/bizsim-pack/` runtime code changed).

## Deviation Register

- consumer-split progressive disclosure: Split `_backlog/_archive/escape-stats.json` out of `_backlog/_archive/ledger.json`, derived `prunedIds` in memory from `epochs[]`, stored slug-only `research` arrays in `epochs[]`, and added `_backlog/_archive/AGENTS.md` to shrink `ledger.json` from 1,917 lines / 58.2 KB to 24 lines / 9.8 KB without duplication.
- group-level surfaces: Kept `docs/engineering/surfaces.md` unchanged because its directory table is intentionally group-level (`tools/backlog/` = `act`, `probes/analyze/` = `show`); per-entry docs updated in `tools/README.md`, `probes/README.md`, and `probes/analyze/README.md`.
