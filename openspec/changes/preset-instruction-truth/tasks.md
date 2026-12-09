# Tasks

- [x] 1.1 Correct the Lead H1 options and the synthesize decision_review caveat (BUG-687, BUG-694)
- [x] 1.2 Rewrite the method library to the shipped skills (BUG-688)
- [x] 1.3 Document the approvable research-plan fields/path (BUG-689)
- [x] 1.4 Add the validator to the stress_test roster and the second candidate_selection phase (BUG-690, BUG-693)
- [x] 1.5 State the basis enums and fix the PEV-C lane tool (BUG-691, BUG-692)
- [x] 1.6 Red/green: `tests/contracts/preset-instruction-truth.spec.ts` (8 tests)

## Delivery Record

- 外部行为: every printed option/method/field/tool/roster child/phase exists; a scaffolded case can pass its own gates.
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/README.md`, `tests/contracts/preset-instruction-truth.spec.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (a model told to use a tool/option that does not exist)
- 选层理由: a text-and-catalog suite is the cheapest seam that resolves the names; a live model turn is not a gate.
- 台阶: 1
- 实际跑了什么: `pnpm typecheck`; `pnpm lint`; `pnpm test:spec`; `pnpm verify:fast`; `pnpm backlog:prove-red` per card
- 证据坐标: `tests/contracts/preset-instruction-truth.spec.ts` (8 tests)
- 先红检查: reverse-applying the instruction patch makes each named test fail
- 未执行的检查: `pnpm test:mutants` (no mutant entry)

## Deviation Register

- none: instructions corrected to the shipped vocabulary; no gate/CLI change.
