# Tasks

## 1. Red tests and three small implementations

- [x] 1.1 Add the two failing regressions (`tests/contracts/cockpit-documents.spec.ts` for 747, `tests/contracts/cockpit-studio.spec.ts` for 743), each observed red before its fix.
- [x] 1.2 Derive the route from the latest row (`cockpit/process.ts`) and compare fingerprints unconditionally in both hooks, including the loss of the last case (`client/contract/{store,studio-store}.ts`).
- [x] 1.3 Record the rule and the consolidation rationale in `design.md`; no spec delta (`x-conforms-to` covers the route, migrate, and cockpit requirements).

## 2. Sighting

- [x] 2.1 Real entries: the process builder over a real ledger and the real hooks over the projection store.
- [x] 2.2 Falsifier: the reverse patch restores the historical-finalize row, the copied brief, and the fingerprint guard; each named regression must go red.

## Delivery Record

- 外部行为: the process rail shows the current route, and a session that binds its first case — or loses it — refreshes the Studio and Process details immediately.
- 影响面: `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/studio-store.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts` (restored), `tests/cli/commands.spec.ts`; window also names the neighbouring changes' files: `tests/lib/cockpit/cockpit-process.spec.ts`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/gates.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: stale derived view (route/identity/fingerprint) across the cockpit, the CLI, and the client hooks
- 选层理由: each surface has one owner, so the regression drives that owner through its real entry (builder over a ledger, migrate handler, mounted hooks); a unit test per helper would miss the caller's contract.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project client tests/contracts/cockpit-documents.spec.ts tests/contracts/cockpit-studio.spec.ts`; `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts`; `pnpm verify:fast`.
- 证据坐标: the three named regressions above.
- 先红检查: 747 `pending !== skipped`; 743 `the first active case must refetch process` (and the reverse transition after the guard removal); both pass after the fixes and `pnpm backlog:prove-red` shows RED → GREEN per card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- consolidated change: 747 and 743 were planned as separate changes; both are the same read rule on a derived view, so they share one change, one review, and one archive. BUG-746 (a write) was split out into `migrate-brief-identity` after review.
- restored suite: an intermediate commit deleted `tests/lib/cockpit/cockpit-process.spec.ts` (818 lines) believing it was a stray; it is restored at its pre-deletion content and is named in 影响面.
- card paths: the 747 card named `cockpit-process.spec.ts` for a test that lives in `cockpit-documents.spec.ts`, and 743 named a non-existent `cockpit-client-store.spec.ts`; both `永久回归` lines were corrected.
