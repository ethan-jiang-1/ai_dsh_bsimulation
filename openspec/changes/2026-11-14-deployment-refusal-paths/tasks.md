# Tasks

## 1. Init BP readability

- [ ] 1.1 Red: `tests/cli/case-creation.e2e.mjs` :: `an unreadable BP leaves a fresh workspace without runs`
- [ ] 1.2 Probe readability before `ensureRunsDir`/marker

## 2. Restore sidecar containment

- [ ] 2.1 Red: `tests/cli/archive.e2e.mjs` :: `a sidecar basename cannot escape runs/`
- [ ] 2.2 `path.basename` + runs-root parent check for the default target

## 3. Landing

- [ ] 3.1 `pnpm backlog:prove-red` for BUG-056 and BUG-062; record RED/GREEN
- [ ] 3.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: not collected
- 影响面: `scripts/bsim/commands/lifecycle.mjs`, `src/lib/case-archive.mjs`, `tests/cli/case-creation.e2e.mjs`, `tests/cli/archive.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not collected
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: all — the change is not applied yet

## Deviation Register

- none: no deviation yet
