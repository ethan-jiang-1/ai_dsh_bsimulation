---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-ledger-column-and-pattern-matching
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 02bce1fb: header-indexed tables, anchored basis IDs, panel no-dissent check; 110/110 + verify:fast + backlog:prove-red RED->GREEN
---

# BUG-492: gates/panel isNoDissent fails to match bullet-prefixed '- none' allowing split verdicts without real dissent

## 症状

当多席位意见分歧（例如 `oppose` 与 `support` 并存）而 `panel/PANEL.md` 的 `## Dissent` 节以 Markdown 无序列表写法填写 `- none` 或 `- 无分歧` 时，`isNoDissent('- none')` 返回 `false`，`checkPanel` 不再拦截“分歧却无异议”的无效面板报告。

## 根因

`isNoDissent`（`packages/bizsim-pack/src/lib/gates/panel.mjs`）仅去掉句末标点 `[.!。！]+` 后再匹配 `NO_DISSENT`（`^(?:none|no dissent|...|无|无分歧|...)$`），没有先剥离行首 Markdown 列表符 `^[-*]\s+`。`reportContent(text, 'dissent')` 返回 `"- none"` 于是误被识别成“存在真实异议”。

- Boundary：包含真实异议内容的多行或列表项（如 `"- CFO: burn too high"`）仍必须视为有效异议通过。
- Falsification：若 `oppose` + `support` 分歧面板且 `## Dissent` 写 `- none` 时 `checkPanel` 报错缺少 dissent，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkPanel } from "./packages/bizsim-pack/src/lib/gates/panel.mjs";
const tmp = fs.mkdtempSync("/tmp/panel-bullet-");
const r = path.join(tmp, "ws/runs/case-p");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "panel/verdicts"), { recursive: true });
for (const [s, v] of [["cfo", "oppose"], ["cmo", "support"], ["ops", "support"]]) {
  fs.writeFileSync(path.join(r, `panel/verdicts/${s}.json`), JSON.stringify({
    lens: s, verdict: v, confidence: 4, top_strengths: ["x"], top_risks: ["y"], must_answer: ["z"], kill_criteria: ["k"], basis_refs: ["B-1"],
  }));
}
fs.writeFileSync(path.join(r, "panel/PANEL.md"), "# Panel\n\n## Panelist Verdicts\n\n| seat | verdict | confidence | primary_concern | key_conditions | basis_refs |\n|---|---|---|---|---|---|\n| cfo | oppose | 4 | risk | cap | B-1 |\n| cmo | support | 4 | ok | cap | B-1 |\n| ops | support | 4 | ok | cap | B-1 |\n\n## Dissent\n\n- none\n");
console.log(checkPanel(r).errors.filter((e) => /dissent/i.test(e)));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`[]`（未报分歧缺 dissent 错误）。

## 本该红的检查

`tests/` 仅测试了裸文本 `none` 或 `无分歧`，未测试常见 Markdown 列表形式 `- none` / `- 无`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md
- 同组: BUG-499-research-update-source-readiness-hardcodes-cell-index-corrupting-basis-md, BUG-501-assessment-gate-positional-columns-and-bare-human-prefix, BUG-491-basis-gate-unanchored-id-regex-skips-json-md-crosscheck, BUG-492-panel-gate-bullet-none-bypasses-is-no-dissent

## 修好判据

- 永久回归: tests/lib/gates/gates.spec.mjs :: checkPanel rejects bullet-prefixed no-dissent lines on split verdicts while accepting real bulleted dissent
- 边界保持绿色: `- CFO: burn exceeds runway threshold` 等真实带列表符异议仍正常通过。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="rejects bullet-prefixed no-dissent" tests/lib/gates/gates.spec.mjs` -> `must reject bullet no-dissent: - none (true !== false)`
- 后绿: 同一命令 -> pass (`tests/lib/gates/gates.spec.mjs`, 12/12 pass)
- 变异: `pnpm backlog:prove-red BUG-492-panel-gate-bullet-none-bypasses-is-no-dissent`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/panel.mjs
+++ b/packages/bizsim-pack/src/lib/gates/panel.mjs
@@ -114,12 +114,8 @@ function isSplitConsensus(consensus) {
 }
 
 function isNoDissent(dissent) {
-  const lines = String(dissent ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
-  if (lines.length === 0) return true;
-  return lines.every((line) => {
-    const cleaned = line.replace(/^[-*•]\s+/, '').replace(/[.!。！]+$/g, '').trim();
-    return NO_DISSENT.test(cleaned);
-  });
+  const dissentWord = dissent.replace(/[.!。！]+$/g, '').trim();
+  return NO_DISSENT.test(dissentWord);
 }
 
 /** The chair's consensus and dissent must agree with the verdict values (BUG-156, BUG-320, BUG-341, BUG-419, BUG-463, BUG-464). */
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ledger-column-and-pattern-matching/`
- `packages/bizsim-pack/src/lib/gates/panel.mjs` (`isNoDissent`)
- `tests/lib/gates/gates.spec.mjs`
