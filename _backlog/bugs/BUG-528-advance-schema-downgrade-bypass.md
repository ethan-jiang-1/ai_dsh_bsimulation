---
status: 调查中
opened: 2026-12-05
severity: P0
fix: none
family: none
---

# BUG-528: bsim advance bypasses phase gates and HITL checkpoints when state.run_schema_version is omitted

## 症状

当一个 v11 案件的 `state.json` 缺少 `run_schema_version` 字段时，尽管 `RUN_RECORD.md` 仍声明 `run_schema_version: 11`（且 `bsim check --gate record` 正确失败），`bsim advance` 却把案件降级当作 `0`（legacy）版本处理：跳过 `frame` 门禁直接推进到 `framed`（无 `GOAL.md`）、跳过 `sources` 与 `basis_authorize` HITL 直接推进到 `simulated`、甚至在 `quick_review` 无 `review_route` 时直接推进到 `candidates`。

## 根因

`check.mjs`（`runSchemaVersion`）在 `state.run_schema_version` 缺失时会从 `RUN_RECORD.md` 回读 `declaredRecordVersion(runDir)` 防止降级绕过；但 `scripts/bsim/commands/lifecycle.mjs` 中的 `advance` 直接把 `state.run_schema_version ?? 0` 传给 `phaseGates` 与 `reviewRouteProblem`，且 `compat.mjs`（`assertAgentPack`）对非整数版本按 legacy 放行，使删除单个 JSON 字段即可全局绕过现代门禁与 HITL 审批。

- Boundary：真正的历史 legacy 案件（`RUN_RECORD.md` 与 `state.json` 均无高版本声明）仍按兼容矩阵运行。
- Falsification：若 `RUN_RECORD.md` 声明 v11 而 `state.json` 缺失 `run_schema_version` 时 `bsim advance` 按 record 门禁拒绝推进，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const root = "/tmp/bug528-repro"; fs.rmSync(root, { recursive: true, force: true }); fs.mkdirSync(root, { recursive: true });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => execFileSync("node", [cli, ...args], { encoding: "utf8" });
run(["init", "--workspace", root, "--slug", "demo", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Launch?"]);
const runDir = path.join(root, "runs/case-demo");
run(["decide", runDir, "--type", "frame_run", "--option", "confirm"]);
const statePath = path.join(runDir, "state.json");
const st = JSON.parse(fs.readFileSync(statePath, "utf8"));
delete st.run_schema_version;
fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
const out = JSON.parse(run(["advance", runDir, "--to", "framed"]));
console.log("advanced phase without GOAL.md:", out.phase);
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`advanced phase without GOAL.md: framed`。

## 本该红的检查

`tests/` 仅在 `bsim check --gate record` 中测试了 `state.json` 丢失 `run_schema_version` 时的降级防御，未测试 `bsim advance` 入口本身。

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
