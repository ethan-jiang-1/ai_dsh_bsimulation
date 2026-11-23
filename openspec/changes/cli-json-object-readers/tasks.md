# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError` in `tests/cli/adversarial-matrix.e2e.mjs` and observe RED
- [x] 1.2 Migrate `commands/calc.mjs`, `lib/research.mjs`, and `lib/case-export.mjs` to `readJsonObject` / `parseJsonObject`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-236-cli-json-readers-crash-on-null` RED→GREEN, re-cut `0.5.6`, and complete review

## 2. Sighting

- [x] 2.1 Real entry: `bsim calc`, `bsim research record`, and `importCase` against `null` JSON inputs
- [x] 2.2 Falsifier: reverse patch in `BUG-236` causes `adversarial-matrix.e2e.mjs` regression to fail

## Delivery Record

- 外部行为: `bsim calc`、`bsim research`、`importCase` 遇 `null`/非对象 JSON 时不再抛 `TypeError`，而是返回明确的 `<file> must be a JSON object` 契约错误
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/cli/adversarial-matrix.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/case/case-export.spec.mjs tests/cli/adversarial-matrix.e2e.mjs tests/cli/calc.e2e.mjs tests/cli/export.e2e.mjs tests/lib/method/research.e2e.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-236-cli-json-readers-crash-on-null`
- 证据坐标: `tests/cli/adversarial-matrix.e2e.mjs` :: `calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError`
- 先红检查: `node --test --test-name-pattern="calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError" tests/cli/adversarial-matrix.e2e.mjs` -> FAIL (`bsim: Cannot read properties of null (reading 'derived')`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-236` in `calc.mjs`, `research.mjs`, and `case-export.mjs`
