# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression in `tests/cli/commands.spec.ts`: a reviewed case, `bsim rerun`, then `--gate frame`, the live-ledger H0 row, the archived history, and monotonic ids.
- [x] 1.2 Split `parseDecisionRows` from `decisionRows` (`src/lib/decisions.ts`), add `archivedDecisionLines` and the archived-id scan (`src/lib/ledger.ts`), and carry the confirmed `frame_run` row in `rerun.ts`.
- [x] 1.3 Record the decisions and non-goals in `design.md`; no spec delta (`x-conforms-to` covers the rerun and id/frame requirements).

## 2. Sighting

- [x] 2.1 Real entry: `bsim rerun` through the in-process CLI handler on a reviewed `decision_review` case; the frame gate passes, the H0 row is in the live ledger, and `DEC-003` follows `DEC-002`.
- [x] 2.2 Falsifier: the reverse patch drops the carry and the archived-id scan; the named regression must go red.

## Delivery Record

- 外部行为: a material rerun starts a fresh comparison round but keeps the case's H0 frame confirmation and its id space; the next decision after any number of reruns issues a never-used id.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `tests/cli/commands.spec.ts`; window also names the neighbouring changes' files: `docs/architecture/data-and-storage.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/contracts/defensive-coverage.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/helpers/bundle/final.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/grammar-corpus.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/session-trace-contract.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/adoption-guard.e2e.ts`, `tests/lib/run/comparison-set.e2e.ts`, `tests/lib/run/h2-no-candidate.e2e.ts`, `tests/lib/run/navigation.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (gate vs ledger ownership) / state-immutability (H0 provenance) / id uniqueness
- 选层理由: the defect only exists inside the rerun transaction, so the regression runs the real handler; a unit test on `nextDecisionId` would miss the rotation.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/cli tests/lib/run tests/lib/gates` (69 files, 778 tests); `pnpm verify:fast`.
- 证据坐标: `tests/cli/commands.spec.ts` (`bsim rerun preserves H0 frame confirmation ...`)
- 先红检查: the frame gate returned 1 after the rerun (`0 !== 1`) before the fix; the same command passes after; `pnpm backlog:prove-red BUG-737-rerun-wipes-decisions-breaking-frame-gate-and-recycling-dec-id` RED → GREEN recorded in the card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- 影响面 attribution: the change was open while neighbouring changes landed, and the delivery-window resolver spans them; this list names the files this change touched first and labels the rest as the window. Only the first group is owned here.
- 保留 vs 携带: the first design kept the live ledger across a rerun; `tests/lib/run/failure-rerun.e2e.ts` encodes the existing contract that a rerun starts a fresh comparison round, so the ledger still rotates and only the confirmed H0 `frame_run` row travels forward. The card's `## 修好判据` (frame gate + monotonic ids) holds either way.
