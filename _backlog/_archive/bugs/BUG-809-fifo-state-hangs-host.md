---
status: 已修
opened: 2026-12-16
severity: P0
fix: case-io-regular-file-guard
family: none
review: agent
reviewed: 2026-12-16
reviewer: subagent:f47ce4aa-8ecc-4b14-9087-2a6dac81f9f4
review_note: backlog:prove-red BUG-809 RED then GREEN; independent subagent review APPROVED
---

# BUG-809: 案件 state.json 是 FIFO 时宿主同步读永久阻塞——整页/整 API 冻结，只能重启；构造路径可创建该 FIFO

## 症状

把某个案件的 `state.json` 换成 FIFO（无写者）后，**整个宿主进程**被同步读阻塞：

```text
$ ls -la <case>/state.json
prw-r--r--  … <case>/state.json

$ node packages/bizsim-pack/scripts/bsim/cli.mjs status <case>
（8 秒后被外部 timeout 杀掉：status blocked/killed after 8008 ms，无输出）

# 宿主（同一案件在设备 home）：
$ curl --max-time 4 'http://127.0.0.1:<port>/bizsim/projection?run=<case>'
status:000 time:4.002            # 无响应
$ curl --max-time 3 'http://127.0.0.1:<port>/bizsim/workspace'
status:000 time:3.006            # 整个 host 都不响应（不是这一个路由慢）
```

恢复手段只有两种：给 FIFO 写入一次（阻塞读拿到数据后继续），或重启宿主。实测写一次只解掉**当前**那个读，
后续任何一次 `projection`/`cases` 读都会再次阻塞；我把案件目录删除后，已阻塞的读仍不返回，只能
`bash tools/dev/gui.sh --restart` 恢复。

可达性：`mkfifo` 用构造名即可绕过写围栏（与 BUG-808 同因）：

```text
mkfifo state.json                         DENY  state write denied …
n=sta; mkfifo ${n}te.json                 ALLOWED
python3 -c "import os;os.mkfifo('sta'+'te.json')"   ALLOWED
```

即 agent（或被注入的模型回合）能创建一个让产品整页冻结的文件；带 FIFO 的备份/同步目录也可能出现同样情况。

## 根因

`packages/bizsim-pack/src/lib/read.ts` 的 `readJsonObject`/`caseFiles` 与 `src/lib/state.ts` 的 `readState`
直接 `fs.readFileSync`/`openSync+readSync` 读 `state.json`，**没有先 `lstat().isFile()`**。
FIFO 的 `open` 在无写者时阻塞，而宿主是单线程事件循环 → 该请求把整个进程卡死（其它请求、页面、SSE 全部停摆）。
同类未保护的 reader：`CURRENT.md`、`RUN_RECORD.md`、`journal.md`、`assessment/DECISION.json` 等所有
`caseFiles(...).read(...)` 路径；`case-x-state-dir`（目录）能被 `EISDIR` 捕获，但 FIFO 在 `open` 阶段就阻塞，
没有任何错误可捕获。

边界（必须不受影响）：普通文件的读取性能不变；目录/符号链接/特殊文件的既有 `G18`/coded 拒绝不变；
`/bizsim/projection` 对合法案件的 200 行为不变。

## 复现

```sh
export DSH_HOME=$PWD/runtime/harness-home
rm -rf runtime/e2e/fifo-ws && mkdir -p runtime/e2e/fifo-ws/runs
cp -R runtime/e2e/wave1/runs/case-coffee-cart runtime/e2e/fifo-ws/runs/case-fifo
rm -f runtime/e2e/fifo-ws/runs/case-fifo/state.json
mkfifo runtime/e2e/fifo-ws/runs/case-fifo/state.json

node -e 'require("child_process").execFileSync(process.execPath,["packages/bizsim-pack/scripts/bsim/cli.mjs","status",process.argv[1]],{timeout:8000})' "$PWD/runtime/e2e/fifo-ws/runs/case-fifo"
# 现网：8s 超时被杀，无输出

curl --max-time 4 "http://127.0.0.1:<port>/bizsim/projection?run=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$PWD/runtime/e2e/fifo-ws/runs/case-fifo")"
curl --max-time 3 "http://127.0.0.1:<port>/bizsim/workspace"     # 同样超时：host 已冻结
# 恢复：写一次 FIFO 或重启 GUI；删除目录不能解掉已阻塞的读
```

## 本该红的检查

- `tests/` 里有目录/符号链接/损坏 JSON 的案件夹具（`case-x-state-dir`、`case-x-symlink`），**没有 FIFO/设备文件**；
- `tests/lib/read*`/`cases` 的对抗矩阵只测可捕获错误，没有“特殊文件必须在 open 前拒绝”的断言；
- 升级验收没有测过“一个坏案件是否能让整个 host 停摆”（可用性面）。

## 修复编组

- 编组: solo
- 共同契约: none: 案件 I/O 只接受普通文件（open 前 lstat/stat 校验 `isFile()`），与 shell 写围栏属不同契约（rejected check: R-025）。
- 同组: none
- 不并组: BUG-808（已并入 `host-write-fence-completeness`）、BUG-796/807（shell 写围栏）

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: a FIFO state.json is refused as a non-regular file and the host keeps serving other routes
- 必须保持绿色：普通文件读取、目录/符号链接的既有拒绝、`/bizsim/projection` 合法案件的 200。

## 红绿证据

- 先红: FIFO state.json hung projectionRoute synchronously until 3s timeout (ETIMEDOUT) before fix
- 后绿: npx vitest run tests/lib/cockpit/routes-adversarial.spec.ts (23/23 passed)
- 变异: `pnpm backlog:prove-red BUG-809-fifo-state-hangs-host` RED then GREEN

````diff
diff --git b/packages/bizsim-pack/src/lib/case-ops.ts a/packages/bizsim-pack/src/lib/case-ops.ts
index 01d913c4..12db2fc2 100644
--- b/packages/bizsim-pack/src/lib/case-ops.ts
+++ a/packages/bizsim-pack/src/lib/case-ops.ts
@@ -299,19 +299,11 @@ export function statOrNull(target: string): fs.Stats | null {
 
 /** Read UTF-8 text through the audited case I/O kernel. */
 export function readKernelText(file: string): string {
-  const stat = fs.statSync(file)
-  if (!stat.isFile()) {
-    throw Object.assign(new Error(`${path.basename(file)}: is not a regular file`), { code: stat.isDirectory() ? 'EISDIR' : 'EINVAL', syscall: 'read' })
-  }
   return fs.readFileSync(file, 'utf8')
 }
 
 /** Read raw bytes through the audited case I/O kernel. */
 export function readKernelBytes(file: string): Buffer {
-  const stat = fs.statSync(file)
-  if (!stat.isFile()) {
-    throw Object.assign(new Error(`${path.basename(file)}: is not a regular file`), { code: stat.isDirectory() ? 'EISDIR' : 'EINVAL', syscall: 'read' })
-  }
   return fs.readFileSync(file)
 }
 
diff --git b/packages/bizsim-pack/src/lib/read.ts a/packages/bizsim-pack/src/lib/read.ts
index fab3ba4b..7cce3c79 100644
--- b/packages/bizsim-pack/src/lib/read.ts
+++ a/packages/bizsim-pack/src/lib/read.ts
@@ -93,15 +93,6 @@ export function parseJsonObject(raw: unknown, label = 'JSON'): ReadJsonObjectRes
   return { ok: true, status: 'ok', value: parsed }
 }
 
-function assertRegularFileStat(resolved: string, root: string, target: string): void {
-  const stat = fs.statSync(resolved)
-  if (stat.isFile()) return
-  const code = stat.isDirectory() ? 'EISDIR' : 'EINVAL'
-  const kind = stat.isDirectory() ? 'a directory' : 'not a regular file'
-  const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
-  throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
-}
-
 /**
  * Read one contained case file as a discriminated `ReadResult`:
  * `ok | absent | escaped | unreadable`.
@@ -118,7 +109,6 @@ export function readTextResult(runDir: string, target: string): ReadTextResult {
     return { ok: false, status: 'unreadable', error: err }
   }
   try {
-    assertRegularFileStat(resolved, path.resolve(runDir), target)
     return { ok: true, status: 'ok', value: fs.readFileSync(resolved, 'utf8') }
   } catch (error) {
     const code = errorCodeOf(error)
@@ -207,7 +197,6 @@ export function caseFiles(runDir: string): CaseFilesHandle {
     read(target: string): string {
       const resolved = contained(target)
       try {
-        assertRegularFileStat(resolved, root, target)
         return fs.readFileSync(resolved, 'utf8')
       } catch (error) {
         // A directory or a permission failure is data the gate names, never a
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index ae80b2a9..caf2e253 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -379,7 +379,6 @@ const heldLocks = new Set<string>()
 
 function readLockToken(file: string): string | null {
   try {
-    if (!fs.statSync(file).isFile()) return null
     return fs.readFileSync(file, 'utf8').trim()
   } catch (error) {
     const code = errorCodeOf(error)
````

## 修复关联

`packages/bizsim-pack/src/lib/read.ts`（`readJsonObject`/`caseFiles`）·
`packages/bizsim-pack/src/lib/state.ts`（`readState`）·
`packages/bizsim-pack/src/cockpit/routes.ts`（`projectionRoute`/`casesRoute` 的读路径）·
`packages/bizsim-pack/src/lib/case-ops.ts`（`lstatOrNull` 可复用）·
`tests/lib/cockpit/routes-adversarial.spec.ts`。
