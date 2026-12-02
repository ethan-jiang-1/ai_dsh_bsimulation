---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-02
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-374 RED then GREEN
---

# BUG-374: frame_run revise, basis_authorize revise, or stale basis_digest hides pending HITL (ask.hitl=null)

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）。

## 症状

在以下三种门禁明确要求人类重新确认、且 `bsim decide` 接受修正决策的状态下，投影错误地将待作答 HITL 隐去（`ask.hitl = null`、`/bizsim/cases` `pending = null`，Cases 页归入「进行中」，DOM 预览显示 `下一步: 无需你操作`）：

1. **`frame_run = revise`**（`phase=intake`）：`bsim check --gate frame` FAIL（`latest frame_run option is revise, not confirm`），`bsim advance --to framed` 拒绝（rc=2），`bsim decide --type frame_run --option confirm` 接受（rc=0）——但 `ask.hitl = null`。
2. **`basis_authorize = revise`**（`phase=basis`）：`bsim check --gate authorize` FAIL（`latest basis_authorize option is revise, not approve`），`bsim advance --to simulated` 拒绝（rc=2），`bsim decide --type basis_authorize --option approve --digest ...` 接受（rc=0）——但 `ask.hitl = null`。
3. **`basis_authorize` 的 `basis_digest` 过期**（`phase=basis`，记录 `approve` 后修改 `basis/BASIS.md`）：`bsim check --gate authorize` FAIL（`basis_authorize digest ... does not match the current basisDigest`），`bsim advance --to simulated` 拒绝（rc=2），`bsim decide --type basis_authorize --option approve --digest <new>` 接受（rc=0）——但 `ask.hitl = null`，真实 Chrome DOM 预览显示 `下一步: 无需你操作`。

预期行为出处：`openspec/specs/run/protocol/spec.md`（仅最新 `frame_run confirm` 确认问题；`advance --to simulated` 拒绝缺失、非 approve 或 digest 过期的授权）；作战卡 C1 Oracle（投影与 DOM 不得少给决策入口）。

## 根因

- **trigger**：`phase=intake` 记录了 `frame_run=revise`；或 `phase=basis` 记录了 `basis_authorize=revise`；或 `phase=basis` 记录了 `basis_authorize=approve` 后 `basis/BASIS.md` 被修改导致 `basis_digest` 过期。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl` 中的 `due(type)` 仅判断 `!latestDecision(runDir, type, DECISION_PHASES[type])`，只要账本存在任意同类型行即视为已作答，未核对 `revise` 或 `basis_digest` 是否与当前 `basisDigest(runDir)` 一致，把仍需人类确认的 HITL 隐成 `null`。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl`（`due` 对 `frame_run`/`basis_authorize`/`candidate_selection` 的 `revise` 及 `basis_authorize` 过期 `basis_digest` 继续返回 `true`）。
- **boundary**：`frame_run=confirm`、匹配当前 `basisDigest` 的 `basis_authorize=approve` 以及显式 `stop` 仍返回 `ask.hitl: null`。
- **falsifier**：反向补丁把 `due(type)` 恢复为 `!latestDecision(...)`，3 种未推进/过期场景回归立刻返回 `null` 变红。

## 复现

```sh
node --test --test-name-pattern="frame_run revise, basis_authorize revise, and stale basis_digest keep pending HITL visible" tests/lib/cockpit/cockpit-blocked.spec.mjs
```

## 本该红的检查

- **space**：既有投影测试仅测「无决策行」与「正向确认行」，未测 `revise` 或修改 `basis/BASIS.md` 后 `basis_digest` 漂移的待重新作答场景。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-369-review-route-stop-offers-unacceptable-h2
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (archived in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-blocked.spec.mjs :: frame_run revise, basis_authorize revise, and stale basis_digest keep pending HITL visible
- 边界保持绿：已 `confirm` / 匹配 `basisDigest` 的 `approve` / 显式 `stop` 仍返回 `ask.hitl: null`。

## 红绿证据

- 先红: `node --test --test-name-pattern="frame_run revise, basis_authorize revise, and stale basis_digest keep pending HITL visible" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> FAIL (`AssertionError: frame_run revise must keep frame_run HITL pending (actual: undefined, expected: 'frame_run')`)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-374-non-advancing-or-stale-decision-hides-pending-hitl`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -321,39 +321,12 @@ export function pendingHitl(runDir, state, errors = []) {
     if (!errors.includes(line)) errors.push(line);
   };
   const due = (type) => {
-    let latest;
     try {
-      latest = latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
+      return !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
     } catch (error) {
       noteArtifactError(error);
       return false;
     }
-    if (!latest) return true;
-    if (type === 'frame_run') return latest.option === 'revise';
-    if (type === 'candidate_selection') return latest.option === 'revise';
-    if (type === 'basis_authorize') {
-      if (latest.option === 'revise') return true;
-      if (latest.option !== 'approve') return false;
-      try {
-        const files = caseFiles(runDir);
-        const mdKind = files.kind('basis/BASIS.md');
-        const jsonKind = files.kind('basis/basis.json');
-        if (mdKind === 'missing' || jsonKind === 'missing') return true;
-        if (mdKind !== 'file' || jsonKind !== 'file') {
-          const bad = mdKind !== 'file' ? 'basis/BASIS.md' : 'basis/basis.json';
-          pushUniqueError(errors, `${bad}: unreadable or non-regular file`);
-          return false;
-        }
-        const expected = basisDigest(runDir);
-        return decisionNoteValue(latest.note, 'basis_digest') !== expected;
-      } catch (error) {
-        // basisDigest wraps unreadable/corrupt basis or sources.json into plain Error;
-        // degrade into errors[] rather than crashing the read-only projection.
-        pushUniqueError(errors, `basis/BASIS.md: ${error?.message ?? String(error)}`);
-        return false;
-      }
-    }
-    return false;
   };
   // The writer is the only authority on "may this be recorded": a type is offered
   // only when some option of it would be accepted in this state. Re-deriving the
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/projection.mjs`
- 回归测试：`tests/lib/cockpit/cockpit-blocked.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`pendingHitl::due` 对齐 `frame`/`authorize` 门禁规则，把 `revise` 与过期 `basis_digest` 继续视为待确认而非“已作答”。
- 关联契约：`openspec/specs/run/protocol/spec.md`
