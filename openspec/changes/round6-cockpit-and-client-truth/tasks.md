# Tasks: round6-cockpit-and-client-truth

## 1. Implementation

- [x] 1.1 Route boundaries & portable refusals (`BUG-1034`, `BUG-1035`, `BUG-1036`, `BUG-1046`, `BUG-1047`).
- [x] 1.2 Projection, process, studio, and cases truth (`BUG-1037`, `BUG-1041`, `BUG-1042`, `BUG-1043`, `BUG-1044`, `BUG-1048`) plus `zh`/`en` `process.summary.reviewedUnreadable`.
- [x] 1.3 Client settings sync, store terminal error clearing, unsubscribe invalidation, and numeric `recommended` filtering (`BUG-1038`, `BUG-1039`, `BUG-1040`, `BUG-1045`).
- [x] 1.4 Permanent regressions added for all 14 fixed cards across 7 test files; `BUG-1042` closed `不修` (pinned by `tests/lib/cockpit/projection-v9.spec.ts:165`).

## 2. Sighting & Proofs

- [x] 2.1 Real entry: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm test:spec` (1788/1791 + 5 affected files re-run 76/76 after `routes.ts`/`host/workspace.ts`/`BUG-1042` fix), `pnpm test:e2e` (68/68, 649/649), `pnpm test:client:whole` (45/46 + `dsh-whole-client-decision.vitest.ts` `CaseDocActions` solo 1/1).
- [ ] 2.2 Per-card `pnpm backlog:prove-red` RED→GREEN evidence on all 14 fixed cards.
- [ ] 2.3 Independent `research` subagent review (`APPROVED`).

## Delivery Record

- 外部行为: Change 5 closes all 15 cockpit route-boundary, projection-truth, and client state-sync P0/P1 bugs (`BUG-1034..1048`).
- 影响面: `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/client/contract/`, `packages/bizsim-pack/lib/`, `tests/`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protected-root write / host path leak / symlink oracle / stale client cache / concurrent settings overwrite / misclassified projection state
- 选层理由: route/projection/client `.spec.ts`, `.e2e.ts`, and `test:client:whole` exercise the real handlers, projections, and client state machines in-process.
- 台阶: 3
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm test:spec` (1788/1791 + 5 affected files re-run 76/76 green), `pnpm test:e2e` (68/68, 649/649), `pnpm test:client:whole` (45/46 + solo re-run 1/1 green)
- 证据坐标: pending checkpoint commit + `prove-red` + independent review
- 先红检查: pending per-card `pnpm backlog:prove-red`
- 未执行的检查: `pnpm test:mutants`

## Deviation Register

- `BUG-1036` (HTTP status): `tests/lib/cockpit/routes-adversarial.spec.ts:513` pins HTTP `500` on `POST /bizsim/run-settings` over a symlinked `_run-settings.json`; status `500` is preserved while host paths are redacted to portable text.
- `BUG-1041` (`accepted_working_view`): `packages/bizsim-pack/src/lib/publish.ts` sets `accepted_working_view` as the terminal published status and `tests/lib/cockpit/round2-projection-truth.spec.ts:107` pins `publish.published === true` for it; `closed`+`blocked` and `closed_unpublished` return `published: false`.
- `BUG-1042` (`不修`): `tests/lib/cockpit/projection-v9.spec.ts:165` explicitly pins `degraded.research.status === 'absent'` and `degraded.blockers.some(b => b.kind === 'unreadable')` when `research/plan.json` is `'{bad'`.
- `BUG-1043` (`receiptCount`): `tests/lib/cockpit/round2-projection-truth.spec.ts:84` pins valid schema-1 non-`FINAL.md` receipts counting in `receiptCount`; garbage/corrupt/schema-less lines are excluded.
