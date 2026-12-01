---
status: 已修
opened: 2026-12-01
severity: P1
fix: blocked-run-projection
review: agent
reviewed: 2026-12-01
reviewer: subagent:1cd868bf-0fd5-47a0-9059-c7f81eb14d51
review_note: backlog:prove-red BUG-333-blocked-run-presented-as-answerable RED then GREEN
---

# BUG-333: status=blocked 的案件在 GUI 里仍被当成「待你决定」并给出回答控件

## 症状

一个 `state.json` 明确记着终局阻塞的案件：

```json
{ "run_id": "case-pev-live", "phase": "validated", "status": "blocked",
  "active_decision": "DEC-003", "revision": 8 }
```

三面各说一套（2026-12-01T07:5xZ，`runtime/default-bsim-workspace/runs/case-blocked`）：

| 面 | 呈现 | 事实 |
|---|---|---|
| CLI `bsim status` | `"status": "blocked"` | 正确 |
| CLI `bsim decide --type candidate_disposition --option adopt` | `bsim: run is blocked; record block_disposition resume first`（rc=2，state 未变） | 正确拒绝 |
| GUI 案件卡 | 分组「待你决定」，阶段标签「已验证」，**无「已阻塞」标签** | 错 |
| GUI 简报 | `下一步: 待你决定：采纳决定`，并渲染回答控件 | 错 |
| `GET /bizsim/projection?run=…` | `ask.hitl.type = "candidate_disposition"`、`refusal: null` | 错 |

即：**GUI 请用户回答一个 CLI 明确拒绝的动作**。用户按界面建议点下去，只会撞上 CLI 的拒绝；
「已阻塞，待人工复核」这条已存在的文案（`dictionaries-zh.mjs` 的 `hitl.blocked`）在该状态下永远不可达。

## 根因

**`pendingHitl` 从不读 `state.status`**（owner：
`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl`）。它只会因为
`phase` + 「哪条决策还没记」以及「候选路线重试耗尽」两种原因给出 pending：

- `hitl.blocked` 只在 `retryExhausted(...)` 分支产生（`type: 'blocked'`）；
- 而**人工记下 `block_disposition=block`** 的终局阻塞落在第三个分支之外——此时
  `due('candidate_disposition')` 为真（因为是另一条决策线），函数返回
  `{ type: 'candidate_disposition' }`，于是：
  - `packages/bizsim-pack/src/client/surfaces/cases.mjs` 的
    `row.pending === 'blocked'` 判断不成立 → 没有「已阻塞」标签；
  - `surfaces/brief.mjs` 的 `p.ask.hitl.type === 'blocked'` 不成立 →
    显示「待你决定」并按可选路径渲染回答控件。
- `refusal()` 只看**尚未处置的** block 请求（`pendingBlockRequest`）与
  `review_route: stop`，不覆盖「已处置为 block」的终局态，所以 `refusal: null`。

证伪观察：对同一 `status: blocked` 的目录，若 `pendingHitl` 返回
`{ type: 'blocked' }`（或 `refusal` 非空），本条根因不成立。

边界（必须不受影响）：`intake`/`basis`/`reviewed` 的正常 pending 分支、
候选路线重试耗尽（仍应产出 `type: 'blocked'` + retry cap 文案）、
`status: draft_by_agent` 的正常案件、已关闭（`phase: closed`）案件的卡片分组。

## 复现

真实入口，四步：

```sh
cd <repo>
CASE=runtime/default-bsim-workspace/runs/case-blocked   # status=blocked, active_decision=DEC-003

# 1) CLI 事实
node packages/bizsim-pack/scripts/bsim/cli.mjs status $CASE | grep '"status"'
# → "status": "blocked"

# 2) CLI 拒绝回答
cp -R $CASE runtime/tmp/case-blk2
node packages/bizsim-pack/scripts/bsim/cli.mjs decide runtime/tmp/case-blk2 \
  --type candidate_disposition --option adopt
# → bsim: run is blocked; record block_disposition resume first   (rc=2)

# 3) GUI 投影（浏览器同源，或任意已开页面里执行）
fetch('/bizsim/projection?run=' + encodeURIComponent('<abs>/case-blocked'))
# → ask.hitl.type = "candidate_disposition", refusal = null

# 4) GUI 呈现：案件卡无「已阻塞」；简报写「下一步: 待你决定：采纳决定」并给回答控件
```

造这个状态的完整链（供重建 fixture）：

```sh
bsim block <case> --reason "…"                       # 记 block 请求
bsim accept-pack <case>                               # 若 pack digest 已漂移
bsim decide <case> --type block_disposition --option block --note "…"
# → state.json: status=blocked, active_decision=DEC-003
```

## 本该红的检查

`probes/e2e/journey.mjs` 的 J2/J4 早就写下了正确期望
（`tag 已阻塞`、`已阻塞，待人工复核`、`retry cap named`、`no answer control`），
但它们只能靠本地 gitignored 的 `runtime/e2e-fixtures/` 里一份**真正 blocked** 的
fixture 才跑得起来；那份 fixture 缺失后，这两条检查长期处于"没有输入"的状态，
而 `pnpm test` / `pnpm verify` 都不跑 journey，所以没有任何门禁会红。

缺失面：**可见性**（同一 run 在 CLI / projection / 卡片 / 简报四面的一致性），
以及 carry-forward：journey 依赖的 fixture 不属于任何可重建的检查输入。

## 修复编组

- 编组: solo
- 不并组: BUG-332（workspace 注册集 vs 终局阻塞投影，不同契约）

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-blocked.spec.mjs` ::
  「a terminally blocked run projects a blocked hitl and refuses answer controls」
  （`status: blocked` 时 `pendingHitl` 返回 `blocked`、`process.refusals` 非空；
  同阶段的未阻塞 run 仍给出正常 pending。）
- 必须保持绿色: `intake`/`basis` 的 pending、候选重试耗尽的 `type: 'blocked'` 文案、
  正常 `validated` 案件的 `candidate_disposition`、`closed` 案件分组、
  `tests/contracts/cockpit-cases-client.spec.mjs`。

## 红绿证据

- 先红: 反向补丁应用到 HEAD 后 `node --test tests/lib/cockpit/cockpit-blocked.spec.mjs`
  -> `not ok 1 … blocked run offered hitl.type=frame_run`（同阶段未阻塞用例仍绿）
- 后绿: 去掉补丁 -> `ok 1 … ok 2`（2/2）
- 变异: `pnpm backlog:prove-red BUG-333-blocked-run-presented-as-answerable`
- 端到端: `probes/e2e/consistency.mjs` -> 8/8 agree；`journey --only J2,J4` -> 两者全绿

```diff
diff --git a/packages/bizsim-pack/src/cockpit/projection.mjs b/packages/bizsim-pack/src/cockpit/projection.mjs
index a77d5cde..b2bcb2e2 100644
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -228,19 +228,6 @@ function processLevel(runType) {
 /** The checkpoint a human still owes, or null; exported for the cases home. */
 export function pendingHitl(runDir, state, errors = []) {
   const phase = state.phase;
-  // A run the human disposed as terminally blocked is not waiting for another
-  // answer: the CLI refuses `decide` outright ("run is blocked; record
-  // block_disposition resume first"), so presenting the phase's pending decision
-  // would invite an action the product rejects. `hitl.blocked` exists for exactly
-  // this state and was previously reachable only through the exhausted-route path.
-  if (state.status === 'blocked') {
-    return {
-      type: 'blocked',
-      phase,
-      options: '',
-      reason: 'run is blocked: record block_disposition resume to continue',
-    };
-  }
   const due = (type) => {
     try {
       return !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
@@ -290,15 +277,7 @@ export function pendingHitl(runDir, state, errors = []) {
   return null;
 }
 
-/**
- * Reasons the brief cannot be answered, in the order a reader needs them.
- * @param {string} runDir
- * @param {string[]} errors
- * @param {{ status?: string } | null} [state] the run state, when the caller has it
- * @returns {string[]}
- */
-function refusal(runDir, errors, state = null) {
-  if (state?.status === 'blocked') return ['run is blocked: record block_disposition resume to continue'];
+function refusal(runDir, errors) {
   const block = pendingBlockRequest(runDir);
   if (block) return ['block requested: a human must record block_disposition'];
   let route = null;
@@ -358,7 +337,7 @@ export function buildProjection(runDir) {
     process: {
       level: processLevel(state.run_type),
       steps: processEvidence(runDir, state),
-      refusals: refusal(runDir, errors, state),
+      refusals: refusal(runDir, errors),
       gates: phaseGates(state.run_type, state.phase),
       conditions: brief?.instrument?.validation?.conditions ?? [],
     },
```

## 修复关联

- fix change: `blocked-run-projection`
- 系统路径: `packages/bizsim-pack/src/cockpit/projection.mjs`（`pendingHitl` 的 blocked 优先
  与 `refusal` 的理由）、`tests/lib/cockpit/cockpit-blocked.spec.mjs`、
  `probes/e2e/consistency.mjs`（新增的三面一致性雷达）
- 同类位置扫过: `cockpit/process.mjs` 本来就按 `status === 'blocked'` 标记阶段，行为一致；
  `cockpit/cases.mjs` 直接消费 `pendingHitl`，无需另改
