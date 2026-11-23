# Tasks

## 1. Red tests, AST domain linter, and case-domain closures

- [x] 1.1 Write failing red tests first: positive/negative unit tests for all 6 rules and line-level reasoned/stale exemptions in `tests/checks/gates/document-only.test.mjs`, and `appendContained` `O_NOFOLLOW` / `rotateRunIterationDirs` containment tests in `tests/lib/gates/artifact-gates.spec.mjs`
- [x] 1.2 Upgrade `checks/gates/document-only.mjs` to a TypeScript-AST domain invariant linter with the 3-domain partition, 6 rules, and line-level reasoned/stale exemption validation (removing `STORAGE_CHANNEL_FILES` and the 5-file raw-read allowlist)
- [x] 1.3 Harden `packages/bizsim-pack/src/lib/write.mjs#appendContained` (`O_NOFOLLOW` + `fstatSync(fd).isFile()`), add `rotateRunIterationDirs` in `write.mjs`, and route `research.mjs`, `calc.mjs`, `rerun.mjs`, `runs.mjs`, `new-case.mjs` (via `case-create.mjs` + `readState`), `check.mjs`, `routes.mjs`, and `workspace.mjs` through contained channels; add explicit line-level `// bizsim-lint-allow` comments only for genuine low-level primitives in non-kernel modules and the 3 intentional port-probe tests
- [ ] 1.4 Add wiring mutants in `checks/mutants/run.mjs` for the domain linter and `appendContained` `O_NOFOLLOW`; update `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/quality/coverage-baseline.json`, and run `pnpm export-dist`

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (including `document-only` and `pack-install`), `pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree, and exercise CLI case commands (`bsim calc`, `bsim rerun`, `bsim index`, `bsim check`)
- [x] 2.2 Falsifier: break `src/lib/research.mjs` with an unexempted `fs.readFileSync` and an unused `// bizsim-lint-allow` comment; verify `document-only` fails red, then restore

## Delivery Record

- 外部行为: planned — upgrade `document-only` to a TS-AST domain linter with 6 rules, 3 I/O domains, and line-level reasoned exemptions; close active case-domain raw `fs` bypasses and harden `appendContained` with `O_NOFOLLOW`
- 影响面: `checks/gates/document-only.mjs`, `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not run
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (pending apply)

## Deviation Register

- none: implementing within the planned scope of Change 1/3
