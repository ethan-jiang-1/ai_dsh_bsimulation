# Tasks

- [x] 1.1 Correct the manual/README/release/pack-conformance/run-book/contract statements (BUG-675..686)
- [x] 1.2 Ship the changelog in the pack's `files` list (BUG-676)
- [x] 1.3 Red/green: `tests/contracts/docs-truth.spec.ts` (12 tests)

## Delivery Record

- 外部行为: the printed commands run; the artifact form, row count, tag, doctor check, pack command, links, profile-write exception, and install labels are true.
- 影响面: `_dist/安装手册.md`, `README.md`, `docs/distribution/contract.md`, `docs/distribution/pack-conformance.md`, `docs/distribution/release.md`, `docs/distribution/run-playbook.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/package.json`, `tests/contracts/docs-truth.spec.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: distribution drift (a reader cannot install/repair/uninstall as printed)
- 选层理由: a text contract suite is the cheapest seam that sees the printed string; running each command in CI would add a process per line.
- 台阶: 1 (string + recomputed artifact facts)
- 实际跑了什么: `pnpm openspec:check`; `pnpm test:spec`; `pnpm verify:fast`; `pnpm backlog:prove-red` per card
- 证据坐标: `tests/contracts/docs-truth.spec.ts` (12 tests)
- 先红检查: reverse-applying the doc patch makes each named test fail
- 未执行的检查: `pnpm test:mutants` (no mutant entry)

## Deviation Register

- none: the docs were corrected to the product; one product-adjacent change
  (package.json files) adds the promised changelog.
