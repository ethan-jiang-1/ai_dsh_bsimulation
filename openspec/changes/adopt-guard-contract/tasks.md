# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Write failing regressions in `tests/lib/run/adoption-guard.e2e.mjs` (`an unsatisfied critical guard in brief.call.recommendation blocks adoption` and `corrupt or null DECISION.json fails closed on adoption`) and observe RED
- [x] 1.2 Fix `adoptionGuardsOpen` in `packages/bizsim-pack/src/lib/brief-core.mjs` (`brief?.call?.recommendation` + JSDoc `DecisionBrief` type) and `appendDecision` in `packages/bizsim-pack/src/lib/ledger.mjs` (`readJsonObject` fail-closed on non-absent `DECISION.json`)
- [x] 1.3 Verify RED→GREEN via `pnpm backlog:prove-red` for `BUG-227` and `BUG-228` and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `bsim decide <runDir> --type candidate_disposition --option adopt --owner human` against a `validateBrief`-valid `conditional_go` brief and corrupt/`null` `DECISION.json`
- [x] 2.2 Falsifier: reverse patch in `BUG-227` / `BUG-228` causes the named `adoption-guard.e2e.mjs` test to fail

## Delivery Record

- 外部行为: `bsim decide <runDir> --type candidate_disposition --option adopt --owner human` 现在依据 `brief.call.recommendation` 校验 `conditional_go` 的 `critical` 守卫条件，且在 `assessment/DECISION.json` 损坏、`null`/`[]` 或越界时以退出码 `2` 拒绝采纳并保持 `state.json` 与 `decisions/DECISIONS.md` 不变；`DECISION.json` 真实缺失或非 `adopt` 处置行为不变。
- 影响面: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/run/adoption-guard.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-227-conditional-go-guard-wrong-field.md`, `_backlog/bugs/BUG-228-adopt-swallows-corrupt-brief-guard.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/adoption-guard.e2e.mjs` (3/3 pass), `pnpm typecheck`, `pnpm openspec:check`, `pnpm test:census`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-227-conditional-go-guard-wrong-field` (RED→GREEN), `pnpm backlog:prove-red BUG-228-adopt-swallows-corrupt-brief-guard` (RED→GREEN)
- 证据坐标: `tests/lib/run/adoption-guard.e2e.mjs` (`an unsatisfied critical guard in brief.call.recommendation blocks adoption`, `corrupt or null DECISION.json fails closed on adoption`)
- 先红检查: `node --test tests/lib/run/adoption-guard.e2e.mjs` 在未修代码前 3/3 失败 (`0 !== 2`)；`prove-red` 验证 `BUG-227` 与 `BUG-228` 均为 RED→GREEN
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 1 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-227` and `BUG-228` within the H2 adopt-guard contract
