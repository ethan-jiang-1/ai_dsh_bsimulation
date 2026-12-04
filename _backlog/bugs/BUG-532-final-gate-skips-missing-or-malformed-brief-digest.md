---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-532: checkFinal skips FINAL.md brief_digest verification when regionDigest returns null

## 症状

当 `deliverables/FINAL.md` 的 `<!-- bizsim:brief:start --> ... <!-- bizsim:brief:end -->` 区域缺少 `brief_digest` 行或其值非 64 位十六进制摘要（例如 `FORGED_NON_HEX`）且正文被任意篡改时，`bsim check --gate final` 仍然输出 `PASS final`，与 `checkBrief` 严格校验摘要不一致。

## 根因

`checkFinal`（`packages/bizsim-pack/src/lib/gates/final.mjs`）调用 `regionDigest(text)` 后仅判断 `else if (actual !== null && actual !== briefDigest(runDir, brief))`。由于 `regionDigest` 在缺失或非 64 位 hex 时返回 `null`，`actual !== null` 直接短路放行，使缺摘要或非 hex 摘要的未验真简报区域完全逃过 `final` 门禁。

- Boundary：含合法渲染 `brief_digest` 且与当前 `DECISION.json` 匹配的 `FINAL.md` 继续通过；`final` 门禁在 `DECISION.json` 缺失/非法时保持既有错误报告。
- Falsification：若 `brief_digest: FORGED_NON_HEX` 或省略 `brief_digest` 的 `FINAL.md` 在 `bsim check --gate final` 中明确失败，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { execFileSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug532-"));
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => execFileSync("node", [cli, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
run(["init", "--workspace", root, "--slug", "demo", "--bp", bp, "--type", "quick_review", "--language", "en", "--question", "Launch?"]);
const runDir = path.join(root, "runs/case-demo");
run(["decide", runDir, "--type", "frame_run", "--option", "confirm"]);
const st = JSON.parse(fs.readFileSync(path.join(runDir, "state.json"), "utf8"));
st.phase = "reviewed"; st.basis_digest = "a".repeat(64);
fs.writeFileSync(path.join(runDir, "state.json"), JSON.stringify(st, null, 2));
run(["decide", runDir, "--type", "review_route", "--option", "finalize"]);
const h2 = run(["decide", runDir, "--type", "candidate_disposition", "--option", "adopt"]).trim();
fs.writeFileSync(path.join(runDir, "assessment/DECISION.json"), JSON.stringify({
  schema: "decision-brief/1",
  call: { recommendation: "go", confidence: "high", confidence_reason: "solid", owner: "founder" },
  criteria: { opposite_branch: "if cost > 2x", used: ["roi"] },
  crux: [{ id: "X-1", claim: "demand", why: "core", status: "verified", refs: ["B-1"] }],
  change: [{ variable: "arpu", effect: "+10%", effect_kind: "delta", unit: "EUR", period: "month" }],
  against: { dissent: [], red_team: [] }, gaps: [],
  instrument: { inputs: "BP", analysis: "model", not_done: "none", panel: { nature: "quick_review", confidence: 0.8, scale: "0-1" }, validation: { assessment: "ok", candidate: "none", conditions: [] } },
  ask: { question: "Proceed?", options: [{ label: "Go", consequence: "Start", protocol_option: "adopt" }, { label: "Stop", consequence: "Halt", protocol_option: "reject" }] },
  provenance: { as_of: "2026-12-04T00:00:00Z", decisions_recorded: ["DEC-001", h2], source_iteration: 0, source_basis_digest: "a".repeat(64) }
}, null, 2));
fs.writeFileSync(path.join(runDir, "basis/basis.json"), JSON.stringify({ items: [{ basis_id: "B-1" }] }));
fs.writeFileSync(path.join(runDir, "basis/sources.json"), JSON.stringify({ schema: 1, sources: [{ source_id: "SRC-1", readiness: "evidence_ready" }] }));
fs.writeFileSync(path.join(runDir, "assessment/DECISIONS.md"), "# Decisions\n\n| d-id | claim / judgment | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |\n|---|---|---|---|---|---|---|---|---|\n| D-1 | Good | B-1 | SRC-1 | high | high | accepted | human:alice | go |\n");
fs.writeFileSync(path.join(runDir, "deliverables/FINAL.md"), [
  "# FINAL", "", "- outcome_kind: adopted", "",
  "<!-- bizsim:brief:start -->", "", "## Decision brief", "", "- brief_digest: FORGED_NON_HEX", "", "Fake summary!", "", "<!-- bizsim:brief:end -->", "",
  "## Decision question", "Launch?", "", "## BP basis and fragile assumptions", "B-1.", "",
  "## Scenario table", "Base.", "", "## Key judgments", "D-1.", "", "## Expert panel", "Skipped.", "", "## Red team", "None.", "",
  "## Risks and triggers", "Cost.", "", "## 90-day actions", "Go.", "",
  "## Evidence map", "| claim | basis | judgment | decision | evidence |", "|---|---|---|---|---|", `| C1 | B-1 | D-1 | ${h2} | SRC-1 |`, "",
  "## Human decision record", `${h2} adopted.`, "", "## Open gaps", "none", ""
].join("\n"));
console.log(run(["check", runDir, "--gate", "final"]).trim());
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`PASS final`。

## 本该红的检查

`tests/` 仅测试了篡改后仍保留 64 位错误十六进制摘要的 `FINAL.md`，未测试 `brief_digest` 缺失或非 hex 导致 `regionDigest === null` 的情形。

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
