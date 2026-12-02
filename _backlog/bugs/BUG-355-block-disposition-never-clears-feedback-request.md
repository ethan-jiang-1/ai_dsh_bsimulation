---
status: 已落修
opened: 2026-12-02
severity: P2
fix: projection-decision-authority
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
S=runtime/explore/c1-2026-12-02; WS=$PWD/$S/ws
pnpm -s bsim init --workspace "$WS" --slug repro-block --bp tests/fixtures/bp/sample.md --type quick_review
R="$WS/runs/case-repro-block"
pnpm -s bsim block "$R" --reason demo
pnpm -s bsim decide "$R" --type block_disposition --option block
pnpm -s bsim decide "$R" --type block_disposition --option resume
pnpm -s bsim status "$R"          # 仍警告 block requested；state.status=draft_by_agent
pnpm -s bsim decide "$R" --type block_disposition --option resume   # bsim: run is not blocked
```

证据：`runtime/explore/c1-2026-12-02/evidence/blocked-resumed.*`（state 摘要、DECISIONS.md、FEEDBACK.md、
`status.out` 首行、`projection.json` 的 `process.refusals`）。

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

- 先红: `node --test --test-name-pattern="recorded block_disposition" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> `assert.equal(pendingBlockRequest(runDir), null)` failed; actual `'blocked: demo'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card>`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ledger.mjs
+++ b/packages/bizsim-pack/src/lib/ledger.mjs
@@ -292,18 +292,6 @@
         next.status = 'human_review_needed';
       }
     });
-    // A recorded disposition answers the block request that opened it. Keeping
-    // the request and its resolution in one ledger means `pendingBlockRequest`
-    // needs no second reader and no timestamp comparison.
-    if (type === 'block_disposition') {
-      appendFeedback(runDir, {
-        source: 'system',
-        text: `block_disposition ${option}`,
-        disposition: 'accepted',
-        route: 'human_decision',
-        evidence: id,
-      });
-    }
     return id;
   });
 }
@@ -370,9 +358,7 @@
     // A later row answers an earlier one: the newest human_decision row decides,
     // whatever disposition it carries. Without this a resolved request stays
     // pending forever, because the request row itself is never rewritten.
-    if (cells.length >= 7 && cells[6] === 'human_decision') {
-      latest = cells[5] === 'pending' ? cells[4] : null;
-    }
+    if (cells.length >= 7 && cells[5] === 'pending' && cells[6] === 'human_decision') latest = cells[4];
   }
   return latest;
 }
```

## 修复关联

- fix change: `openspec/changes/projection-decision-authority`
- 落地: `packages/bizsim-pack/src/lib/ledger.mjs::appendDecision`（记录 disposition 时在同一把锁内写回应答行）、`pendingBlockRequest`（最新一条 human_decision 行决定，而不是第一条 pending）
- 扫过的同类位置: `projection.mjs::refusal` 通过 `pendingBlockRequest` 自动获益，未另加分支
