---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-brief-validation-and-render-safety
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on cfc6097f: condition status enum, HTML comment rejection, struct/provenance guards; 143+18 PASS + verify:fast + backlog:prove-red RED->GREEN x3
---

# BUG-507: writeBrief commits unescaped '<!--' from DECISION.json into FINAL.md/ASSESSMENT.md breaking readRegion permanently

## 症状

当 `assessment/DECISION.json` 中的单行字符串字段（如 `call.confidence_reason`）包含未闭合的 HTML 注释标记 `<!--`（例如 `"Runway holds <!-- unclosed comment"`）时，`writeBrief(runDir)` 返回 `{ ok: true, files: ['assessment/ASSESSMENT.md', 'deliverables/FINAL.md'] }` 成功落盘；但紧接着 `readRegion(FINAL.md)` 立刻返回 `null`——整个简报受管区域标记被破坏，后续任何 `bsim brief --write` 都永久失败。

## 根因

`checkScalarLines`（`packages/bizsim-pack/src/lib/brief-core.mjs`）只拦截换行符，不拦截 HTML 注释定界符 `<!--` / `-->`；`writeBrief`（`packages/bizsim-pack/src/lib/brief-render.mjs`）在写入前也未用 `readRegion` / `parseDocument` 对渲染后的完整文档做闭合复检，导致字段中的 `<!--` 吞掉真实的 `<!-- bizsim:brief:end -->` 结束标记或引起后续解析失效。

- Boundary：正常的受管区块标记 `<!-- bizsim:brief:start -->` / `<!-- bizsim:brief:end -->` 和普通文本符号（如 `<`、`>`）保持正常；只有用户输入字符串内含 `<!--` / `-->` 注释定界符时必须拒绝或转义，且写入前须校验区域闭合。
- Falsification：若向 `confidence_reason` 传入 `'Runway holds <!-- unclosed comment'` 时，`writeBrief` 显式拒绝且 `FINAL.md`/`ASSESSMENT.md` 原区域不受破坏，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { writeBrief, readRegion } from "./packages/bizsim-pack/src/lib/brief-render.mjs";
const tmp = fs.mkdtempSync("/tmp/brief-cmt-");
const r = path.join(tmp, "ws/runs/case-br");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Launch EU?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8")); st.run_schema_version = 11;
fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
fs.mkdirSync(path.join(r, "assessment"), { recursive: true });
fs.writeFileSync(path.join(r, "assessment/ASSESSMENT.md"), "# Assessment\n\n## Decision brief\n\n<!-- bizsim:brief:start -->\n<!-- bizsim:brief:end -->\n");
fs.writeFileSync(path.join(r, "deliverables/FINAL.md"), "# Final\n\n## Decision brief\n\n<!-- bizsim:brief:start -->\n<!-- bizsim:brief:end -->\n");
fs.writeFileSync(path.join(r, "assessment/DECISION.json"), JSON.stringify({
  schema: "decision-brief/1",
  call: { recommendation: "conditional_go", confidence: "medium", confidence_reason: "Runway holds <!-- unclosed comment", owner: "Founder", clock: "before Q4", reversibility: "two_way", review_date: "2026-12-31" },
  criteria: { opposite_branch: "Reject", used: ["Runway >= 12m"] },
  crux: [{ id: "C1", claim: "Churn < 3%", why: "CAC", refs: ["B-1"], owner: "Founder", resolve_by: "2026-12-15", status: "verified" }],
  change: [{ variable: "churn", current: "3%", threshold: "< 5%", effect: "-100k", effect_kind: "delta", unit: "EUR", period: "12m", source: "B-1" }],
  against: { dissent: [{ lens: "CFO", claim: "Cap", what_would_resolve: "LOIs" }], red_team: [{ failure_mode: "Churn", kill_criterion: ">5%", source_ref: "B-1" }] },
  gaps: [{ basis_id: "B-2", gap: "Survey", critical: true, impact: "high", owner: "GTM", route: "interviews", route_kind: "evidence", due: "2026-12-15" }],
  instrument: { inputs: "1 BP", analysis: "3 scenarios", panel: { nature: "split", confidence: 0.7, scale: "1..5" }, validation: { assessment: "pass", candidate: "A1", conditions: [{ id: "C1", severity: "minor", text: "LOI", status: "satisfied", owner: "Founder", due: "2026-12-20" }] }, not_done: "Field survey" },
  ask: { question: "Approve pilot?", recommended: "Conditional go", options: [{ label: "Conditional go", protocol_option: "conditional_go", consequence: "Cap" }, { label: "Hold", protocol_option: "hold", consequence: "Defer" }] },
  provenance: { as_of: "2026-12-04T00:00:00Z", decisions_recorded: [], source_iteration: 0, source_basis_digest: "0".repeat(64) },
}));
console.log("writeBrief:", writeBrief(r));
console.log("readRegion after:", readRegion(fs.readFileSync(path.join(r, "deliverables/FINAL.md"), "utf8")));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`writeBrief` 返回 `{ ok: true, ... }`，紧接着 `readRegion after` 返回 `null`。

## 本该红的检查

`tests/` 验证了 `writeBrief` 对 `undefined`/`[object Object]` 的阻断，未测试字符串中嵌入 `<!--` / `-->` 对区域标记的破坏。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-498-brief-core-rejects-condition-status-pending-as-placeholder
- 同组: BUG-498-brief-core-rejects-condition-status-pending-as-placeholder, BUG-507-brief-render-html-comment-in-decision-json-bricks-final-and-assessment, BUG-508-brief-core-accepts-object-effect-empty-against-and-stale-iteration

## 修好判据

- 永久回归: tests/lib/gates/brief.e2e.mjs :: validateBrief and writeBrief reject HTML comment delimiters in scalar fields without breaking regions
- 边界保持绿色: valid brief markers render cleanly and `readRegion(FINAL.md)` stays non-null.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="HTML comment delimiters" tests/lib/gates/brief.e2e.mjs` -> failed (accepted `<!--` and broke region)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-507-brief-render-html-comment-in-decision-json-bricks-final-and-assessment`

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -319,7 +319,6 @@ function validatePlaceholders(brief, fail) {
-/** A brief scalar is one line without HTML comment delimiters that would break regions. */
+/** Validate one brief and return `{errors, missing}`; no prose grading. */
+/** A brief scalar is one line: a newline would rewrite the rendered document. */
 function checkScalarLines(value, where, fail) {
   if (typeof value === 'string') {
-    const field = where.replace(/^\./, '') || 'brief';
-    if (/[\r\n]/.test(value)) fail(field, 'must be a single line');
-    if (/<!--|-->/.test(value)) fail(field, 'must not contain HTML comment delimiters <!-- or -->');
+    if (/[\r\n]/.test(value)) fail(where.replace(/^\./, '') || 'brief', 'must be a single line');
     return;
--- a/packages/bizsim-pack/src/lib/brief-render.mjs
+++ b/packages/bizsim-pack/src/lib/brief-render.mjs
@@ -316,9 +316,6 @@ export function writeBrief(runDir, deps = {}) {
     let replaced = null;
     try {
       replaced = replaceRegion(sourceText, block);
-      if (replaced !== null && readRegion(replaced) === null) {
-        return { ok: false, errors: [`${path.relative(runDir, file)}: rendered brief breaks ${REGION_START}/${REGION_END} region boundaries`] };
-      }
     } catch (error) {
       return { ok: false, errors: [`${path.relative(runDir, file)}: ${error.message}`] };
     }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-brief-validation-and-render-safety/`
- `packages/bizsim-pack/src/lib/brief-core.mjs` (`checkScalarLines`)
- `packages/bizsim-pack/src/lib/brief-render.mjs` (`writeBrief`)
- `tests/lib/gates/brief.e2e.mjs`
