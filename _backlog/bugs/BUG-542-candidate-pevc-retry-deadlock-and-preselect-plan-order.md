---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-542: candidate/SKILL.md deadlocks PEV-C retry at candidates phase and orders plan gate before selection

## 症状

在 `decision_review` 比较集（comparison-set）流程中存在两处真实运行阻塞：
1. **PEV-C 重试死锁**：案件在 `reviewed` 阶段执行 `bsim decide --type candidate_selection --option select --candidates C1,C2` 并推进到 `candidates` 阶段后，若成员在 PEV-C 失败且责任人修订 `PLAN.md`，`candidate/SKILL.md` 指示按原集重确认以推进 `comparison_round`，但 `bsim decide` 拒绝在 `candidates` 阶段记录 `candidate_selection`（`candidate_selection is recorded at reviewed (current: candidates)`），`bsim advance --to reviewed` 因 `PHASE_GATES.reviewed` 含 `pev` 失败而被拒，`bsim rerun` 亦拒绝 `candidates` 阶段，导致整条重试回路死锁。
2. **先验顺序错置**：`candidate/SKILL.md` 第 4 步要求在尚未执行第 5 步 `candidate_selection` 之前就运行 `bsim check <run> --gate plan`，导致 `plan` 门禁直接以 `plan gate needs an active candidate; select one first` 失败。

## 根因

`DECISION_PHASES.candidate_selection`（`packages/bizsim-pack/src/lib/decisions.mjs`）仅允许 `['reviewed']`，未包含 `candidates`；`rerun.mjs` 仅允许 `simulated|reviewed|validated`；且 `candidate/SKILL.md` 把全案候选 `plan` 门禁检查放在 `candidate_selection` 之前。

- Boundary：`decision_review` 的首次 `candidate_selection` 仍应在 `reviewed` 确认后方可进入 `candidates`；仅允许比较集重试重确认在 `candidates`（或合法重跑回退）下解死锁。
- Falsification：若进入 `candidates` 且成员 `PLAN.md` 修订后，按 `candidate/SKILL.md` 执行 `candidate_selection --option select` 能够推进 `comparison_round` 且第 4/5 步门禁顺序自洽，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug542-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const w = path.join(root, "w"); fs.mkdirSync(w);
run(["init", "--workspace", w, "--slug", "c2", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Q?"]);
const r = path.join(w, "runs/case-c2");
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.phase = "reviewed"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st, null, 2));
fs.mkdirSync(path.join(r, "candidates/C1"), { recursive: true });
fs.writeFileSync(path.join(r, "candidates/C1/PLAN.md"), "# C1\n");
console.log("pre-select plan:", run(["check", r, "--gate", "plan"]).stdout.trim());
run(["decide", r, "--type", "candidate_selection", "--option", "select", "--candidates", "C1"]);
const st2 = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st2.phase = "candidates"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st2, null, 2));
console.log("reconfirm at candidates:", run(["decide", r, "--type", "candidate_selection", "--option", "select", "--candidates", "C1"]).stderr.trim());
console.log("rerun at candidates:", run(["rerun", r, "--reason", "retry"]).stderr.trim());
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：
- `pre-select plan: FAIL plan` (`plan gate needs an active candidate; select one first`)
- `reconfirm at candidates: bsim: candidate_selection is recorded at reviewed (current: candidates)`
- `rerun at candidates: bsim: rerun is allowed at simulated|reviewed|validated (current: candidates)`

## 本该红的检查

`tests/` 对比较集重试重确认的单元测试停留在 `reviewed` 阶段调用 `appendDecision`，未在真实的 `candidates` 阶段运行端到端 CLI 重试流。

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
