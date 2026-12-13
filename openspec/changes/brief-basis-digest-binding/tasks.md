# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression in `tests/lib/gates/gates.spec.ts`: a reviewed case with a frozen digest, re-rendered region, then wrong / null / matching digests.
- [x] 1.2 Compare against a string `state.basis_digest` unconditionally in `src/lib/brief-core.ts`.
- [x] 1.3 Keep the fixture helper (`tests/helpers/bundle/final.ts`) in step with a frozen case and record the decision in `design.md`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim check --gate brief` over real artifacts; wrong and null digests fail naming the field, the matching digest passes, and the pre-freeze case still accepts null.
- [x] 2.2 Falsifier: the reverse patch restores the `!== null` guard; the named regression must go red.

## Delivery Record

- 外部行为: a frozen Basis binds the brief's provenance — a null or wrong `source_basis_digest` fails the brief gate, and only the matching digest passes; an unfrozen case still accepts null.
- 影响面: `packages/bizsim-pack/src/lib/brief-core.ts`, `tests/lib/gates/gates.spec.ts`, `tests/helpers/bundle/final.ts`; window also names the neighbouring changes' files: `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/cli/commands.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/adoption-guard.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (a gate that treats an absent claim as a match) / state-immutability (stale brief over a frozen basis)
- 选层理由: the rule is the shared validator the gate calls, so the regression drives the real `brief` gate over real artifacts; a unit test on `validateProvenance` would miss the region digest interaction.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/contracts tests/lib/gates tests/lib/cockpit tests/lib/run` (89 files, 813 tests); `pnpm verify:fast`.
- 证据坐标: `tests/lib/gates/gates.spec.ts` (`checkBrief rejects null provenance.source_basis_digest ...`)
- 先红检查: the null digest produced no gate error (the assertion `source_basis_digest` matched an empty string) before the fix; the same command passes after; `pnpm backlog:prove-red BUG-739` RED → GREEN recorded in the card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- fixture helper: `syncEvidenceHeaders` now rewrites `provenance.source_basis_digest` from state before rendering, because the fixtures freeze the digest after authoring the brief. The alternative (patching ~20 fixtures) would spread the same correction and hide which rule the tests exercise.
