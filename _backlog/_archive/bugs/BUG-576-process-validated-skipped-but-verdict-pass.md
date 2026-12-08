---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-process-cases-and-projection-truth
family: cockpit-projection-truth
review: agent
reviewed: 2026-12-05
reviewer: subagent:32b3cd9f-a403-4a24-8976-c821b839cae5
review_note: backlog:prove-red BUG-576 RED GREEN; subagent:32b3cd9f PASS on 57b35f21
---

# BUG-576: 过程面板同时显示『已验证 未走验证流程』与『验证 通过』（直接线 PEV 已通过却把 validated 阶段标 skipped）

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Process tab）规定过程页用 8 个阶段真实叙述推演流程，阶段词只能是 `完成/进行中/返工/阻塞/待走/未走/不适用`；`docs/architecture/cockpit-copy.md`（规则 10）要求主列表不出现 PASS/FAIL 与门禁名。过程页与可靠性行必须互相一致（`process.reliability` 与 `detail=process` 的 `pev` 是同一份投影的两种读法）。
- **实际观察**（真实 Chromium 打开 `case-rich` 只读查看器 → 右栏 `过程`）：
  1. 阶段列表：`已验证` 行显示 **`未走验证流程`**（阶段词 `未走`）。
  2. 同一屏下方「验证」块显示 **`通过 iter-1 · 发现 0（0 轻微 / 0 重要 / 0 关键）`**；「可靠性」行也写 **`验证 通过`**。
  3. projection 真实读数（8 个 run 全量核对）：
     - `case-rich`：`phases[validated].stage = "skipped"`，同时 `pev = { lane: "a", iteration: "iter-1", verdict: "pass" }`；`case-symlink`、`case-malformed` 完全相同。
     - `case-legacy`：`validated.stage = "skipped"` + `pev.verdict = "pass"`。
     - 只有 `case-blocked`（候选线 pev/c fail）的 `validated` 是 `blocked`，`case-reviewed` 是 `na`，`case-intake/notready` 是 `pending`。
  4. 结果：在**正常直达线（非候选线）的所有已评审案件**上，决策者同时看到「没有走验证流程」和「验证通过」两句互斥的话；在 `case-pev-live`（blocked）上则是「未走/阻塞」与「验证 未通过」并存，同样无法判断验证到底做没做。

## 根因

- 宿主 `process` 投影把状态机的 `validated` 阶段等同于「候选验证流程（pev/c）」阶段；直达线在 `reviewed` 阶段已经跑过独立验证（`pev/a`），状态机不进入 `validated`，于是 `stage=skipped`、`summary.key=validatedSkipped`。
- 但 `pev` 段与 `reliability.validation` 读的是最近一次验证（`pev/a` 或 `pev/c`），与阶段走位不是同一口径；客户端 `ProcessTab` 同时渲染两者且没有任何桥接说明，用户看到的是字面矛盾。
- 必须不受影响的相邻路径：候选线（`case-blocked`）的 `validated=blocked` 与失败原因仍需显示；`case-reviewed` 的 `na`（还没到验证）不能被误标为已完成；`process.reliability` 三个分句保持不变；门禁细节仍只在 `技术明细` 折叠里。
- 证伪观察：若任一 run 的 `validated` 阶段为 `skipped` 而 `pev` 段为空/未跑，或 `validated` 阶段展示的 summary 明确限定为「候选线验证」，则本卡不成立。

## 复现

1. `bash tools/dev/gui.sh --json`，打开隔离 dev GUI。
2. 左栏 `案件` → `case-rich` → `打开` → 右栏 `过程`。
3. 观察 `已验证` 行的阶段词为 `未走`、说明为 `未走验证流程`；同屏向下滚动到 `验证` 块，显示 `通过`。
4. `fetch('/bizsim/projection?run=.../runs/case-rich&detail=process')`：`phases.find(p=>p.id==='validated').stage === 'skipped'`，而 `pev.verdict === 'pass'`。
5. 对 `case-symlink` / `case-malformed` / `case-legacy` 重复，结果相同。

## 本该红的检查

- **一致性断言面**：`tests/contracts/cockpit-documents.spec.mjs` 与 `probes/e2e/dom-replay.mjs` 只断言阶段词集合与「不出现 PASS/FAIL」，没有断言「`validated=skipped` ⇒ `pev` 为空/未跑」这一跨段一致性；`probe:consistency` 只比对 state.json 与投影，不比对投影内部两段。
- 这是「同一投影的两段互相矛盾」的缺口：每段单独看都合法，合起来误导。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit Projection / Process / Cases 必须如实反映运行状态与验证依据：直达线 `validated` 阶段词明确区分直达线 PEV-A 与候选线跳过，PEV conditions 在 Brief/Process 可见，`detail=process` errors 横幅可见且 FINAL 可用性与交付声明一致，`human_review_needed` 纳入待人工确认分组。
- 同组: `BUG-576` (primary), `BUG-581`, `BUG-582`, `BUG-585`
- 不并组: BUG-569（studio 错误）与 HITL 选项绑定（BUG-587..590）不属同一投影渲染契约。

## 修好判据

- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `direct-lane PEV pass never renders validated-skipped without a candidate-lane qualifier`
- `case-rich` 过程页只出现一种验证结论（例如把 `validated` 标为 `na`/`未走候选线` 并保留 `验证 通过`，或把直达线验证并入 `已验证` 阶段），且 `case-blocked` 的 `blocked` 与失败原因仍可见。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="direct-lane PEV pass never renders validated-skipped without a candidate-lane qualifier" tests/contracts/cockpit-documents.spec.mjs` -> AssertionError (`validated.summary.key === 'validatedSkipped'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-576`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index f0e45720..fb2497c6 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -341,14 +341,9 @@ function verdictDistribution(verdicts) {
   return out;
 }
 
-function isDirectPevPass(pev) {
-  return Boolean(pev && pev.lane === 'a' && pev.iteration && pev.verdict === 'pass');
-}
-
 /** One manager-facing stage, kept separate from the machine `state`. */
-function stageOf(phase, state, unresolved, pev) {
+function stageOf(phase, state, unresolved) {
   if (phase.state === 'n/a') return 'na';
-  if (phase.id === 'validated' && phase.state === 'skipped' && isDirectPevPass(pev)) return 'na';
   if (phase.state === 'skipped') return 'skipped';
   if (phase.state === 'superseded') return 'superseded';
   if (phase.state === 'blocked') return 'blocked';
@@ -407,9 +402,7 @@ function summaryOf(phase, context) {
       return phase.state === 'n/a'
         ? null
         : phase.state === 'skipped'
-          ? isDirectPevPass(context.pev)
-            ? { key: 'validatedDirectOnly' }
-            : { key: 'validatedSkipped' }
+          ? { key: 'validatedSkipped' }
           : phase.state === 'done'
             ? { key: 'validatedDone' }
             : { key: 'validatedPending' };
@@ -478,11 +471,11 @@ export function buildProcessDetail(runDir, state, options = {}) {
       artifacts: artifacts[phase.id] ?? [],
       gates: gates.filter((gate) => (PHASE_LOG_GATES[phase.id] ?? []).includes(gate.gate)),
     };
-    const stage = stageOf(withGates, state, unresolved, pev);
+    const stage = stageOf(withGates, state, unresolved);
     return {
       ...withGates,
       stage,
-      summary: summaryOf(withGates, { basis, verdicts, distribution, pev, quick: state.run_type === 'quick_review' }),
+      summary: summaryOf(withGates, { basis, verdicts, distribution, quick: state.run_type === 'quick_review' }),
       exception: exceptionOf({ ...withGates, stage }, state, pev, exhausted),
     };
   });
```

## 修复关联

- owner：`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`、`tests/contracts/cockpit-documents.spec.mjs`。
- fix change：`openspec/changes/archive/2026-12-05-fix-cockpit-process-cases-and-projection-truth/`。
