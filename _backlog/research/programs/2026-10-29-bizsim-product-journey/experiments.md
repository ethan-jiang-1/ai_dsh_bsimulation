# BizSim Journey 低成本实验记录

## 原型

`runtime/prototypes/bizsim-decision-flow-prototype.html` 是本地 gitignored HTML；无需服务端，所有状态只在浏览器内存。它探索用户策略和状态边界，不是生产实现的模拟器。

## 原型假设与限制

- question 单字段/pending 和 H1/H2 mapping 都是 UI/reducer 假设；原型没有写 RUN.md 或 decision ledger。候选授权也是待定 carrier 的原型假设：当前 `frame_run` 没有 authorization option/field，prototype checkbox 不能算生产 H0 授权证据。
- 候选路径尝试体现“先 H0 授权，再由人确认草案集合，之后才进入 candidates 比较/验证”。这是符合已确认用户策略的实验顺序，但它**不同于当前 candidate skill 的 H1 route 后建 PLAN**，protocol owner 尚未决定迁移方式。
- 无候选 `decision_review finalize` 当前 CLI 仅接受 H2 `adopt`。原型不证明 revise/alternative/reject 可写入；若 walkthrough 将单方案 H2 改为 revise/reject，那只是交互占位，不是生产可用闭环。
- 条件核验动作只翻转原型 boolean，不读取任何证明；不得视为证据已核验。生产策略要求满足 guard 前不得执行/采纳，当前 BizSim gate 不 enforce 这条规则。

## 本轮已执行的模型自测

- 最新 inline script `node --check`：通过。
- Updated in-memory reducer sequence：关键缺口下无 guard 的 `go` 被拒；无 guard 的 `conditional_go` 被拒；条件标为 verified 前 adopt 被拒；原型核验后单方案 adopt → FINAL → present → publish：通过。
- Candidate hypothesis path：未经 H0 authorization 的 draft 被拒；授权后 draft → review → 单张 H1 composite answer 确认 2 个候选 → 原型全组对照 → 人选择一个 PEV-C target → H2 adopt：通过。四个候选触发 cap rejection。
- `git check-ignore runtime/prototypes/bizsim-decision-flow-prototype.html`：通过（原型被 runtime ignore 规则排除，不进产品包）。
- 这些断言只覆盖 prototype reducer。H0 authorization carrier、H1 composite mapping、comparison semantics、evidence verification 都不是生产实现；没有真人用户、真实 BP、DSH Host/Client 或模型 session 参与。

## 研究发现

1. **Question state 尚未从 frame_run 派生。** 当前 `readQuestion()` / `bsim list` 仅检查 RUN.md question 是否空白/TBD。要实现 P-06，必须在 OpenSpec 中改变解释，并让 CURRENT、Cases、list、frame gate 同步。
2. **候选授权/确认 carrier 缺失。** H0 的 ledger options 无 authorization field；当前 candidate skill 在 H1 route 后再建 PLAN。必须找到审计可见的 H0 授权记录，以及“人先确认候选，才进入比较”的 checkpoint mapping。
3. **candidate_selection projection phase 错位。** Spec/ledger 允许写在 `reviewed`，projection 却在 `candidates` 提示 pending；目前未发现生产 ask card producer。
4. **单方案 H2 不能按四选项闭环。** Ledger 无 active candidate 时只允许 H1 finalize + H2 adopt；deliver skill/FINAL enum 又宣称支持四种 disposition。需修规范/CLI 或提供 no-adopt 的合法恢复路径。
5. **critical-gap recommendation 和 action guard 没有结构 enforcement。** Schema 有 recommendation/conditions，但没有关键缺口绑定、验证凭据和执行阻断 gate。单靠 prompt/文案/原型 checkbox 不足以满足 P-05。
6. **max-3 目前是产品策略，不是当前 gate。** 当前 `state.active_candidate` / candidate lane 流程每次只关联一个 active candidate；spec 尚无比较集合上限或 baseline counting contract。

## 下一步实验

1. 先让产品 owner review `review-plan.md`，决定 H0 authorization carrier、候选确认必须早于比较的时序和 no-candidate H2 行为。
2. 按选定时序调整 logic prototype，独立测试拒绝路径：未授权草拟、未确认比较、候选 >3、条件未核验采纳、无候选 H2 revise/reject。
3. 再对 New Simulation wireframe 做三种信息架构版本；完成 5 位目标用户的 30 秒复述测试。
4. 在 change boundary 统一后，才做真实 BP DSH walkthrough，记录 human vs operator evidence 和 session/case linkage。
