---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-535: buildProcessDetail marks legally closed runs blocked when prior publish failed

## 症状

当案件在未满足发布条件时曾尝试 `bsim publish`（向 `logs/checks.md` 写入 `publish | FAIL`），随后合法通过 `advance:closed PASS` 结案为 `closed_unpublished` 且具备 `deliverables/FINAL.md` 时，`buildProcessDetail`（`detail=process`）却把 `closed` 阶段渲染为 `stage: 'blocked'` 与 `exception: { key: 'gate' }`，与 `openspec/specs/cockpit/projection/spec.md` 中“已结含 `FINAL.md` 案件应摘要为已交付、不渲染阻塞”的要求相悖。

## 根因

`PHASE_LOG_GATES.closed` 包含 `'publish'` 与 `'check:trace'`，但两者均不在 `PHASE_GATES.closed` 中，导致 `markCoveredGates`（`packages/bizsim-pack/src/cockpit/process.mjs`）在 `advance:closed PASS` 时未清除 `unresolved` 中的 `'publish'`/`'check:trace'`；随后 `stageOf` 在判断 `state.status === 'closed_unpublished'` 之前先执行 `blockedByGate` 检查，把已结案件误判为 `stage: 'blocked'`。

- Boundary：仍处于未结案阶段且门禁失败的阶段保持 `stage: 'blocked'`；`closed` 阶段在 `closed_unpublished` / `accepted_working_view` 下仅当真正有当前阻断（如 missing FINAL）而非历史已覆盖 `publish` 失败时才表现对应异常。
- Falsification：若先有 `publish | FAIL` 后有 `advance:closed PASS` 的 `closed_unpublished` 案件 `phases.find(p => p.id === 'closed')` 返回 `stage: 'done'` 且 `exception: null`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug535-"));
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nRev 100.\n");
const rd = path.join(tmp, "ws/runs/case-c"); initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = readState(rd); st.phase = "closed"; st.status = "closed_unpublished";
fs.writeFileSync(path.join(rd, "state.json"), JSON.stringify(st, null, 2));
fs.writeFileSync(path.join(rd, "deliverables/FINAL.md"), "# FINAL\n");
fs.writeFileSync(path.join(rd, "logs/checks.md"), "| time | gate | result | detail |\n|---|---|---|---|\n| 2026-12-04T00:00:00Z | publish | FAIL | not presented |\n| 2026-12-04T00:01:00Z | advance:closed | PASS | ok |\n");
console.log(JSON.stringify(buildProcessDetail(rd, st).phases.find((p) => p.id === "closed")));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`"stage":"blocked","summary":{"key":"closedDelivered"},"exception":{"key":"gate"}`。

## 本该红的检查

`tests/` 仅测试了历史 `check:brief FAIL` 被 `advance:closed PASS` 清除，未测试 `publish | FAIL` 后再 `advance:closed PASS` 的 `closed_unpublished` 案件。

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
