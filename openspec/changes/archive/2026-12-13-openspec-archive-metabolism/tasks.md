# Tasks

## 1. Slice 1 — Ledger schema, STATUS.md slimming & 6-point decoupling

- [x] 1.1 Write red-first tests in `tests/checks/openspec/openspec-gc.test.ts`, `tests/checks/openspec/status-audit.test.ts`, `tests/checks/openspec/archive-index.test.ts`, and `tests/checks/gates/surface.test.ts` (ledger schema, symlink/bucket refusal, `HEAD` deletion & monotonicity guards, `removedRequirementErrors` parity, `resolveChange` / `changeFacts` fallback, `#2277` collision refusal, slim `STATUS.md`, `INDEX.md` `## Sealed epochs`, and `surface` `coveredRedirects`).
- [x] 1.2 Implement `tools/openspec/archive-ledger.ts` and slim `openspec/changes/archive/STATUS.md` (`126 KiB -> 9.2 KiB`) plus `checks/gates/archive-status.ts`.
- [x] 1.3 Decouple `checks/gates/lib.ts` (`resolveChange`), `tools/backlog/card.ts` (`extractChangeDirFacts` + `changeFacts`), `checks/gates/openspec.ts` (`removedRequirementErrors`, ledger check, `> 100` dir capacity warning), `tools/openspec/archive-index.ts`, `checks/gates/surface.ts`, `tools/openspec/new-change.ts` & `tools/openspec/archive-change.ts` (`#2277` collision check), and `openspec/methods/bug-fix.md`.

## 2. Slice 2 — Fail-closed GC CLI & L2 history lookup

- [x] 2.1 Write red-first tests in `tests/checks/openspec/openspec-gc.test.ts` (`--dry-run`, all 5 fail-closed guards, chunked `git rm -r`, symlink/subdir check, `--apply` idempotency, `--release-tag`) and `tests/checks/analyze/openspec-history.test.ts` (active/hot/Git resolution, stem & dated lookup, `--list`, `--file`, `..` traversal refusal, exit codes `0`/`1`/`2`).
- [x] 2.2 Implement `tools/openspec/gc.ts` (`pnpm openspec:gc`) and `probes/analyze/openspec-history.ts` (`pnpm openspec:history`), register scripts in `package.json`, and update `tools/README.md`, `probes/analyze/README.md`, and `tests/checks/README.md`.

## 3. Slice 3 — Live cutover, docs sync, upstream CLI checks & closeout

- [x] 3.1 Run `pnpm openspec:gc --dry-run` and `--apply --keep 49 --now 2026-12-13`, verify `STATUS.md <= 15 KiB`, `INDEX.md <= 30 KiB`, idempotent repeat `--dry-run`, and spot-check `pnpm openspec:history` on load-bearing and v1 entries.
- [x] 3.2 Sync `openspec/config.yaml` (<= 400 B `[外置]` context + double-quoted `#1984` guidance), `openspec/AGENTS.md` (<= 60 non-empty lines), `openspec/changes/archive/README.md`, `docs/engineering/surfaces.md`, and `openspec/triggers.md` (`T-033` resolved).
- [x] 3.3 Run `openspec validate --all --strict`, `openspec validate --archived`, `openspec list --archived --json`, `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:docs`, `pnpm test:spec`, `pnpm lint`, `pnpm typecheck`, `pnpm dup`, and independent adversarial subagent review before `pnpm openspec:archive`.

## 4. Sighting

- [x] 4.1 Real entry: `openspec/changes/archive/` is bounded (`49` pre-archive / `50` post-archive directories) while `openspec validate --archived` (`49 passed, 0 failed`) and `openspec list --archived --json` (`49` real change objects) pass cleanly and `pnpm openspec:history` restores `2026-10-28-publish-evidence-authority` and `2026-10-22-run-record-and-index` from `epochs[0].parentSha` (`471351e8`).
- [x] 4.2 Falsifier: Deleting or shrinking `ledger.json` makes `pnpm openspec:check` fail (`tests/checks/openspec/openspec-gc.test.ts`); resurrecting a retired requirement in main specs fails `removedRequirementErrors`; creating or archiving a colliding stem fails `#2277` guards.

## Delivery Record

- 外部行为: `openspec/changes/archive/` stays a real non-symlink directory bounded to the newest ~50 changes (`<= 300` tracked files), `STATUS.md` drops from `126 KiB` to `9.2 KiB` without `## Process-only archive`, `INDEX.md` shrinks from `167 KiB` to `17 KiB` with generated `## Sealed epochs`, and `openspec/changes/archive/ledger.json` seals `epochs[]` (`parentSha`), normalized `retiredRequirements`, `coveredRedirects`, and `prunedChanges` while `pnpm openspec:gc` and `pnpm openspec:history` operate cleanly and upstream `openspec validate --archived` & `openspec list --archived --json` ignore top-level files.
- 影响面: `tools/openspec/archive-ledger.ts`, `tools/openspec/gc.ts`, `tools/openspec/archive-index.ts`, `tools/openspec/new-change.ts`, `tools/openspec/archive-change.ts`, `tools/backlog/card.ts`, `tools/README.md`, `probes/analyze/openspec-history.ts`, `probes/analyze/README.md`, `checks/gates/archive-status.ts`, `checks/gates/lib.ts`, `checks/gates/openspec.ts`, `checks/gates/surface.ts`, `openspec/AGENTS.md`, `openspec/config.yaml`, `openspec/triggers.md`, `openspec/methods/bug-fix.md`, `openspec/methods/issues-to-openspec.md`, `openspec/changes/archive/README.md`, `openspec/changes/archive/STATUS.md`, `openspec/changes/archive/INDEX.md`, `openspec/changes/archive/ledger.json`, `docs/engineering/dev-loop.md`, `docs/engineering/surfaces.md`, `package.json`, `tests/checks/README.md`, `tests/checks/openspec/openspec-gc.test.ts`, `tests/checks/openspec/status-audit.test.ts`, `tests/checks/openspec/archive-index.test.ts`, `tests/checks/analyze/openspec-history.test.ts`, `tests/checks/gates/surface.test.ts`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: archive ledger regression / removed-requirement resurrection / name collision / STATUS.md drift / surface strict-warning false positive / upstream CLI scan pollution
- 选层理由: Pure ledger, gate, CLI wrapper, and temp-git invariants execute deterministically in `tests/checks/` (`checks` lane), supplemented by live repo cutover and real `@fission-ai/openspec` CLI runs.
- 台阶: n/a
- 实际跑了什么: `pnpm test:checks` (101 files / 828 tests PASS), `pnpm test:docs` (140/140 PASS), `pnpm test:spec` (138 files / 1392 tests PASS), `pnpm lint` (PASS), `pnpm typecheck` (PASS), `pnpm dup` (5 pre-existing clones only, 0 new clones in Wave 2 files), `openspec validate --all --strict` (18/18 PASS), `openspec validate --archived` (49/49 PASS), `openspec list --archived --json` (49 changes, 0 polluted entries), `pnpm openspec:gc -- --dry-run` (`total=49 candidates=0 kept=49`), `pnpm openspec:history` (`2026-10-28-publish-evidence-authority` / `2026-10-22-run-record-and-index` hit; `.. --list` blocked), `subagent:3fbac8df-0a90-4cc9-92ca-f6dc1e4d3da6` (`APPROVE`), plus `pnpm openspec:check` & `pnpm verify --strict-warnings` prior to archive.
- 证据坐标: `tests/checks/openspec/openspec-gc.test.ts`, `tests/checks/openspec/status-audit.test.ts`, `tests/checks/openspec/archive-index.test.ts`, `tests/checks/analyze/openspec-history.test.ts`, `tests/checks/gates/surface.test.ts`
- 先红检查: Observed red-first failures across `tests/checks/openspec/{openspec-gc,status-audit,archive-index}.test.ts`, `tests/checks/analyze/openspec-history.test.ts`, and `tests/checks/gates/surface.test.ts` before Slice 1 & Slice 2 implementations, plus negative/falsifier assertions for all 5 GC guards, ledger deletion/corruption/shrinkage, retired requirement resurrection, `#2277` collision refusal (including corrupt ledger), `>100` dir capacity warning, and `.`/`..`/`--file` path escape.
- 未执行的检查: Release tarball / L2-L4 host GUI runtime flows (no `packages/bizsim-pack/` runtime code changed).

## Deviation Register

- none: implementing planned Slices 1–3 cleanly inside one atomic change.
