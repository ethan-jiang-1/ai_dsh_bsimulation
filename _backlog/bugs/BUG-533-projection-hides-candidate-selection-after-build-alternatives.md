---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-533: pendingHitl hides required candidate_selection checkpoint after build_alternatives

## 症状

在 `decision_review` 案件的 `reviewed` 阶段选择 `review_route = candidates` 后，若用户记录 `candidate_selection --option build_alternatives`（尚未选出候选方案，`comparisonSet` 为空且 `state.active_candidate` 为 `null`，`state.status` 仍为 `human_review_needed`），虽然状态写入器 `decisionRejection(runDir, state, 'candidate_selection', 'select')` 明确允许继续提交选择，但 `buildProjection`（`pendingHitl`）返回 `ask.hitl = null`。前端 Brief 与 Cases 随即将案件显示为“无需人工决定”，不再列为待审批项，而推进门禁又持续卡死。

## 根因

`due(type)`（`packages/bizsim-pack/src/cockpit/projection.mjs`）对 `candidate_selection` 仅判断 `return latest.option === 'revise'`，漏掉了同样不推进候选集合的 `build_alternatives` 选项；同时 `probes/e2e/consistency.mjs` 也仅检查 `frame_run=revise` 与 `basis_authorize=revise`，未能拦截该投影与写入器的分歧。

- Boundary：已通过 `candidate_selection --option select` 选定候选集合（或确认单一候选）后，`pendingHitl` 仍应不再在 `reviewed` 阶段重复提供 `candidate_selection`。
- Falsification：若记录 `candidate_selection = build_alternatives` 后 `pendingHitl` 仍返回 `{ type: 'candidate_selection', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { appendDecision } from "./packages/bizsim-pack/src/lib/ledger.mjs";
import { decisionRejection } from "./packages/bizsim-pack/src/lib/decisions.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { pendingHitl } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
const d = fs.mkdtempSync(path.join(os.tmpdir(), "bug533-"));
const bp = path.join(d, "bp.md"); fs.writeFileSync(bp, "# BP\nX\n");
const r = path.join(d, "ws/runs/case-a"); initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
const s = readState(r); s.phase = "reviewed"; s.status = "human_review_needed"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(s, null, 2));
fs.writeFileSync(path.join(r, "decisions/DECISIONS.md"), "| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |\n| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | |\n| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |\n");
appendDecision(r, { type: "candidate_selection", option: "build_alternatives", owner: "human" });
const after = readState(r);
console.log(JSON.stringify({ status: after.status, hitl: pendingHitl(r, after), writerSelect: decisionRejection(r, after, "candidate_selection", "select") }));
fs.rmSync(d, { recursive: true, force: true });
'
```

实测输出：`{"status":"human_review_needed","hitl":null,"writerSelect":null}`。

## 本该红的检查

`probes/e2e/consistency.mjs` 与 `tests/` 仅检查了 `frame_run=revise` 与 `basis_authorize=revise`，未覆盖 `candidate_selection=build_alternatives` 后 `pendingHitl` 与 `decisionRejection` 的一致性。

## 修复编组

- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
