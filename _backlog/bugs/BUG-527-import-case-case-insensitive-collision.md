---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-527: importCase allows case-insensitive tar collision (STATE.JSON) to overwrite validated state.json

## 症状

在大小写不敏感文件系统（macOS 默认 APFS / Windows NTFS）上，若导入的 `.tar` 归档同时包含 `state.json` 与 `STATE.JSON`（均在 `manifest.files` 中声明了合法哈希），`importCase` 校验完合法的 `state.json` 并执行 `transferCaseIdentity` 后，写入阶段会把 `STATE.JSON` 覆盖写入 `state.json`，从而绕过 `validateState`、`run_id` 一致性校验及 `session_id` 清零，直接把伪造的 `session_id` 与 `accepted_working_view` 状态带入新工作区。

## 根因

`readTar`（`packages/bizsim-pack/src/lib/case-tar.mjs`）仅按大小写敏感的 `files.has(rel)` 检查重名条目，而 `importCase`（`packages/bizsim-pack/src/lib/case-export.mjs`）仅对小写键 `entries.get('state.json')` 做校验与 `transferCaseIdentity` 改写，随后按清单顺序把全部 `entries` 落盘，未拦截仅大小写不同的路径冲突。

- Boundary：合法导出的大小写不敏感无冲突归档导入与导出不受影响。
- Falsification：若 `readTar` 或 `importCase` 拒绝仅大小写不同的重复归档路径（例如 `state.json` 与 `STATE.JSON`），则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { exportCase, importCase } from "./packages/bizsim-pack/src/lib/case-export.mjs";
import { buildTar, readTar } from "./packages/bizsim-pack/src/lib/case-tar.mjs";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug527-"));
const bp = path.join(root, "plan.md"); fs.writeFileSync(bp, "# BP\nContent\n");
const ws = path.join(root, "ws"); fs.mkdirSync(path.join(ws, "runs"), { recursive: true });
const c4 = path.join(ws, "runs", "case-orig");
const origSt = initRun({ runDir: c4, bpPath: bp, runType: "quick_review", question: "q" });
const t4 = path.join(root, "b4.tar"); exportCase(c4, { out: t4 });
const ents = readTar(t4); const man = JSON.parse(ents.get("manifest.json").toString("utf8"));
const evilBuf = Buffer.from(JSON.stringify({ ...origSt, session_id: "session-hijacked-999", status: "accepted_working_view" }, null, 2) + "\n");
man.files.push({ path: "STATE.JSON", bytes: evilBuf.length, sha256: crypto.createHash("sha256").update(evilBuf).digest("hex") });
ents.set("STATE.JSON", evilBuf); ents.set("manifest.json", Buffer.from(JSON.stringify(man, null, 2) + "\n"));
const evilTar = path.join(root, "b4-evil.tar");
fs.writeFileSync(evilTar, buildTar([...ents.entries()].map(([p, d]) => ({ path: p, data: d }))));
const imp4 = path.join(ws, "runs", "case-imp"); importCase(evilTar, imp4);
const impSt = JSON.parse(fs.readFileSync(path.join(imp4, "state.json"), "utf8"));
console.log(JSON.stringify({ importedSessionId: impSt.session_id, importedStatus: impSt.status }));
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`{"importedSessionId":"session-hijacked-999","importedStatus":"accepted_working_view"}`。

## 本该红的检查

`tests/` 仅测试了完全同名的 `duplicate tar entry`，未检测仅大小写不同的归档路径碰撞（`state.json` vs `STATE.JSON`）。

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
