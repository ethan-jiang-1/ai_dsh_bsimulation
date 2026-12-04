# Tasks

## 1. Decision protocol & comparison-set hardening

- [x] 1.1 Add failing regression assertions in `tests/lib/run/comparison-set.e2e.mjs` for `BUG-504` and `BUG-496` (observed RED before fix).
- [x] 1.2 Enforce `review_route=finalize` requirement on `decision_review` `reviewed` H2 (`decisions.mjs`), comparison-set non-shrinkage, and `--candidate`/`--candidates` flag scoping (`ledger.mjs`); align `tests/lib/gates/iteration-binding.e2e.mjs` with `candidates -> validated` progression.
- [x] 1.3 Complete bug cards (`已落修` + exact reverse diffs), OpenSpec records, and suite census update.

## 2. Sighting

- [x] 2.1 Real entry: `bsim decide <runDir> ...` verified in `tests/lib/run/comparison-set.e2e.mjs` and `iteration-binding.e2e.mjs`.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` on `BUG-504` and `BUG-496` reproduces RED and returns GREEN.

## Delivery Record

- 外部行为: `decision_review` at `reviewed` rejects `candidate_disposition` unless `review_route === 'finalize'`; `--candidate` cannot shrink a multi-member `comparisonSet`; non-candidate decisions reject `--candidate`/`--candidates`.
- 影响面: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/run/comparison-set.e2e.mjs`, `tests/lib/gates/iteration-binding.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / state corruption / ledger invariant
- 选层理由: `.e2e.mjs` invokes `bsim decide` end-to-end against real `state.json` and `decisions/DECISIONS.md` ledgers.
- 台阶: 2
- 实际跑了什么: `tests/lib/run/comparison-set.e2e.mjs` + `tests/lib/gates/iteration-binding.e2e.mjs` (18/18), plus run/cockpit/defensive suites, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red` x2.
- 证据坐标: `tests/lib/run/comparison-set.e2e.mjs` (`a single selection cannot replace a confirmed set`, `decision_review at reviewed rejects H2 candidate_disposition before review_route and non-candidate flags`)
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="a single selection cannot replace a confirmed set|decision_review at reviewed rejects H2" tests/lib/run/comparison-set.e2e.mjs` -> 2/2 fail before fix.
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, and `pnpm test:mutants` deferred to final settlement.

## Deviation Register

- none: single protocol/ledger validation cluster verified via `.e2e.mjs` and `prove-red`.
