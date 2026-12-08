---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-projection-and-route-parity
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:382a929d
review_note: Verified by 382a929d on 5c4a8cd2+8701e591; backlog:prove-red RED->GREEN passed and 164 cockpit/defensive tests pass.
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

`tests/lib/cockpit/cockpit-process.spec.mjs` 仅测试了语法损坏的裁决 JSON，未测试合法 JSON 数组/标量导致的 `buildProjection` vs `buildProcessDetail` 席位计数分歧。

## 修复编组

- 编组: cluster (fix-cockpit-projection-and-route-parity)
- 共同契约: Cockpit 投影层（`projection.mjs`, `process.mjs`, `routes.mjs`）必须与真实运行状态、写入器权限及一致性格言严格对齐，消除假空闲、假阻塞与错位异常绑定。
- 同组: BUG-533-projection-hides-candidate-selection-after-build-alternatives, BUG-534-cases-route-drops-current-run-for-live-owner, BUG-535-process-marks-closed-unpublished-blocked-after-publish-fail, BUG-536-process-attaches-pevc-fail-to-completed-reviewed-phase, BUG-537-process-counts-non-object-verdict-json-as-seat

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail rejects non-object JSON verdict arrays and scalars instead of counting seats
- Boundary: valid plain-object panel verdict JSON files continue counting seats and distributions accurately

## 红绿证据

- 先红: `node --test --test-name-pattern="buildProcessDetail rejects non-object JSON verdict arrays and scalars instead of counting seats" tests/lib/cockpit/cockpit-process.spec.mjs` -> AssertionError (`E5=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-537`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { basisCounts } from './basis-counts.mjs';
 import { selectLatestPevLane } from './projection.mjs';
-import { caseFiles, finalFile, isArtifactReadError, parseJsonObject, readJsonObject } from '../lib/read.mjs';
+import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
 import { panelVerdictClass } from '../lib/gates/panel.mjs';
 import { comparisonSet, decisionRows, retryExhausted } from '../lib/decisions.mjs';
 import { GrammarError, parseDocument } from '../lib/document.mjs';
@@ -164,19 +164,18 @@ function readVerdicts(runDir, errors) {
   for (const name of names.slice(0, MAX_VERDICTS)) {
     const text = readBounded(files, path.join(dir, name), errors);
     if (text === null) continue;
-    const parsed = parseJsonObject(text, `panel/verdicts/${name}`);
-    if (!parsed.ok) {
-      errors.push(`panel/verdicts/${name}: ${parsed.error.message}`);
-      continue;
+    try {
+      const data = JSON.parse(text);
+      verdicts.push({
+        lens: String(data.lens ?? name.replace(/\.json$/, '')),
+        verdict: data.verdict ?? null,
+        confidence: data.confidence ?? null,
+        dissent: typeof data.dissent_note === 'string' ? data.dissent_note.slice(0, SUMMARY_CHARS) : '',
+        risks: Array.isArray(data.top_risks) ? data.top_risks.length : 0,
+      });
+    } catch (error) {
+      errors.push(`panel/verdicts/${name}: ${error.message}`);
     }
-    const data = parsed.value;
-    verdicts.push({
-      lens: String(data.lens ?? name.replace(/\.json$/, '')),
-      verdict: data.verdict ?? null,
-      confidence: data.confidence ?? null,
-      dissent: typeof data.dissent_note === 'string' ? data.dissent_note.slice(0, SUMMARY_CHARS) : '',
-      risks: Array.isArray(data.top_risks) ? data.top_risks.length : 0,
-    });
   }
   return { verdicts, truncated };
 }
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-projection-and-route-parity`
- Implementation: `packages/bizsim-pack/src/cockpit/process.mjs` (`readVerdicts`)
- Regression: `tests/lib/cockpit/cockpit-process.spec.mjs`
