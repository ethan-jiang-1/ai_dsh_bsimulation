# Tasks: navigation-decision-authority

## 1. RED Regression & Implementation

- [x] 1.1 Add `tests/lib/run/navigation.e2e.mjs :: a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed` and observe RED before implementation.
- [x] 1.2 Move `DECISION_OPTIONS`, `DECISION_PHASES`, and `decisionRejection` (with optional `{ route }`) to `packages/bizsim-pack/src/lib/decisions.mjs` and re-export from `packages/bizsim-pack/src/lib/ledger.mjs`.
- [x] 1.3 Route `navigation.mjs::nextAction`, `phaseSkill`, and `reviewedGate` through `decisionRejection` and align `tests/lib/run/navigation.e2e.mjs:35`.

## 2. Sighting & Closeout

- [x] 2.1 Verify `navigation.spec.mjs`, `navigation.e2e.mjs`, `tests/contracts/module-surface.spec.mjs`, `tests/lib/run/review-route.spec.mjs`, and `tests/lib/run/human-control.e2e.mjs` pass GREEN (34/34); refresh `checks/test/suite-census.json`.
- [x] 2.2 Update `BUG-357` card, move to `已落修`, and prepare for `prove-red` and independent review.

## Delivery Record

- 外部行为: `bsim status` / `CURRENT.md` 的 `nextAction`、`phaseSkill` 与 `reviewedGate` 不再手写决策判断，改由单一写者谓词 `decisions.mjs::decisionRejection` 派生：已 `blocked` 案件仅建议 `block_disposition resume|supersede`，`decision_review` 在 `reviewed` 且 `review_route=candidates` 下（即使有遗留 `candidateDisposition`）不再建议 H2/`deliver`/`closed`。
- 影响面: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/navigation.mjs`, `tests/lib/run/navigation.e2e.mjs`, `tests/lib/run/navigation.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / navigation reader re-deriving decision acceptance
- 选层理由: `tests/lib/run/navigation.e2e.mjs` 在纯函数层直接验证 `nextAction` 与 `phaseSkill` 的输出契约（<10ms），辅以 `tests/lib/run/navigation.e2e.mjs` 与 `tests/contracts/module-surface.spec.mjs` 守住全量相图与导出面。
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/navigation.e2e.mjs tests/lib/run/navigation.e2e.mjs tests/contracts/module-surface.spec.mjs tests/lib/run/review-route.spec.mjs tests/lib/run/human-control.e2e.mjs` (34/34 pass); `node checks/test/census.mjs --write` (229 suites); `pnpm backlog:prove-red BUG-357-navigation-rederives-decision-advice` (RED then GREEN); independent review (`subagent:bc6ed694-5d09-4589-bf30-54af4f5ae629` PASS); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/lib/run/navigation.e2e.mjs :: a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed`
- 先红检查: `node --test tests/lib/run/navigation.e2e.mjs` -> FAIL (`actual 'Record block_disposition block|resume|supersede.' did not match /block_disposition\s+resume\|supersede/`)
- 未执行的检查: Cluster C2 full `pnpm test` + `pnpm verify` (run after C2b closes)

## Deviation Register

- `tests/lib/run/navigation.e2e.mjs:35` previously asserted `phaseSkill(reviewed, { reviewRoute: 'candidates', candidateDisposition: 'adopt' }) === 'deliver'` for `decision_review`, predating `BUG-353` (which disallowed H2 at `reviewed` on `candidates` route). Aligned that line to `'candidate'`; `validated` still asserts `'deliver'` at line 62.
