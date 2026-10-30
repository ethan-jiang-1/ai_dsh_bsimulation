# BizSim Journey 低成本实验记录

## 原型

`runtime/prototypes/bizsim-decision-flow-prototype.html` 是本地 gitignored HTML；无需服务端，所有状态只在浏览器内存。它探索用户策略和状态边界，不是生产实现的模拟器。

## 原型假设与限制

- question 单字段/pending 和 H1/H2 mapping 都是 UI/reducer 假设；原型没有写 RUN.md 或 decision ledger。候选授权也是待定 carrier 的原型假设：当前 `frame_run` 没有 authorization option/field，prototype checkbox 不能算生产 H0 授权证据。
- 候选路径体现“先 H0 授权，再让用户看到 draft 并于 H1 确认完整 set，之后才比较/验证”。这符合已确认策略，但与当前 candidate skill 的 H1 route 后建 PLAN 不同；proposal 需安排迁移到先展示、再确认的 protocol 顺序。
- 无候选 `decision_review finalize` 当前 CLI 仅接受 H2 `adopt`。原型不证明 revise/alternative/reject 可写入；若 walkthrough 将单方案 H2 改为 revise/reject，那只是交互占位，不是生产可用闭环。
- 条件核验动作只翻转原型 boolean，不读取任何证明；不得视为证据已核验。生产策略要求满足 guard 前不得执行/采纳，当前 BizSim gate 不 enforce 这条规则。

## 本轮已执行的模型自测

- 最新 inline script `node --check`：通过。
- 最新一次实际执行的 guided paths reducer trace：`single` 到 published，`authorized` 全组两候选各自 PEV-C pass 后 H2/publish，`mixed` 在 preflight 拒绝创建，`critical` 落入 `insufficient_evidence`/H1 stop，`pevFail` 以每候选 PLAN revision/PEV iteration/verdict history 记录 fail→revision→retry pass→全组 pass→H2 adopt：均走到预期状态。该证据只说明本地 reducer path，没有 DOM/browser 操作或真实文件操作。
- Updated in-memory reducer sequence：关键缺口下无 guard 的 `go` 被拒；无 guard 的 `conditional_go` 被拒；条件标为 verified 前 adopt 被拒；原型核验后单方案 adopt → FINAL → present → publish：通过。
- Candidate hypothesis path（prototype 内存 boolean 模拟 H0 authorization；生产授权仍需可审计字段）：未授权 draft 被拒；授权后 draft → review → 一张 H1 composite answer 确认 2 个候选 → 原型同标准全组对照 → 两个候选各自记录 PEV-C pass → H2 adopt：prototype reducer 通过（生产多候选 PEV ledger/gate 尚未实现）。最新 trace 验证首项 pass/另一项 verdict 缺失时 H2 被拒；PEV-C fail 时 H2 被拒且未登记 PLAN revision-ready 时 retry 被拒；prototype 将 PLAN revision 序号加一、重试并为新版本记录 pass、全组当前版本都 pass 后 H2 才通过。四个候选 cap refusal 由前次 reducer trace 验证。
- Fail recovery prototype uses the approved policy path: failed candidate -> owner revision counter increments in memory -> root Lead confirms the unchanged complete set in a new H1 answer -> the whole set is re-compared and every current PLAN revision is revalidated. The reducer does not modify PLAN files, compute digests, or write PEV artifacts; `planRevision` is only an in-memory integer. Product policy is fixed at two retries per candidate; P-22 implementation mapping remains for durable row ids, digest update order, retry counters, and how the existing blocked lifecycle reopens H1. No candidate may be removed/replaced in this run.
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
2. 产品策略已明确逐一 PEV-C；剩余模型实验聚焦 P-20：每个 PLAN digest/iteration/result 的绑定，failed PEV 后的 revision owner、retry limit 与显式移出 comparison set 的用户决定及 H2/FINAL 映射。再测试未授权草拟、未确认不得比较、候选 >3、遗漏/失败 PEV 不得 H2、guard 未核验不得 adopt、no-candidate 四态 H2。
3. 再对 New Simulation wireframe 做三种信息架构版本；完成 5 位目标用户的 30 秒复述测试。
4. 在 change boundary 统一后，才做真实 BP DSH walkthrough，记录 human vs operator evidence 和 session/case linkage。

## 实现阶段的实测发现（2026-10-30，非 reducer 证据）

1. **`session/created` 早于日志落盘**：真实 headless 与 GUI 运行都显示，事件触发时 `attachSession` 读不到日志（`log not found`）。只在 created 上挂接会永久 unlinked；改为「首个 `session/event` 补挂一次」后，真实 GUI 轮次里 case 被自动挂接，`bsim check --gate trace` PASS。
2. **只读投影会说谎**：重试用尽的 case 仍显示 `candidate_disposition` 四选项 + `refusals: []` + `ready_with_gaps`，`deriveCompass` 也仍写「record candidate_disposition; write FINAL」。人类照此操作必然撞 CLI 硬拒绝。已修：`pendingHitl` 返回 `blocked`（无选项）+ 原因，`refusal()` 披露，compass 由 `routeExhausted()` 事实驱动改口。
3. **headless profile 与 Web profile 的凭据路径不同**：headless 走 `deepseek-official` 缺 key 直接失败；bizsim Web profile 经可用路由（GUI 显示 DeepSeek-V4.1-Flash）能完成真实轮次。live 验证应优先用 Web profile。
4. **Workspace registry 的结构必须完整**：手写行缺 `createdAt`/`updatedAt` 会让工作区列表永久停在「正在加载工作区…」——这是环境数据契约，不是产品缺陷。
