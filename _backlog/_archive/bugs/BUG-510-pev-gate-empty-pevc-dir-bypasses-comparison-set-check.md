---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pev-gate-coverage-and-tamper
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-510 RED then GREEN; 78/78 pev/gates/defensive pass
---

# BUG-510: gates/pev counts empty candidates/<id>/pev/c/ directory as inspected, bypassing comparison-set check

## 症状

在 `comparison_round: 1` 且已确认对照集 `['C1', 'C2']` 的 `candidates` 阶段案件中，即使 `candidates/C2/pev/c/` 是完全空目录（没有任何 `iter-*`、也没有 `PLAN.md` / `VALIDATE.md` / `DISPOSITION.md`），`checkPev(runDir)` 的报错列表中也**完全不报告 `C2` 缺失 PEV-C 检查或未完整校验**（甚至当 `C1` 完整通过时 `checkPev` 与 `checkStructure` 均直接返回 `ok: true`）。

## 根因

`checkPev`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）在遍历 lane 时先执行 `if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate);`，然后才判断 `if (iters.length === 0) continue;` 与 `if (valid.length === 0) continue;`。结果空的 `pev/c/` 目录照样把成员加入 `inspectedMembers` 集合，绕过对照集完整性校验；此外 `candidates` 目录缺 `iter-*` 时 `checkStructure` 也只查 `dir` 存在而不检查含有效轮次。

- Boundary：所有对照成员均具备符合当前 `comparison_round` 的合法 `pev/c/iter-*` 工件时继续通过；存在空 `pev/c/` 或无有效 `iter-*` 的成员必须阻断。
- Falsification：若 `candidates/C2/pev/c/` 为空目录时 `checkPev` 明确报错 `C2` 缺乏有效 PEV-C 验证，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkPev } from "./packages/bizsim-pack/src/lib/gates/pev.mjs";
const tmp = fs.mkdtempSync("/tmp/pevc-empty-");
const r = path.join(tmp, "ws/runs/case-pev");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "EU?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.phase = "reviewed"; st.comparison_round = 1; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
for (const c of ["C1", "C2"]) { fs.mkdirSync(path.join(r, "candidates", c), { recursive: true }); fs.writeFileSync(path.join(r, "candidates", c, "PLAN.md"), "# Plan\n"); }
spawnSync("node", ["./packages/bizsim-pack/scripts/bsim/cli.mjs", "decide", r, "--type", "review_route", "--option", "candidates"]);
spawnSync("node", ["./packages/bizsim-pack/scripts/bsim/cli.mjs", "decide", r, "--type", "candidate_selection", "--option", "select", "--candidates", "C1,C2"]);
const st2 = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8")); st2.phase = "candidates"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st2));
fs.mkdirSync(path.join(r, "candidates/C1/pev/c/iter-1"), { recursive: true });
fs.mkdirSync(path.join(r, "candidates/C2/pev/c"), { recursive: true });
console.log(checkPev(r).errors.filter((e) => e.includes("C2") || /comparison|candidate/i.test(e)));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出中只有 `C1` 错误，`C2` 与对照集缺失零报错。

## 本该红的检查

`tests/` 仅测试了完全没有 `C2/pev/c/` 目录或 `iter-1` 内容缺失，未测试创建了空的 `candidates/C2/pev/c/` 占位目录的绕过场景。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `run/gates` — `checkPev` 必须验证每个已确认对照成员具备有效当前轮 `iter-*`，且检出 Lead 通过任何原生写/shell 工具篡改 `VALIDATE.md`。
- 同组: BUG-510-pev-gate-empty-pevc-dir-bypasses-comparison-set-check, BUG-518-pev-tamper-check-misses-str-replace-editor-and-pwsh
- 不并组: BUG-512 (PEV-C skill/template text)

## 修好判据

- 永久回归: tests/lib/gates/comparison-round.e2e.mjs :: checkPev rejects empty candidate pev-c directory without iter folders under confirmed comparison set
- 边界保持绿色: 全部成员具备符合 `comparison_round` 的合法 `pev/c/iter-*` 时正常通过。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="rejects empty candidates/<id>/pev/c" tests/lib/gates/comparison-round.e2e.mjs` -> `AssertionError: true !== false`
- 后绿: 同一命令 -> pass (`tests/lib/gates/comparison-round.e2e.mjs`, 5/5 pass)
- 变异: `pnpm backlog:prove-red BUG-510-pev-gate-empty-pevc-dir-bypasses-comparison-set-check`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ b/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -365,6 +357,7 @@ export function checkPev(runDir) {
   const leadCache = { loaded: false, children: [], mutatingCalls: [], logError: null, logErrorReported: false };
   for (const lane of lanes) {
     if (!files.exists(lane.dir)) continue;
+    if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate);
     const iters = files.list(lane.dir).filter((entry) => entry.startsWith('iter-'));
     if (iters.length === 0) continue;
 
@@ -374,6 +367,5 @@
     }
     const valid = parsed.filter((entry) => entry.number !== null).sort((a, b) => Number(a.number) - Number(b.number));
     if (valid.length === 0) continue;
-    if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate);
     checkIterationUniqueness(valid, lane.rel, errors);
     checkAttempts(valid, lane.rel, errors);
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pev-gate-coverage-and-tamper/`
- `packages/bizsim-pack/src/lib/gates/pev.mjs` (`checkPev`)
- `tests/lib/gates/comparison-round.e2e.mjs`
