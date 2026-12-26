# Tasks

## 1. Wave 0.3 Cockpit JSON Object Guard

- [x] 1.1 Add RED input-space matrix regression test in `tests/lib/cockpit/routes-adversarial.spec.ts`
- [x] 1.2 Replace coercive `typeof` + ternary in `readPostJsonObject` (`packages/bizsim-pack/src/cockpit/routes.ts`) with `!isRecord(payload)`
- [x] 1.3 Verify `pnpm build:pack && pnpm test:spec && pnpm test:e2e`, commit together, run `pnpm backlog:prove-red`, complete subagent review, and close out

## 2. Sighting

- [x] 2.1 Real entry: `POST /bizsim/cases/new`, `/bizsim/session/enter`, and `/bizsim/case/accept-pack` reject `[]`, `[1, 2]`, `null`, `"str"`, `42`, and `true` with `400 { error: 'expected a JSON object' }`
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-1208-cockpit-post-json-array-coerced-to-empty-object --write-cards` reverts `routes.ts` in a detached worktree, observes the regression fail RED, then pass GREEN on HEAD

## Delivery Record

- 外部行为: `POST /bizsim/cases/new`、`/bizsim/session/enter`、`/bizsim/case/accept-pack` 遇到 JSON 数组、原始值或 `null` 统一返回 `400 { error: 'expected a JSON object' }`，不再将数组静默强转为 `{}`
- 影响面: `_backlog/bugs/BUG-1202-composer-prefill-not-empty.md`, `_backlog/bugs/BUG-1208-cockpit-post-json-array-coerced-to-empty-object.md`, `_backlog/bugs/README.md`, `packages/bizsim-pack/src/cockpit/routes.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: loose-value-coercion (`typeof payload === 'object'` + `isRecord(payload) ? payload : {}`)
- 选层理由: `tests/lib/cockpit/routes-adversarial.spec.ts` invokes the real registered route handlers end-to-end with raw JSON bodies
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings` (receipt HIT); `pnpm test:spec` (receipt HIT); `pnpm test:e2e` (receipt HIT); `pnpm test:checks` (receipt HIT); `pnpm test:client:whole` (receipt HIT); `pnpm test:page` (receipt HIT)
- 证据坐标: `runtime/logs/wave03-test-spec.log`, `runtime/logs/wave03-test-e2e.log`, `_backlog/bugs/BUG-1208-cockpit-post-json-array-coerced-to-empty-object.md`
- 先红检查: `POST JSON routes reject arrays, primitives, and null with 400 expected a JSON object` failed RED (`/bizsim/cases/new body=[]`: `'question must be a non-empty single line' !== 'expected a JSON object'`)
- 未执行的检查: none
- 删除项: 移除 `readPostJsonObject` 中重复的 `!payload || typeof payload !== 'object'` 判断与静默强转数组为 `{}` 的死分支，统一复用 `isRecord(payload)`
- 归属文件: `_backlog/bugs/BUG-1202-composer-prefill-not-empty.md`, `_backlog/bugs/BUG-1208-cockpit-post-json-array-coerced-to-empty-object.md`, `_backlog/bugs/README.md`, `packages/bizsim-pack/src/cockpit/routes.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`

## Deviation Register

- none: scoped strictly to `BUG-1208-cockpit-post-json-array-coerced-to-empty-object`
