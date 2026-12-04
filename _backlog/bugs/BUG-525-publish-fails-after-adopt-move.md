---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-525: bsim publish fails after bsim adopt --move when old migrated_from path no longer exists

## 症状

当已结束未发布（`closed_unpublished`）且已呈现 `deliverables/FINAL.md` 的案件经 `bsim adopt --move` 迁移到新工作区后（原目录已删除），在同一台机器（`$DSH_HOME` 仍存在原会话日志）执行 `bsim publish` 失败（退出码 `2`），报错 `receipt at .../logs/present.jsonl does not reconcile with the session log`。

## 根因

`presentedFinal`（`packages/bizsim-pack/src/lib/publish.mjs`）在 `source = migrationSource(runDir)` 分支中调用 `fs.realpathSync(source)` 与 `fs.realpathSync(candidateCase)` 比对目录。在 `--move`（或旧工作区已被清理）场景下，`migrated_from` 目录已从磁盘消失，`fs.realpathSync(source)` 抛出 `ENOENT` 被 catch 返回 `false`，导致合法迁移案件在会话日志存在时反而无法发布。

- Boundary：仅当 `candidate` 规范路径确实指向 `migrated_from/deliverables/FINAL.md` 时才判定为迁移案件的 `FINAL` 呈现（避免 BUG-523 的非 FINAL 误放行），即使 `migrated_from` 已被 `--move` 删除也应按归一化路径比对成功。
- Falsification：若 `bsim adopt --move` 迁移已呈现 `FINAL.md` 的案件后 `bsim publish` 退出 `0` 并置 `accepted_working_view`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { makePresentReceipt, appendPresentReceipt } from "./packages/bizsim-pack/src/lib/present-receipt.mjs";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug525-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const env = { ...process.env, DSH_HOME: "", BSIM_HOME: "", BSIM_WORKSPACE: "" };
const bp = path.join(root, "plan.md"); fs.writeFileSync(bp, "# Plan\nRev $10M.\n");
const home = path.join(root, "home"); const wsA = path.join(root, "wsA"); const wsB = path.join(root, "wsB");
fs.mkdirSync(wsA); fs.mkdirSync(wsB);
const cA = path.join(wsA, "runs", "case-pub"); fs.mkdirSync(path.dirname(cA), { recursive: true });
initRun({ runDir: cA, bpPath: bp, runType: "quick_review", question: "q" });
const st = JSON.parse(fs.readFileSync(path.join(cA, "state.json"), "utf8"));
st.phase = "closed"; st.status = "closed_unpublished"; st.session_id = "session-pub-move";
fs.writeFileSync(path.join(cA, "state.json"), JSON.stringify(st, null, 2));
const fA = path.join(cA, "deliverables", "FINAL.md"); fs.writeFileSync(fA, "# FINAL\n\n- outcome_kind: adopted\n");
appendPresentReceipt(cA, makePresentReceipt({ sessionId: "session-pub-move", seq: 5, callId: "c5", caseDir: cA, file: fA }));
const sdir = path.join(home, "sessions", "g", "session-pub-move"); fs.mkdirSync(sdir, { recursive: true });
fs.writeFileSync(path.join(sdir, "session.v4.jsonl"), JSON.stringify({ type: "deliverables/presented", seq: 5, data: { callId: "c5", files: [{ path: fA }] } }) + "\n");
spawnSync(process.execPath, [cli, "adopt", cA, "--workspace", wsB, "--move"], { encoding: "utf8", env: { ...env, DSH_HOME: home } });
const cB = path.join(wsB, "runs", "case-pub");
const rPub = spawnSync(process.execPath, [cli, "publish", cB], { encoding: "utf8", env: { ...env, DSH_HOME: home } });
console.log(JSON.stringify({ publishExit: rPub.status, stderr: rPub.stderr.trim() }));
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`publishExit: 2`，报错 `bsim: cannot publish: receipt at .../wsB/runs/case-pub/logs/present.jsonl does not reconcile with the session log ...`。

## 本该红的检查

`tests/` 仅测试了不带 `--move`（原目录仍存在）或无 `DSH_HOME` 会话日志时的 `publish`，未测试 `--move` 后源目录消失且本机存在会话日志的场景。

## 修复编组

- 编组: cluster
- 共同契约: `publishRun` 对已迁移案件（`logs/migration.json` `migrated_from`）的对账必须精确匹配 `migrated_from/deliverables/FINAL.md`（不误放行非 FINAL 文件，也不因 `--move` 删除源目录而失败）。
- 同组: BUG-523-publish-migrated-presented-accepts-non-final-file, BUG-525-publish-fails-after-adopt-move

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
