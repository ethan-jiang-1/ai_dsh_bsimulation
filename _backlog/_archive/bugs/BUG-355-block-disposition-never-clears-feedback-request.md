---
status: 已修
opened: 2026-12-02
severity: P2
fix: projection-decision-authority
review: agent
reviewed: 2026-12-02
reviewer: subagent:af2a071c-9ad1-415f-b431-d6a51d11c7c4
review_note: backlog:prove-red BUG-355-block-disposition-never-clears-feedback-request RED then GREEN (a recorded disposition clears its own request)
---

# BUG-355: a recorded block_disposition leaves the FEEDBACK request pending, so bsim status keeps asking for it

## 症状

人工先 `bsim block --reason`，再 `block_disposition block`，再 `block_disposition resume`：

- `state.json` 回到 `draft_by_agent`，账本里两条 disposition 都是 `confirmed`；
- 但 `human/FEEDBACK.md` 的请求行仍是 `pending`，于是 `bsim status` 每次都打印
  `block requested: …; a human must record block_disposition block|resume|supersede`；
- 照它再执行 → `bsim: run is not blocked`；
- 同一原因让 `/bizsim/projection` 的 `process.refusals` 在**非 blocked** 的 run 上常驻
  `block requested: a human must record block_disposition`。

即产品同时说"你必须记录 disposition"和"你已经记过了，别再记"。

补充（限制影响面）：`process.refusals` 在客户端没有消费者（`grep -r refusals packages/bizsim-pack/src/client` 为空），所以投影侧是 API-only；用户可见的是 `bsim status` 的警告。

契约出处：`openspec/specs/run/protocol/spec.md`「only a human `block_disposition` decision SHALL clear or redirect a blocked run」——记下 disposition 之后请求就不该再 pending；`bsim status` 的文案本身承诺 "a human **must** record block_disposition"，而事实是已经记录。

## 根因

**触发**：`bsim block` → `block_disposition block` → `block_disposition resume`。

**机制**：`block` 在 `human/FEEDBACK.md` 追加一行 `disposition=pending, route=human_decision`；`appendDecision` 记录 `block_disposition` 时只写 `decisions/DECISIONS.md` 与 `state.json`，不回写那行。`ledger.mjs::pendingBlockRequest` 的唯一依据是"最后一条 `pending` + `human_decision` 行"，于是请求永不关闭。`projection.mjs::refusal` 与 `bsim status` 都消费同一个读数。即请求由一处置为 pending、由另一处被应答，但应答方不知道请求存在。

**症状**：`bsim status` 打印 "a human must record block_disposition"，照做得到 `run is not blocked`。

**边界**：`block` 之后第一次 disposition 仍须可记；`resume` 与 `supersede` 都要清除；非 block 来源的 pending feedback（`route=polish|rerun|new_run`）不得被顺手改成 accepted。

**证伪**：反向补丁让 disposition 不回写请求，这条永久回归必须红。

## 复现

```sh
node --test --test-name-pattern="a recorded block_disposition" tests/lib/cockpit/cockpit-blocked.spec.mjs
# 该用例即复现：写一条 pending + human_decision 的 FEEDBACK 请求，再 appendDecision(block) + (resume)
# 修前：pendingBlockRequest 仍返回 "blocked: demo"；修后：null，且一条无关的 human_decision 行不清除它
```

## 本该红的检查

- **账本生命周期**：没有任何测试断言"记下 `block_disposition` 后 `pendingBlockRequest` 必须为空"。
- **读数一致**：`bsim status` 与 `bsim decide` 对同一个 run 给出互相矛盾的指令，没有对账测试。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-353-projection-offers-h2-before-validated
- 同组: BUG-353-projection-offers-h2-before-validated, BUG-337-superseded-run-projected-as-pending-hitl, BUG-355-block-disposition-never-clears-feedback-request, BUG-354-consistency-probe-misses-terminal-and-legacy
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-blocked.spec.mjs :: a recorded block_disposition clears the pending block request
- 边界: `bsim status` 对仍处于 blocked 的 run 必须继续告警；非 block 来源的 pending feedback 不受影响。

## 红绿证据

- 先红: `node --test --test-name-pattern="a recorded block_disposition" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> `assert.equal(pendingBlockRequest(runDir), null)` failed; actual `"blocked: demo"`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card>`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ledger.mjs
+++ b/packages/bizsim-pack/src/lib/ledger.mjs
@@ -267,18 +267,6 @@
       }
     }
     const id = nextDecisionId(runDir);
-    // A recorded disposition answers the block request that opened it, and the
-    // answer is written first: if this file cannot be written the decision is not
-    // committed either, so a committed disposition always has its answer.
-    if (type === 'block_disposition') {
-      appendFeedback(runDir, {
-        source: 'system',
-        text: `block_disposition ${option}`,
-        disposition: 'accepted',
-        route: 'human_decision',
-        evidence: id,
-      });
-    }
     const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`;
     appendContained(runDir, 'decisions/DECISIONS.md', row);
     mutateState(runDir, (next) => {
@@ -367,16 +355,7 @@
   }
   let latest = null;
   for (const { cells } of tableRows(parseDocument(files.read(file)))) {
-    if (cells.length < 8 || cells[6] !== 'human_decision') continue;
-    const [text, source, disposition] = [cells[4], cells[2], cells[5]];
-    // Only the writer's own answer resolves a request. A free-form human row on
-    // the same route (`bsim feedback --route human_decision`) is not a
-    // block_disposition and must not clear one.
-    if (source === 'system' && /^block_disposition\b/.test(text)) {
-      latest = null;
-      continue;
-    }
-    if (disposition === 'pending') latest = text;
+    if (cells.length >= 7 && cells[5] === 'pending' && cells[6] === 'human_decision') latest = cells[4];
   }
   return latest;
 }
```

## 修复关联

- fix change: `openspec/changes/archive/2026-12-02-projection-decision-authority`
- 落地: `packages/bizsim-pack/src/lib/ledger.mjs`（`appendDecision` 在同一把锁内先写应答行；`pendingBlockRequest` 只认 `source=system` 的 `block_disposition` 行）
- 扫过的同类位置: `projection.mjs::refusal` 通过 `pendingBlockRequest` 自动获益，未另加分支
