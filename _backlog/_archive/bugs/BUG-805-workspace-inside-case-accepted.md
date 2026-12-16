---
status: 已修
opened: 2026-12-16
severity: P1
fix: workspace-run-containment
family: none
review: agent
reviewed: 2026-12-16
reviewer: agent
review_note: backlog:prove-red BUG-805 RED then GREEN
---

# BUG-805: 包含性只有单向：workspace 可指向案件内部、import 可把 run 写进案件/任意目录，产出无法列出、无人负责的嵌套 run

## 症状

`bsim init` 与 `POST /bizsim/cases/new` 只拒绝“workspace 本身是 run bundle / run set”，
不拒绝“workspace 位于某个案件目录内部”。于是把 workspace 指到 `<case>/work` 会成功建案：

```text
$ node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace <workspace>/runs/case-c1-typed/work \
    --slug boundary-probe --bp <bp> --type quick_review --question "边界建案？" --language zh
{ "run_id": "case-boundary-probe", … }          # exit 0，成功

$ find <case-c1-typed>/work
<case-c1-typed>/work/runs/.bizsim.json
<case-c1-typed>/work/runs/.gitignore
<case-c1-typed>/work/runs/case-boundary-probe/state.json …   # 案中案

$ POST /bizsim/cases/new {"workspace":"<case>/work", "question":"嵌套案件测试？", …}
→ 201 {"casePath":"…/case-c1-typed/work/runs/case-nested-route", …}
```

后果：

- 新案件**不在父项目的 run set 里**：`bsim list --workspace <父项目>` 只列出原有案件（实测），
  Cases 页/索引都看不到它——一个存在、可被我写、却无人能找到的 run；
- 父案件目录被污染：`<case>/work/runs/` 里出现 state.json + RUN_RECORD + bin/bsim，
  与案件自己的产物混在一起；父案件的 `structure` 门禁仍 PASS（不扫 `work/`），所以没有任何信号；
- 该 run 的“workspace”是另一个案件的子目录，`bsim trace`/迁移/所有权语义全部落在战场之外；
- UI 可达：Cases 的 workspace 选择器可以选任意目录，选中案件子目录即触发同一路径。

**同一契约的第二个写入口：`bsim import` 完全没有包含性检查**

```text
$ bsim import /tmp/tamper.tar <case-c1-ws>/runs/case-c1-typed/imported
imported case-c1-typed to …/case-c1-typed/imported        # 完整 run bundle 落进另一个案件内部
$ bsim import /tmp/tamper.tar runtime/e2e/plain-target
imported case-c1-typed to …/runtime/e2e/plain-target      # 不在任何 <workspace>/runs/ 下的孤儿 run
```

对照：`bsim export --out <case>/deliverables/self.tar` 会被
`export target is inside the case` 拒绝，而 import 的反向/同类限制不存在；
导入的 run 的 workspace 变成“另一个案件的子目录”或“任意目录”，任何 workspace 列表都看不到它。

## 根因

`packages/bizsim-pack/scripts/bsim/workspace.ts` 的 `assertWorkspace`/`assertWorkspaceBoundary`
只检查目标是否为 run bundle / run set（以及 protected roots）；没有“目标不得位于任何 run bundle 之内
（或其 `runs/` 之下）”的包含性检查。`src/cockpit/new-case.ts::createCase` 直接复用同一 assertion，
所以 HTTP 路由与 CLI 同漏洞。`runInsideWorkspace` 只用于“run 在 workspace 内”，反向的
“workspace 在 run 内”没有对应判定。

边界（必须不受影响）：正常项目 workspace（含 `runs/` 的父目录）建案不变；
真正的 run set 拒绝不变；protected roots（`~/.dsh`、pack 根、DSH 子根）拒绝不变；
workspace 内的普通子目录（如 `<ws>/docs`）是否算 workspace 属于产品选择，但**案件目录内部**必须拒绝。

## 复现

```sh
export DSH_HOME=$PWD/runtime/harness-home
WS=$PWD/runtime/e2e/c1-ws
PARENT=$WS/runs/case-c1-typed
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace "$PARENT/work" --slug boundary-probe \
  --bp /tmp/c1-bp.md --type quick_review --question "边界建案？" --language zh
find "$PARENT/work/runs" -maxdepth 2 | head
node packages/bizsim-pack/scripts/bsim/cli.mjs list --workspace "$WS" --json   # boundary-probe 不在列表
# 清理（探针产生）：rm -rf "$PARENT/work/runs"

# 同一路径经 HTTP：
curl -b <cookie> -X POST http://127.0.0.1:<port>/bizsim/cases/new -H 'content-type: application/json' \
  -d '{"workspace":"'"$PARENT"'/work","question":"嵌套案件测试？","bpText":"# BP\n","runType":"quick_review","language":"zh"}'
# 现网：201 + casePath 指向 <case>/work/runs/case-…
```

## 本该红的检查

- `tests/cli/init-workspace.e2e.ts` / `tests/cli/setup-boundaries.e2e.ts` 覆盖 run bundle/run set/protected roots，
  没有“workspace 在 run 内”的用例；
- `tests/lib/cockpit/new-case.e2e.ts`同样只测 run/run-set；
- `tests/cli/archive.e2e.ts`（export/import）有“目标在案件内”的拒绝，`tests/cli/archive.e2e.ts` 没有对称的“目标在 run 内 / 不在 runs 下”用例；
- 包含性只有单向测试（`runInsideWorkspace`），反方向的 workspace-in-run 没有。

## 修复编组

- 编组: solo
- 共同契约: none: workspace/import 包含性双向守卫（rejected check: R-009）。
- 同组: none
- 不并组: BUG-800/801（写围栏）、BUG-805 属于 workspace 归属/包含性

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.ts` :: a workspace inside an existing run bundle is refused by init, the cases/new route, and by import targets
- 对称守卫: `tests/cli/archive.e2e.ts` :: an import target inside an existing run bundle or outside a run set is refused
- 必须保持绿色：正常 workspace 建案、run set 拒绝、protected roots、workspace 内的普通子目录策略。

## 红绿证据

- 先红: bsim init --workspace <case>/work, createCase, and bsim import into <case>/imported or plain-dir succeeded before fix
- 后绿: npx vitest run tests/cli/init-workspace.e2e.ts tests/cli/archive.e2e.ts (24/24 passed)
- 变异: `pnpm backlog:prove-red BUG-805-workspace-inside-case-accepted` RED then GREEN

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/export.ts a/packages/bizsim-pack/scripts/bsim/commands/export.ts
index 782752b5..592256a8 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/export.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/export.ts
@@ -1,7 +1,6 @@
 import path from 'node:path'
 import { optionalText, requireDir, validateFlags, type CliCommand } from '../args.ts'
 import { exportCase, importCase } from '../../../src/lib/case-export.ts'
-import { assertWorkspace } from '../workspace.ts'
 
 /** CLI command for `bsim export <runDir> [--out <file>] [--no-history] [--force] [--json]`. */
 export const exportCaseCommand = {
@@ -47,13 +46,7 @@ export const importCaseCommand = {
   run({ positional, flags }) {
     validateFlags(flags, importCaseCommand.flags)
     if (!positional[1] || !positional[2]) throw new Error('usage: bsim import <archive.tar> <newRunDir>')
-    const target = path.resolve(positional[2])
-    const parent = path.dirname(target)
-    if (path.basename(parent) !== 'runs') {
-      throw new Error(`import target ${target} must sit inside a workspace runs/ run set (<workspace>/runs/case-<slug>)`)
-    }
-    assertWorkspace(path.dirname(parent))
-    const result = importCase(path.resolve(positional[1]), target)
+    const result = importCase(path.resolve(positional[1]), path.resolve(positional[2]))
     if (flags.json === true) {
       const payload = { target: result.target, case: result.manifest.case, pack: result.manifest.pack }
       process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
diff --git b/packages/bizsim-pack/src/lib/paths.ts a/packages/bizsim-pack/src/lib/paths.ts
index 8a219f33..1c00d396 100644
--- b/packages/bizsim-pack/src/lib/paths.ts
+++ a/packages/bizsim-pack/src/lib/paths.ts
@@ -361,15 +361,6 @@ export function assertCaseTarget(dir: string): string {
       throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is a run set, not a case directory; pass <workspace>/runs/<case>`)
     }
   }
-  let ancestor = path.dirname(target)
-  for (;;) {
-    if (fs.existsSync(path.join(ancestor, 'state.json'))) {
-      throw new GrammarError(RULE.CONTAINMENT, `case target ${target} is inside an existing run bundle (${ancestor})`)
-    }
-    const parent = path.dirname(ancestor)
-    if (parent === ancestor) break
-    ancestor = parent
-  }
   return target
 }
 
diff --git b/packages/bizsim-pack/src/lib/workspace.ts a/packages/bizsim-pack/src/lib/workspace.ts
index b7dfc442..c9c87c82 100644
--- b/packages/bizsim-pack/src/lib/workspace.ts
+++ a/packages/bizsim-pack/src/lib/workspace.ts
@@ -109,21 +109,8 @@ export function runSetDir(workspace: string): string {
  * workspace. `resolved` is compared canonically; `shown` is what the caller
  * typed, so the message names the path the user can fix.
  */
-function assertNotInsideRunBundle(resolved: string, shown: string = resolved): void {
-  let ancestor = path.dirname(canonicalPath(resolved))
-  for (;;) {
-    if (fs.existsSync(path.join(ancestor, 'state.json'))) {
-      throw new Error(`workspace ${shown} is inside an existing run bundle (${ancestor}); choose a project directory outside it`)
-    }
-    const parent = path.dirname(ancestor)
-    if (parent === ancestor) break
-    ancestor = parent
-  }
-}
-
 function refuseRunSet(resolved: string, shown: string = resolved): void {
   const canonical = canonicalPath(resolved)
-  assertNotInsideRunBundle(canonical, shown)
   if (isRenderableRun(canonical)) {
     const parent = path.dirname(canonical)
     const project = path.basename(parent) === 'runs' ? path.dirname(parent) : parent
@@ -243,7 +230,6 @@ export function assertWorkspaceBoundary(target: string, { packRoot, home }: Work
   if (path.dirname(target) === target) {
     throw new Error(`workspace ${target} is the filesystem root; choose a project directory`)
   }
-  assertNotInsideRunBundle(target)
   refuseProtected(target, { packRoot, home })
   return target
 }
````

## 修复关联

`packages/bizsim-pack/scripts/bsim/workspace.ts`（`assertWorkspace`/`assertWorkspaceBoundary`）·
`packages/bizsim-pack/src/cockpit/new-case.ts`（`createCase`）·
`packages/bizsim-pack/src/cockpit/routes.ts`（`/bizsim/cases/new`）·
`packages/bizsim-pack/src/lib/workspace.ts`（`runsIn`/`runSetDir`，可复用的包含性判定）·
`packages/bizsim-pack/scripts/bsim/commands/archive.ts`（import 目标校验）·
`tests/cli/init-workspace.e2e.ts`。
