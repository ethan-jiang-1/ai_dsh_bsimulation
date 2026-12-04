---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-536: buildProcessDetail attaches candidate PEV-C fail exception to completed reviewed phase

## 症状

在 `decision_review` 案件进入 `candidates` 阶段后，若评估通道 `pev/a` 已通过而当前候选 `candidates/C1/pev/c` 验证失败（`validation_verdict: fail`），`buildProcessDetail`（`detail=process`）将 `exception: { key: 'validation', params: { iteration: 'iter-1' } }` 挂载在已完成的 `reviewed` 阶段上，而正在阻塞/进行的 `candidates` 阶段 `exception` 为 `null`。

## 根因

`exceptionOf`（`packages/bizsim-pack/src/cockpit/process.mjs`）无条件把 `pev && pev.verdict === 'fail'` 绑定到 `phase.id === 'reviewed'`，既不判断失败是否来自候选通道 `pev/c`（`pev.lane === 'c'`），也不判断 `state.phase` 是否已进入 `candidates`（此时 `reviewed.state === 'done'`），违反 `openspec/specs/cockpit/projection/spec.md`“异常只绑定在活动阶段”的契约。

- Boundary：仍停留在 `reviewed` 阶段且 `pev/a` 失败时，异常仍绑定在 `reviewed`；`candidates` 阶段由 `pev/c` 失败触发的验证异常应只绑定在 `candidates`。
- Falsification：若 `state.phase === 'candidates'` 且 `pev/a` 通过、`pev/c` 失败时，`reviewed.exception === null` 且 `candidates.exception` 非空，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug536-"));
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nRev 100.\n");
const rd = path.join(tmp, "ws/runs/case-d"); initRun({ runDir: rd, bpPath: bp, runType: "decision_review", question: "Q?" });
const st = readState(rd); st.phase = "candidates"; st.active_candidate = "C1";
fs.writeFileSync(path.join(rd, "state.json"), JSON.stringify(st, null, 2));
fs.mkdirSync(path.join(rd, "pev/a/iter-1"), { recursive: true });
fs.writeFileSync(path.join(rd, "pev/a/iter-1/VALIDATE.md"), "# V\n\nvalidation_verdict: pass\n");
fs.mkdirSync(path.join(rd, "candidates/C1/pev/c/iter-1"), { recursive: true });
fs.writeFileSync(path.join(rd, "candidates/C1/pev/c/iter-1/VALIDATE.md"), "# V\n\nvalidation_verdict: fail\n");
const p = buildProcessDetail(rd, st);
console.log(JSON.stringify({ rev: p.phases.find((x) => x.id === "reviewed").exception, cand: p.phases.find((x) => x.id === "candidates").exception }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"rev":{"key":"validation","params":{"iteration":"iter-1"}},"cand":null}`。

## 本该红的检查

`tests/` 仅测试了 `reviewed` 阶段 `pev/a` 失败的异常绑定，未测试 `candidates` 阶段 `pev/c` 失败时的异常归属。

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
