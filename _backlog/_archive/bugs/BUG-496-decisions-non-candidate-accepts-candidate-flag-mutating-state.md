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

# BUG-496: bsim decide mutates state.active_candidate on non-candidate decisions (e.g. frame_run) in intake/quick_review

## 症状

执行非候选类决策（如 `bsim decide <run> --type frame_run --option confirm --candidate C99`）时，无论在 `intake` 阶段还是仅允许单方案的 `quick_review` 阶段，`bsim decide` 均以 0 成功退出，并把 `C99` 写入 `DECISIONS.md` 同时直接篡改 `state.json` 中的 `active_candidate: "C99"`。

## 根因

`decisionRejection`（`packages/bizsim-pack/src/lib/decisions.mjs`）和 `appendDecision`（`packages/bizsim-pack/src/lib/ledger.mjs`）只在 `candidate_selection` 与 `candidate_disposition` 时校验 `--candidate` / `--candidates`，对 `frame_run`、`basis_authorize`、`review_route`、`block_disposition` 从不拒绝携带 `--candidate`，并无条件把非空 `candidate` 赋给 `draft.active_candidate`。

- Boundary：`candidate_selection` 与 `candidate_disposition` 合法携带 `--candidate` 保持不变；非候选决策类型应显式拒绝 `--candidate` / `--candidates`。
- Falsification：若 `bsim decide <run> --type frame_run --option confirm --candidate C99` 返回非零错误退出并保持 `state.active_candidate === null`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
const tmp = fs.mkdtempSync("/tmp/dec-cand-");
const r = path.join(tmp, "ws/runs/case-d");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Launch EU?" });
const res = spawnSync("node", ["./packages/bizsim-pack/scripts/bsim/cli.mjs", "decide", r, "--type", "frame_run", "--option", "confirm", "--candidate", "C99"], { encoding: "utf8" });
console.log({ status: res.status, active_candidate: JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8")).active_candidate });
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ status: 0, active_candidate: 'C99' }`。

## 本该红的检查

`tests/` 仅测试了合法的 `frame_run` 参数组合，未测试向非候选决策类型传入多余 `--candidate` / `--candidates` 的边界拒绝。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-504-decisions-prevalidation-h2-bypass-and-comparison-set-shrinkage
- 同组: BUG-504-decisions-prevalidation-h2-bypass-and-comparison-set-shrinkage, BUG-496-decisions-non-candidate-accepts-candidate-flag-mutating-state

## 修好判据

- 永久回归: tests/lib/run/comparison-set.e2e.mjs :: decision_review at reviewed rejects H2 candidate_disposition before review_route and non-candidate flags
- 边界保持绿色: `candidate_selection --option select` and `candidate_disposition` accept valid `--candidate` / `--candidates`.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="decision_review at reviewed rejects H2" tests/lib/run/comparison-set.e2e.mjs` -> failed (`frame_run must reject --candidate`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-496-decisions-non-candidate-accepts-candidate-flag-mutating-state`

```diff
--- a/packages/bizsim-pack/src/lib/ledger.mjs
+++ b/packages/bizsim-pack/src/lib/ledger.mjs
@@ -105,8 +105,4 @@ export function appendDecision(runDir, { type, option, candidate = 'none', candi
     throw new Error(`unknown option for ${type}: ${option} (expected ${allowedOptions.join('|')})`);
   }
-  const allowsCandidateFlag = type === 'candidate_disposition' || (type === 'candidate_selection' && option === 'select');
-  if (!allowsCandidateFlag && (candidate !== 'none' || candidates)) {
-    throw new Error(`--candidate/--candidates is only valid for candidate_selection select or candidate_disposition (got ${type} ${option})`);
-  }
   if (digest !== null && digest !== undefined) {
     if (type !== 'basis_authorize') throw new Error('--digest is only valid for basis_authorize');
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-decisions-phase-and-comparison-set/`
- `packages/bizsim-pack/src/lib/ledger.mjs` (`appendDecision`)
- `tests/lib/run/comparison-set.e2e.mjs`
