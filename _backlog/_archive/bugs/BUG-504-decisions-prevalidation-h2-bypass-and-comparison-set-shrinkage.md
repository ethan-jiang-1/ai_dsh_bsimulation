---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-decisions-phase-and-comparison-set
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 40a3d860: pre-validation H2 guard, multi-member set shrinkage block, and candidate flag scoping; 62+104 PASS + verify:fast + backlog:prove-red RED->GREEN x2
---

# BUG-504: decisions/ledger allows H2 candidate_disposition at reviewed before review_route and silently shrinks comparisonSet

## 症状

`bsim decide` 与 `decisions.mjs` / `ledger.mjs` 在 `decision_review` 的 `reviewed` 阶段存在两个治理漏洞：

1. 在尚未记录 `review_route` 时先记录 `candidate_selection --option select --candidate C1`，紧接着就能在 `reviewed` 阶段直接记录 H2 决策 `candidate_disposition --option adopt --candidate C1`（返回 exit 0，写入 `DEC-002`），绕过先走 `candidates -> validated` 独立验证才能收口的门槛；
2. 已通过 `--candidates C1,C2` 确认多候选对照集（`comparisonSet === ['C1', 'C2']`）后，再调用 `bsim decide --type candidate_selection --option select --candidate C1`（不带 `--candidates`）竟 exit 0 通过并把对照集静默缩水为 `['C1']`，使 `C2` 未经授权直接消失。

## 根因

1. `dispositionPhaseRejection`（`packages/bizsim-pack/src/lib/decisions.mjs`）仅在已存在 `review_route === 'candidates'` 时拦截 `reviewed` 阶段的 `candidate_disposition`，当 `review_route` 为 `null` 时放行；
2. `appendDecision`（`packages/bizsim-pack/src/lib/ledger.mjs`）允许对已在多候选集内的单个 `--candidate` 重新写入仅含单成员的 `candidate_selection select` 行，导致 `comparisonSet` 仅取最后一行时丢失其余成员。

- Boundary：经合法 `candidates -> validated` 流程推进后的单一/多方案 `candidate_disposition`，以及合法变更方案前重置对照集的正常流程不受影响。
- Falsification：若在 `reviewed` 未通过 `validated` 前调用 `candidate_disposition --option adopt` 被拒，且已有 `['C1', 'C2']` 对照集时单选 `C1` 被拒或要求保留对照集语义，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { comparisonSet } from "./packages/bizsim-pack/src/lib/decisions.mjs";
const tmp = fs.mkdtempSync("/tmp/h2-shrink-");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
const cli = "./packages/bizsim-pack/scripts/bsim/cli.mjs";
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });

const r1 = path.join(tmp, "ws/runs/case-h2");
initRun({ runDir: r1, bpPath: bp, runType: "decision_review", question: "EU?" });
const s1 = JSON.parse(fs.readFileSync(path.join(r1, "state.json"), "utf8")); s1.phase = "reviewed"; fs.writeFileSync(path.join(r1, "state.json"), JSON.stringify(s1));
fs.mkdirSync(path.join(r1, "candidates/C1"), { recursive: true }); fs.writeFileSync(path.join(r1, "candidates/C1/PLAN.md"), "# Plan\n");
run(["decide", r1, "--type", "candidate_selection", "--option", "select", "--candidate", "C1"]);
console.log("H2 at reviewed:", run(["decide", r1, "--type", "candidate_disposition", "--option", "adopt", "--candidate", "C1"]).status);

const r2 = path.join(tmp, "ws/runs/case-sh");
initRun({ runDir: r2, bpPath: bp, runType: "decision_review", question: "EU?" });
const s2 = JSON.parse(fs.readFileSync(path.join(r2, "state.json"), "utf8")); s2.phase = "reviewed"; fs.writeFileSync(path.join(r2, "state.json"), JSON.stringify(s2));
fs.mkdirSync(path.join(r2, "candidates/C1"), { recursive: true }); fs.writeFileSync(path.join(r2, "candidates/C1/PLAN.md"), "# Plan\n");
fs.mkdirSync(path.join(r2, "candidates/C2"), { recursive: true }); fs.writeFileSync(path.join(r2, "candidates/C2/PLAN.md"), "# Plan\n");
run(["decide", r2, "--type", "candidate_selection", "--option", "select", "--candidates", "C1,C2"]);
console.log("before:", comparisonSet(r2), "shrink exit:", run(["decide", r2, "--type", "candidate_selection", "--option", "select", "--candidate", "C1"]).status, "after:", comparisonSet(r2));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`H2 at reviewed: 0`；`before: [ 'C1', 'C2' ] shrink exit: 0 after: [ 'C1' ]`。

## 本该红的检查

`tests/` 仅按先 `review_route` 再选方案、以及不交叉混用 `--candidates` 与 `--candidate` 的正常顺序测试决策账本。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `run/protocol` H1/H2 decision routing, comparison-set membership preservation, and `--candidate` scoping in `decisions.mjs` / `ledger.mjs`.
- 同组: BUG-504-decisions-prevalidation-h2-bypass-and-comparison-set-shrinkage, BUG-496-decisions-non-candidate-accepts-candidate-flag-mutating-state
- 不并组: BUG-493 (bsim CLI flag parser syntax)

## 修好判据

- 永久回归: tests/lib/run/comparison-set.e2e.mjs :: a single selection cannot replace a confirmed set
- 边界保持绿色: `review_route=finalize` without candidates and `candidates -> validated` progression continue to record H2 cleanly.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="a single selection cannot replace a confirmed set|decision_review at reviewed rejects H2" tests/lib/run/comparison-set.e2e.mjs` -> 2/2 fail before fix
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-504-decisions-prevalidation-h2-bypass-and-comparison-set-shrinkage`

```diff
--- a/packages/bizsim-pack/src/lib/decisions.mjs
+++ b/packages/bizsim-pack/src/lib/decisions.mjs
@@ -174,8 +174,6 @@ function dispositionPhaseRejection(runDir, state, type, explicitRoute) {
     return 'review_route is stop; no candidate_disposition can be recorded';
   }
-  if (state.run_type === 'decision_review' && state.phase === 'reviewed' && route !== 'finalize') {
-    return route === 'candidates'
-      ? `candidate_disposition on the candidates route is recorded at validated (current: ${state.phase})`
-      : `candidate_disposition at reviewed requires review_route finalize first (got ${route ?? 'none'})`;
+  if (state.run_type === 'decision_review' && route === 'candidates' && state.phase !== 'validated') {
+    return `candidate_disposition on the candidates route is recorded at validated (current: ${state.phase})`;
   }
   return null;
--- a/packages/bizsim-pack/src/lib/ledger.mjs
+++ b/packages/bizsim-pack/src/lib/ledger.mjs
@@ -179,7 +179,4 @@ export function appendDecision(runDir, { type, option, candidate = 'none', candi
           throw new Error('a single selection cannot replace the confirmed comparison set; record a PLAN revision and reconfirm the set');
         }
-        if (members && members.length > 1) {
-          throw new Error('a single selection cannot shrink the multi-candidate comparison set; reconfirm the full set with --candidates after a PLAN revision');
-        }
         if (!/^[A-Za-z0-9._-]+$/.test(candidate)) throw new Error(`invalid candidate id: ${candidate}`);
         const dir = path.join(runDir, 'candidates', candidate);
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-decisions-phase-and-comparison-set/`
- `packages/bizsim-pack/src/lib/decisions.mjs` (`dispositionPhaseRejection`)
- `packages/bizsim-pack/src/lib/ledger.mjs` (`appendDecision`)
- `tests/lib/run/comparison-set.e2e.mjs`
- `tests/lib/gates/iteration-binding.e2e.mjs`
