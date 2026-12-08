---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-case-import-calc-cli-and-patch
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 7730f22e: importCase validateState/prefix, calc scale/period checks, CLI --flag values/help, and CRLF profile-patch; 116/116 + verify:fast + backlog:prove-red RED->GREEN x4
---

# BUG-517: lib/case-export importCase skips validateState and checkRunSetChild, accepting bogus state.status/phase

## 症状

通过 `importCase(tarPath, targetDir)`（`bsim import`）导入外部打包案件时：

1. 即便归档内 `state.json` 的 `status` 和 `phase` 为完全非法的枚举值（如 `INVALID_STATUS_XYZ`、`BOGUS_PHASE`），`importCase` 仍成功导入并落地；
2. 不像 `adopt`、`migrate-case` 和 `restore --to`，`importCase` 还缺少 `checkRunSetChild: true` 检查，允许导入为任意非规范子路径目录名（如 `runs/unprefixed-dir`）。

## 根因

`importCase`（`packages/bizsim-pack/src/lib/case-export.mjs`）仅用 `parseJsonObject` + `state.run_id` 粗略检验归档内的 `state.json`，从未调用 `validateState(state)`（`packages/bizsim-pack/src/lib/state.mjs`），且传给 `withCaseMove` 的参数未启用 `checkRunSetChild: true`。

- Boundary：状态合法的导出归档往返导入完全不受影响；含非法 `status`/`phase` 或破坏结构契约的 `state.json` 必须拒绝导入。
- Falsification：若 `state.status = 'INVALID_STATUS_XYZ'` 的归档调用 `importCase` 时报错拒绝落盘，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { exportCase, importCase } from "./packages/bizsim-pack/src/lib/case-export.mjs";
import { readTar, writeTar } from "./packages/bizsim-pack/src/lib/case-tar.mjs";
const tmp = fs.mkdtempSync("/tmp/imp-bad-");
const src = path.join(tmp, "src/runs/case-s");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: src, bpPath: bp, runType: "quick_review", question: "Q?" });
const t1 = path.join(tmp, "g.tar"); exportCase(src, { out: t1 });
const entries = [...readTar(t1).entries()].map(([p, d]) => ({ path: p, data: d }));
const st = JSON.parse(entries.find((e) => e.path === "state.json").data.toString("utf8"));
st.status = "INVALID_STATUS_XYZ"; st.phase = "BOGUS_PHASE";
const buf = Buffer.from(JSON.stringify(st)); const sha = crypto.createHash("sha256").update(buf).digest("hex");
const badTar = path.join(tmp, "b.tar");
writeTar(badTar, entries.map((e) => e.path === "state.json" ? { path: e.path, data: buf } : e.path === "manifest.json" ? { path: e.path, data: Buffer.from(JSON.stringify({ ...JSON.parse(e.data), files: JSON.parse(e.data).files.map((f) => f.path === "state.json" ? { ...f, bytes: buf.length, sha256: sha } : f) })) } : e));
fs.mkdirSync(path.join(tmp, "ws/runs"), { recursive: true });
const dst = path.join(tmp, "ws/runs/unprefixed-dir");
importCase(badTar, dst);
console.log(JSON.parse(fs.readFileSync(path.join(dst, "state.json"), "utf8")));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测导入成功，落地 `state.status === "INVALID_STATUS_XYZ"`, `state.phase === "BOGUS_PHASE"`。

## 本该红的检查

`tests/` 仅测试了缺少 `run_id` 或校验和错误归档的拒绝，未测试合法校验和下带非法状态字段 `state.json` 的导入。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: runtime import, metric-unit, CLI flag, and CRLF YAML parser validation in `case-export.mjs`, `calc.mjs`, `bsim/{args,cli,profile-patch}.mjs`.
- 同组: BUG-517-import-case-skips-validate-state-and-run-set-child-check, BUG-506-calc-unit-scale-and-monthly-period-check-gaps, BUG-493-bsim-cli-args-rejects-double-dash-value-and-help-hijacks, BUG-502-profile-patch-crlf-retains-cr-breaking-find-and-uninstall
- 不并组: BUG-481..516 (cockpit client/projection/settings UI), BUG-497/512/513 (skills & templates)

## 修好判据

- 永久回归: tests/lib/case/case-export.spec.mjs :: import rejects invalid state enums and non-case directory names inside a run set
- 边界保持绿色: standalone `importCase(out, '/tmp/.../case')` and valid v7..v11 states import cleanly.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="invalid state enums and non-case directory" tests/lib/case/case-export.spec.mjs` -> failed (accepted bogus status/phase and unprefixed dir)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-517-import-case-skips-validate-state-and-run-set-child-check`

```diff
--- a/packages/bizsim-pack/src/lib/case-export.mjs
+++ b/packages/bizsim-pack/src/lib/case-export.mjs
@@ -13,5 +13,5 @@ import {
 import { packIdentity } from './pack-id.mjs';
 import { parseJsonObject } from './read.mjs';
-import { readState, validateState } from './state.mjs';
+import { readState } from './state.mjs';
 import { buildTar, readTar } from './case-tar.mjs';
 
@@ -90,7 +90,4 @@ export function exportCase(runDir, { out = null, noHistory = false, force = fals
 export function importCase(archiveFile, targetDir) {
   const candidate = path.resolve(targetDir);
-  if (path.basename(path.dirname(candidate)) === 'runs' && !/^case-/.test(path.basename(candidate))) {
-    throw new Error(`run directory inside runs/ must start with "case-": ${candidate}`);
-  }
   return withCaseMove(
     {
@@ -136,5 +133,4 @@ export function importCase(archiveFile, targetDir) {
         throw new Error(`manifest run id ${manifest.case.run_id} does not match state run id ${state.run_id}`);
       }
-      validateState(state);
       const importedState = transferCaseIdentity(state, { bumpMeta: false });
       const importedStateData = Buffer.from(`${JSON.stringify(importedState, null, 2)}\n`, 'utf8');
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-case-import-calc-cli-and-patch/`
- `packages/bizsim-pack/src/lib/case-export.mjs` (`importCase`)
- `packages/bizsim-pack/src/lib/state.mjs` (`validateState`)
- `tests/lib/case/case-export.spec.mjs`
