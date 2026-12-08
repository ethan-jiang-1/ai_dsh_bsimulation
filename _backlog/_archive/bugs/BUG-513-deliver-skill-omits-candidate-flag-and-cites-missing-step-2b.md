---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-skills-and-pevc-template-alignment
family: none
review: agent
reviewed: 2026-12-04
reviewer: agent
review_note: Archived with Batch C cluster fix-skills-and-pevc-template-alignment; 29/29 presets+carrier tests PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-513: presets/lead/skills/deliver/SKILL.md contradicts ledger.mjs on multi-member --candidate flag and cites missing step 2b

## 症状

`packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md` 在多候选对照集（`comparison_round >= 1`、`> 1` 成员、`state.active_candidate` 未设定）的收口阶段明确指示“record the disposition without a second --candidate unless it is the active one”（省略 `--candidate`），但实际调用 `bsim decide <run> --type candidate_disposition --option adopt` 不带 `--candidate` 会直接失败：`bsim: candidate_disposition requires an active candidate unless H1 finalize is recorded`（多成员对照集必须显式传 `--candidate <id>`）；同时该文件还引用了全文中根本不存在的 `(see step 2b)`。

## 根因

`deliver/SKILL.md` 仍按旧版单一活动方案逻辑编写指示并遗留了已删除小节引用 `step 2b`，未对齐 `resolveDispositionCandidate`（`packages/bizsim-pack/src/lib/ledger.mjs`）对多候选对照集的 `--candidate <id>` 强制要求。

- Boundary：`state.active_candidate` 已设定的单方案/已选方案路径以及 `ledger.mjs` 自身报错校验保持不变。
- Falsification：若 `deliver/SKILL.md` 明确指出多成员对照集需传 `--candidate <id>` 且不再出现悬空 `(see step 2b)` 引用，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
const s = fs.readFileSync("./packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md", "utf8");
console.log("has missing step 2b ref:", s.includes("step 2b"));
const tmp = fs.mkdtempSync("/tmp/deliv-sk-");
const r = path.join(tmp, "ws/runs/case-d");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
console.log("cli err:", spawnSync("node", ["./packages/bizsim-pack/scripts/bsim/cli.mjs", "decide", r, "--type", "candidate_disposition", "--option", "adopt"], { encoding: "utf8" }).stderr.trim());
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`has missing step 2b ref: true`，`cli err: bsim: candidate_disposition requires an active candidate unless H1 finalize is recorded`。

## 本该红的检查

`checks/gates/` 未检技能交叉引用锚点（如 `step 2b`）及多候选 H2 CLI 示例一致性。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-497-candidate-skill-orders-advance-before-candidate-selection
- 同组: BUG-497-candidate-skill-orders-advance-before-candidate-selection, BUG-512-pevc-templates-and-skills-omit-comparison-round-and-readiness-summary, BUG-513-deliver-skill-omits-candidate-flag-and-cites-missing-step-2b

## 修好判据

- 永久回归: tests/contracts/presets.spec.mjs :: deliver skill requires explicit candidate flag for multi-member comparison sets and drops missing step 2b ref
- 边界保持绿色: single active candidate and non-candidate `finalize` dispositions keep `ledger.mjs` behavior unchanged.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="deliver skill requires explicit candidate flag" tests/contracts/presets.spec.mjs` -> failed (`deliver SKILL.md` cited missing `step 2b` and advised omitting `--candidate`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-513-deliver-skill-omits-candidate-flag-and-cites-missing-step-2b`

```diff
--- a/packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md
+++ b/packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md
@@ -12,5 +12,5 @@
 2. Record H2 only at the route's allowed phase: a candidate route at
    `validated` after the aggregate PEV gate passes for every confirmed member;
-   a no-candidate `finalize` route at `reviewed`. A
+   a no-candidate `finalize` route at `reviewed` (see step 2b). A
    retry-exhausted candidate route is terminal-blocked: record no H2 and hand
    off to human review or a new case.
@@ -18,9 +18,6 @@
    (`--owner operator` when the answer was prepared). Pass the optional
    "what tipped it" rationale as `--note <text>`. For `decision_review`, run
-   PEV-C on each confirmed set member and pass `--candidate <id>` for a
-   multi-member comparison set (`comparison_round >= 1`, no single
-   `state.active_candidate`; omit or match `--candidate` only when
-   `state.active_candidate` is already fixed); a non-candidate run records
-   `none`.
+   PEV-C on the active candidate and record the disposition without a second
+   `--candidate` unless it is the active one; a non-candidate run records `none`.
    For a run without candidates, H1 route and H2 disposition are separate
    cards: after the H1 `finalize` answer, ask one independent H2 card offering
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-skills-and-pevc-template-alignment/`
- `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`
- `packages/bizsim-pack/src/lib/ledger.mjs` (`resolveDispositionCandidate`)
- `tests/contracts/presets.spec.mjs`
