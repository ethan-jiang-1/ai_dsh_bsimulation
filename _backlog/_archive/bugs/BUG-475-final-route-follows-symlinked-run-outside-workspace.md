---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-route-guards-and-projections
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5acdaaf-7211-4da2-bf93-f43ed76e1aba
review_note: backlog:prove-red BUG-475-final-route-follows-symlinked-run-outside-workspace RED then GREEN; archived in 2026-12-04-fix-cockpit-route-guards-and-projections
---

# BUG-475: GET /bizsim/final?run=<symlink> follows symlinked run directory outside workspace despite symlink-final guard

## 症状

`GET /bizsim/final` 实现了 `symlink-final` 检查，当 `deliverables/FINAL.md` 本身是符号链接时拒绝读取（HTTP 400 `code: "symlink-final"`）；但若传入的 `run=<dir>` 本身是一个指向工作区外部案件目录的符号链接（例如 `ws-real/runs/case-sym -> /outside/ext/runs/case-secret`），而目标目录内的 `deliverables/FINAL.md` 是普通文件，则 `GET /bizsim/final?run=...` 直接跟随符号链接返回 HTTP 200 及外部 `FINAL.md` 原文。

## 根因

`registerCockpitRoutes`（`packages/bizsim-pack/src/cockpit/routes.mjs`）中的 `/bizsim/final` 路由仅对 `deliverables/FINAL.md` 叶子文件做了符号链接拒绝检查，未先对 `run` 目录本身及其路径段（`runs/`、`case-*`、`deliverables/`）使用 `lstat`/包含约束检查，反而通过 `isRunDir`（依赖 `fs.statSync`）静默穿透了指向工作区外部的符号链接目录（与 `/bizsim/projection` 同源，见 `BUG-452`）。

- Boundary：工作区内的真实 `runs/case-*` 案件目录读取 `FINAL.md` 不受影响；只有 `run` 目录、其 `runs/` 父目录或 `deliverables/`/`FINAL.md` 任意一段为 symlink 时才应拒绝。
- Falsification：若向 `GET /bizsim/final?run=<symlink-case-dir>` 发起请求返回 HTTP 400/404 拒绝而非 200 返回外部 `FINAL.md` 内容，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { registerCockpitRoutes } from "./packages/bizsim-pack/src/cockpit/routes.mjs";

const tmp = fs.mkdtempSync("/tmp/final-sym-");
const extRun = path.join(tmp, "ext/runs/case-secret");
const bp = path.join(tmp, "bp.md");
fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: extRun, bpPath: bp, runType: "quick_review", question: "Secret?" });
fs.writeFileSync(path.join(extRun, "deliverables/FINAL.md"), "# Secret External Final\n");

const symRun = path.join(tmp, "ws-real/runs/case-sym");
fs.mkdirSync(path.dirname(symRun), { recursive: true });
fs.symlinkSync(extRun, symRun);

const routes = new Map();
registerCockpitRoutes({
  connection: { requestRejection: () => undefined },
  webServer: { register: (r) => { routes.set(r.path, r.handler); return () => {}; } },
});
const out = { status: 0, body: "" };
routes.get("/bizsim/final")({ method: "GET", url: "/bizsim/final?run=" + encodeURIComponent(symRun) }, {
  writeHead: (s) => { out.status = s; },
  end: (b) => { out.body = b; },
});
console.log(out);
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ status: 200, body: '# Secret External Final\n' }`。

## 本该红的检查

`tests/` 仅测了 `deliverables/FINAL.md` 自身为 symlink 时触发 `symlink-final`，未测试上级 `case-*` 目录为 symlink 时的 `GET /bizsim/final` 路径逃逸。

## 修复编组

- 编组: cluster
- 共同契约: `cockpit/projection`（路由安全隔离与投影一致）。
- 同组: BUG-452

## 修好判据

- 永久回归: tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/projection and /bizsim/final refuse symlinked run and symlinked runs directories
- 边界保持绿色: 工作区内正常 `deliverables/FINAL.md` 仍返回 200 Markdown。

## 红绿证据

- 先红: `node --test --test-name-pattern="/bizsim/projection and /bizsim/final refuse symlinked run and symlinked runs directories" tests/lib/cockpit/routes-adversarial.spec.mjs` -> `AssertionError: 200 !== 400`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-475-final-route-follows-symlinked-run-outside-workspace`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -149,10 +149,5 @@
   if (!isRunDir(run)) {
     send(res, 404, { error: 'run bundle not found', code: 'not-a-run' });
     return;
   }
-  const symRefusal = symlinkedRunRefusal(run);
-  if (symRefusal) {
-    send(res, 400, symRefusal);
-    return;
-  }
   // The one FINAL predicate: a symlinked FINAL or a symlinked `deliverables/`
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-route-guards-and-projections/proposal.md`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
- `tests/lib/cockpit/routes-adversarial.spec.mjs`
