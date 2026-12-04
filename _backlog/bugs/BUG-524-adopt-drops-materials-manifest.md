---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-524: bsim adopt silently drops input/materials/manifest.json and --move permanently destroys it

## 症状

经 `bsim ingest` + `bsim init --inbox` 创建的案件包含 `input/materials/manifest.json`（记录原始文档来源、SHA256 与转换元数据）。执行 `bsim adopt <case> --workspace <ws2>` 时，目标案件缺失 `input/materials/manifest.json`；若携带 `--move`，源案件被删除，导致摄取清单永久丢失。

## 根因

`case-adopt.mjs` 定义 `EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git', 'manifest.json'])` 本意仅跳过导出根清单，但 `case-ops.mjs` 的 `countRegularTree` 与 `copyCaseFiltered` 均按 `entry.name` / `path.basename(src)` 过滤 `!excluded.has(base)`。因此嵌套路径 `input/materials/manifest.json` 也被静默跳过，且 `before/after` 文件计数一致不触发校验失败。

- Boundary：案件根目录的导出 `manifest.json` 在 `adopt` 时仍应排除；`input/materials/manifest.json` 与其他正常材料文件必须完整保留。
- Falsification：若 `bsim adopt --workspace <ws2>` 后 `<ws2>/runs/case-*/input/materials/manifest.json` 存在且与源一致，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug524-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const env = { ...process.env, DSH_HOME: "", BSIM_HOME: "", BSIM_WORKSPACE: "" };
const bp = path.join(root, "plan.md");
fs.writeFileSync(bp, "# Expansion Plan\nRevenue is $10M in 2026.\n");
const ws1 = path.join(root, "ws1"); const ws2 = path.join(root, "ws2");
fs.mkdirSync(ws1); fs.mkdirSync(ws2);
const ing = JSON.parse(spawnSync(process.execPath, [cli, "ingest", bp, "--workspace", ws1, "--json"], { encoding: "utf8", env }).stdout);
spawnSync(process.execPath, [cli, "init", "--workspace", ws1, "--inbox", ing.inboxRel, "--type", "quick_review", "--slug", "m1"], { encoding: "utf8", env });
const c1 = path.join(ws1, "runs", "case-m1");
const beforeManifest = fs.existsSync(path.join(c1, "input/materials/manifest.json"));
const rAdopt = spawnSync(process.execPath, [cli, "adopt", c1, "--workspace", ws2, "--move"], { encoding: "utf8", env });
const c2 = path.join(ws2, "runs", "case-m1");
console.log(JSON.stringify({ adoptExit: rAdopt.status, beforeManifest, afterManifest: fs.existsSync(path.join(c2, "input/materials/manifest.json")), srcExists: fs.existsSync(c1) }));
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`{"adoptExit":0,"beforeManifest":true,"afterManifest":false,"srcExists":false}`。

## 本该红的检查

`tests/` 仅测试了普通单文件 `bsim init --bp` 案件的 `adopt`，未覆盖 `ingest` + `--inbox` 产生的 `input/materials/manifest.json`。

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
