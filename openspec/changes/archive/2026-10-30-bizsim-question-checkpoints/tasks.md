# Tasks

## 1. H0 question and authorization

- [x] 1.1 Add red tests that initialize `RUN.md## Decision question` from submitted question and reject missing/placeholder questions at the H0 gate.
- [x] 1.2 Add red tests for explicit `frame_run confirm|revise|stop` semantics; revise and no row remain pending and cannot advance.
- [x] 1.3 Extend the H0 answer/ledger provenance with optional candidate-drafting authorization; test omitted, false, timed-out, operator-owned, and explicit human-authorized answers.
- [x] 1.4 Update `CURRENT.md`, `bsim list`, navigation/readiness and the frame gate to derive pending from the latest explicit confirm row, not string non-emptiness.

## 2. Basis authorization and H2 outcome mapping

- [x] 2.1 Add an independent root-Lead Basis Ask showing current digest/material summary; test pending/timeout writes no `basis_authorize` row.
- [x] 2.2 Keep digest-bound approve behavior and add stale-digest/changed-Basis negative tests through Ask-to-ledger mapping.
- [x] 2.3 Implement no-candidate H1 route and a separate H2 Ask with `adopt|revise|alternative|reject`; test each row, FINAL mapping, and timeout/no-row behavior.

## 3. Legacy compatibility and proof

- [x] 3.1 Add legacy-run tests: non-placeholder question without `frame_run confirm` remains pending and cannot advance; legacy bytes/schema are not migrated.
- [x] 3.2 Update presets/skills/communication reference and host/CLI projection copy so answer ids map consistently to the approved cards/rows; candidate H1 set composition remains in `bizsim-candidate-pev`.
- [x] 3.3 Update `docs/spec-trace.md` for every modified `run-protocol` and `legacy-runs` requirement.
- [x] 3.4 Run focused tests, `pnpm verify`, `pnpm test`, `pnpm openspec:check`; record any live Ask observation as unrun until executed.

## Delivery Record

- 外部行为: 已实现（11/11）。(1) `bsim init --question` 把提交问题写入唯一 `RUN.md## Decision question`，空/多行拒绝且目录零残留；(2) `CURRENT.md`/`bsim list`/compass/frame gate 只认显式 `frame_run confirm`，未确认一律 `(H0 pending)`；(3) `advance --to framed` 对全部 schema（含 legacy，gate 过滤跳过 frame 时在转移层强制）要求最新行为 `confirm`；(4) `decide --authorize-candidates` 仅限 frame_run confirm + owner human，同行 provenance 记 `candidate_drafting=authorized|not_authorized`，`candidateDraftingAuthorized()` 供 draft gate 消费；(5) Lead basis skill：独立原生 Ask（digest+材料摘要），pending/超时不落行；(6) `decision_review` finalize 路线独立 H2 接受四态（candidate=none），candidates 路线仍要求 active candidate，无 H2 行拒绝 FINAL/advance；(7) intake/deliver skill 文案与上述行为一致（分卡、授权规则）。
- 影响面: `scripts/bsim/commands/{lifecycle,ledger}.mjs`、`src/lib/{init,navigation,decisions,ledger}.mjs`、`src/lib/gates/frame.mjs`、`presets/lead/skills/{intake,basis,deliver}/SKILL.md`；测试 `tests/cli/{runs,frame-decision}.test.mjs`、`tests/contracts/presets.test.mjs`、`tests/lib/state/{navigation,h2-no-candidate}.test.mjs`、`tests/lib/cockpit/cockpit-cases.test.mjs`；`docs/spec-trace.md` 四行证明更新。
- 实际跑了什么: 各切片红先于绿（--question 未知旗标、pending 断言、--authorize-candidates 未知旗标、finalize+revise 拒绝、legacy advance 0!==2）；聚焦套件全绿后全量 `pnpm test` 702/702；`pnpm verify` 13 门 PASS；`pnpm openspec:check` PASS；spec-trace 守卫 3/3。
- 未执行的检查: live Ask/UI 观察未做——skill 契约测试只证明文本要求，真实 `ask_user_question` 行为、legacy 真人确认流程、无候选 H2 分卡在真实 Web 会话中的表现，均留待真实 BP 走查（goal 后续阶段）；`bsim check` 产品门未跑（本 change 无完整 run 夹具需求）。

## Deviation Register

- 空字符串 `--question ''` 在 CLI 参数解析层被拦为 `missing --question <value>`（`args.mjs` 把空值当布尔 flag），而非 init 层单行校验消息；测试按两层真实行为分别断言。落点：`tests/cli/runs.test.mjs`。
- 1.2 的 revise/stop 阻断语义在 1.4 落地后已满足，新增测试为回归覆盖而非红驱动；红仅出现在夹具（`writeFrame` 覆盖问题文字）修复前。依据：`tests/cli/frame-decision.test.mjs` 运行记录。
- legacy 确认边界最终落在 `advance:framed` 转移前置条件而非 frame gate 内：version=0 时 `gateApplies('frame',0)` 为 false，gate 层不可达；与现有 candidates/closed 路线检查同构。`checkFrame` legacy 分支保留同规则作为 state 缺失（version null → gate 仍运行）时的防线。依据：`scripts/bsim/commands/lifecycle.mjs` + `tests/cli/frame-decision.test.mjs` legacy 用例。
- Basis 独立 Ask 的行内证据是 skill 文本契约（presets 5/5），非真实 Ask 行为；digest 绑定行为由 human-control 既有负例证明。spec-trace 该 requirement 保留 gate 测试为证明行。

## Deviation Register

- 空字符串 `--question ''` 在 CLI 参数解析层被拦为 `missing --question <value>`（`args.mjs` 把空值当布尔 flag）；测试按两层真实行为分别断言。落点：`tests/cli/runs.test.mjs`。
- 1.2 的 revise/stop 阻断语义在 1.4 落地后已满足，新增测试为回归覆盖而非红驱动；红仅出现在夹具（`writeFrame` 覆盖问题文字）修复前。依据：`tests/cli/frame-decision.test.mjs` 三条用例运行记录。