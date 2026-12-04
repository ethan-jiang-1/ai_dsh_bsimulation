---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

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
