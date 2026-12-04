---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-485: cockpit/process summaryOf reports Done while candidates or validated phase is current, blocked, or superseded

## 症状

当案件停在 `phase: 'validated', status: 'blocked'`（同理 `candidates` 处于 `'current'`/`'superseded'` 或 `validated` 处于 `'current'`/`'blocked'`/`'superseded'`）时，`buildProcessDetail` 对该阻塞阶段返回的 `summary.key` 竟为 `'validatedDone'`（过程页向用户展示“已完成验证”同时状态标签却为“已阻塞”）。

## 根因

`summaryOf`（`packages/bizsim-pack/src/cockpit/process.mjs`）对 `'candidates'` 仅分支处理 `'n/a' | 'skipped' | 'blocked' | 'pending'`，对 `'validated'` 仅分支处理 `'n/a' | 'skipped' | 'pending'`，默认 fallthrough 到 `{ key: 'candidatesDone' }` / `{ key: 'validatedDone' }`，遗漏 `'current'` / `'blocked'` / `'superseded'` 等非完成态。

- Boundary：`state === 'done'` 时保持返回 `candidatesDone` / `validatedDone`；`current` / `blocked` / `superseded` 不得宣称 Done。
- Falsification：若 `phase = 'validated', status = 'blocked'` 时 `phases.find(p => p.id === 'validated').summary.key` 不等于 `'validatedDone'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";

const tmp = fs.mkdtempSync("/tmp/proc-done-");
const runDir = path.join(tmp, "ws/runs/case-p");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir, bpPath: bp, runType: "decision_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(runDir, "state.json"), "utf8"));
st.phase = "validated"; st.status = "blocked";
const proc = buildProcessDetail(runDir, st);
console.log(proc.phases.filter((p) => p.id === "candidates" || p.id === "validated").map((p) => ({ id: p.id, state: p.state, summary: p.summary })));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ id: 'validated', state: 'blocked', summary: { key: 'validatedDone' } }`。

## 本该红的检查

`tests/` 仅测试了已完成或 `intake` 阶段的过程摘要，未覆盖 `candidates`/`validated` 处于 `current`/`blocked`/`superseded` 时的 `summaryOf`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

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
