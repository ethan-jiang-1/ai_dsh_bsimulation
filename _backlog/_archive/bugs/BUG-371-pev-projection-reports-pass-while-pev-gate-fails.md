---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-02
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-371 RED then GREEN
---

# BUG-371: projection.reliability.validation and detail=process report PEV pass while bsim check --gate pev fails

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）。

## 症状

在两条独立触发路径上，权威 CLI `bsim check --gate pev` 明确返回 **rc=1 `FAIL pev`**，但 `/bizsim/projection`、`detail=process` 与真实 Chrome DOM 均报告验证通过（`验证 通过`）：

1. **路径 A（跨 lane 迭代号错比，`case-pev-a-iter2-vs-c-iter1`）**：`pev/a` 经 `iter-1 fail → iter-2 pass`，进入 `candidates` 后 `candidates/C1/pev/c/iter-1` 为 **`fail`**。`bsim check --gate pev` 报 `FAIL pev`；但 `projection.reliability.validation` 返回 `{"verdict":"pass","iteration":"iter-2","lane":"a","state":"pass"}`，`detail=process` `pev` 返回 `{"iteration":"iter-2","verdict":"pass"}`，DOM 显示 `验证 通过`。
2. **路径 B（多候选集合后项覆盖前项失败，`case-candidates-mixed-verdict`）**：已确认比较集 `A1,B1,C1` 中 `A1/pev/c/iter-1 = fail`、`B1 = pass`、`C1 = pass`。`bsim check --gate pev` 报 `FAIL pev`；但 `projection.reliability.validation` 返回 `{"verdict":"pass","iteration":"iter-1","lane":"c","candidate":"C1","state":"pass"}`，DOM 显示 `验证 通过`。

预期行为出处：`packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkPev` 要求比较集中每个成员最新迭代均为 `pass`）；`openspec/specs/cockpit/projection/spec.md`。

## 根因

- **trigger**：（A）`pev/a` 迭代号高于 `candidates/C1/pev/c`（如 `pev/a/iter-2=pass` 与 `candidates/C1/pev/c/iter-1=fail`）；或（B）多候选比较集（如 `A1,B1,C1`）中前项 `A1/pev/c/iter-1=fail` 而后项 `B1`/`C1` 为 `pass`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs::latestValidation` 与 `packages/bizsim-pack/src/cockpit/process.mjs::pevIterations` 各自跨 lane 仅按 `iter-<n>` 数值大小比较并在同迭代号上用后项无条件覆盖前项，未像权威门禁 `gates/pev.mjs::checkPev` 一样按 lane 各自取最新迭代并以 fail 优先（且候选 `c` lane 优先于早期 `a` lane）。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs::selectLatestPevLane`（单一共享 PEV 汇总器）与 `packages/bizsim-pack/src/cockpit/process.mjs::readPev`。
- **boundary**：全 pass 的单/多候选案件和仅含 `pev/a` 的案件仍报告对应最新 pass 迭代。
- **falsifier**：反向补丁撤回 fail-first + lane 优先的 `selectLatestPevLane`，路径 A 与路径 B 回归立刻误报 `pass` 变红。

## 复现

```sh
node --test --test-name-pattern="PEV projection and process report fail when candidate pev/c fails behind higher pev/a iter or earlier set member fails" tests/lib/cockpit/cockpit-process.spec.mjs
```

## 本该红的检查

- **space**：投影校验测试未覆盖 `pev/a iter-2 pass + pev/c iter-1 fail` 与多候选比较集混合 pass/fail 场景；`consistency.mjs` 也未核对 `reliability.validation` 与各活动 lane 最新迭代。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-369-review-route-stop-offers-unacceptable-h2
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (archived in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: PEV projection and process report fail when candidate pev/c fails behind higher pev/a iter or earlier set member fails
- 边界保持绿：单/多候选全 pass 与仅 `pev/a` pass 既有回归保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="PEV projection and process report fail when candidate pev/c fails behind higher pev/a iter or earlier set member fails" tests/lib/cockpit/cockpit-process.spec.mjs` -> FAIL (`AssertionError: Path A reliability.validation hid fail: {"verdict":"pass","iteration":"iter-2","lane":"a","state":"pass"}`)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-371-pev-projection-reports-pass-while-pev-gate-fails`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -200,10 +200,6 @@ export function selectLatestPevLane(runDir, state, errors, { maxDirs = 50, maxFi
   if (inspected.length === 0) return null;
-  const candidateLanes = inspected.filter((entry) => entry.lane === 'c');
-  const assessmentLanes = inspected.filter((entry) => entry.lane === 'a');
-  const failingCandidate = candidateLanes.find((entry) => entry.verdict !== 'pass');
-  if (failingCandidate) return failingCandidate;
-  const failingAssessment = assessmentLanes.find((entry) => entry.verdict !== 'pass');
-  if (failingAssessment) return failingAssessment;
-  const pool = candidateLanes.length > 0 ? candidateLanes : assessmentLanes;
-  return pool.reduce((best, entry) => (entry.iterationNum >= best.iterationNum ? entry : best), pool[0]);
+  return inspected.reduce(
+    (best, entry) => (!best || entry.iterationNum > best.iterationNum || (entry.iterationNum === best.iterationNum && entry.lane === 'c') ? entry : best),
+    null,
+  );
 }
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`
- 回归测试：`tests/lib/cockpit/cockpit-process.spec.mjs`
- 删掉了哪份事实副本或调用者义务：删除 `process.mjs` 里重复的 `candidateLaneIds` / `pevIterations`，与 `projection.mjs` 共享单一 `selectLatestPevLane`（各 lane 独立取最新迭代、fail-first、候选 `c` 优先于评估 `a`）。
- 权威门禁对照：`packages/bizsim-pack/src/lib/gates/pev.mjs`
