---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-537: buildProcessDetail readVerdicts counts non-object JSON arrays/scalars as valid panel seats

## 症状

当 `panel/verdicts/*.json` 存在非对象 JSON 文件（如 `[1,2,3]`、`123`、`"ok"`）时，主投影 `buildProjection`（`reliability.panel`）与 `studio.mjs` 正确将其拒识为损坏/不可读（`state: 'unreadable'`、`0` 席位、记录 `errors`）；但 `buildProcessDetail`（`readVerdicts`）仍将其计为 `1` 个有效专家席位，使 `reviewed` 阶段摘要显示 `seats: 1` 且无错误。

## 根因

`projection.mjs`（`panelStats`）与 `studio.mjs`（`readVerdicts`）通过 `readJsonObject` 读取专家裁决，拒绝数组/标量等非 plain object JSON；而 `process.mjs` 中的 `readVerdicts` 直接调用裸 `JSON.parse(text)` 且未校验 `!data || typeof data !== 'object' || Array.isArray(data)`，把非对象 JSON 当作有效裁决入列。

- Boundary：合法对象格式的 `panel/verdicts/*.json` 继续计入席位与裁决分布；格式错误/非对象文件在两处投影保持一致拒绝。
- Falsification：若 `panel/verdicts/finance.json` 为 `[1,2,3]` 时 `buildProcessDetail` 的 `verdicts.length === 0` 且在 `errors` 报错，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { buildProjection } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug537-"));
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nRev 100.\n");
const rd = path.join(tmp, "ws/runs/case-e"); initRun({ runDir: rd, bpPath: bp, runType: "decision_review", question: "Q?" });
fs.mkdirSync(path.join(rd, "panel/verdicts"), { recursive: true });
fs.writeFileSync(path.join(rd, "panel/verdicts/finance.json"), "[1,2,3]");
const st = readState(rd);
console.log(JSON.stringify({ projPanel: buildProjection(rd).reliability.panel.state, procSeats: buildProcessDetail(rd, st).verdicts.length }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"projPanel":"unreadable","procSeats":1}`。

## 本该红的检查

`probes/e2e/consistency.mjs` 与 `tests/` 仅测试了语法损坏（不可 parse）的裁决 JSON，未测试合法 JSON 数组/标量导致的 `buildProjection` vs `buildProcessDetail` 席位计数分歧。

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
