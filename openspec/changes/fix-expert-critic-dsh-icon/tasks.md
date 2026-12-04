# Tasks

## 1. Replace nonexistent critic icon with IconWarningOutlineRegular

- [x] 1.1 Write failing red test (`BUG-435`) in `tests/contracts/cockpit-expert-onboarding.spec.mjs` parsing real exports from `vendor/dsh/packages/client/ui-primitives/src/icons/index.tsx`
- [x] 1.2 Change `ROLE_ICONS.critic` in `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` from `'IconAlertCircleOutlineRegular'` to `'IconWarningOutlineRegular'`
- [x] 1.3 Rebuild `packages/bizsim-pack/client/client.js` and run `cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole`, `pnpm test:census`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: Live Expert Room `tool.call.toolview` card (`dsh-whole-client.vitest.ts` + `cockpit-expert-onboarding.spec.mjs`)
- [x] 2.2 Falsifier: reverting `ROLE_ICONS.critic` to `'IconAlertCircleOutlineRegular'` fails `ExpertToolCard uses valid DSH ui-primitives icons across all four roles` (`pnpm backlog:prove-red` RED -> GREEN)

## Delivery Record

- 外部行为: `ExpertToolCard` renders a valid exported DSH icon (`IconWarningOutlineRegular`) for `critic` alongside `analyst`, `panelist`, and `validator`.
- 影响面: `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: host primitives icon lookup drift
- 选层理由: `tests/contracts/cockpit-expert-onboarding.spec.mjs` wires `ExpertToolCard` against parsed real `@deepseek-ai/dsh-client-ui-primitives` icon exports from `vendor/dsh` while `dsh-whole-client.vitest.ts` exercises the full client bundle.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole`, `pnpm test:census`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard uses valid DSH ui-primitives icons across all four roles" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> AssertionError (`ExpertToolCard role=critic must render a valid exported DSH ui-primitives icon: 0 !== 1`)
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to batch settlement

## Deviation Register

- none: singleton 1-line fix scoped to `ROLE_ICONS.critic`
