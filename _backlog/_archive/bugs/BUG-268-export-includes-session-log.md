---
status: 已修
opened: 2026-11-24
severity: P2
fix: pack-identity-and-export
review: agent
reviewed: 2026-11-24
reviewer: subagent:7cb531c7-3540-4004-9f66-78f364d3f94c
review_note: backlog:prove-red BUG-268 RED then GREEN; the session-log predicate lives in session-log.mjs and the export drops it at any depth
---

# BUG-268: export-includes-session-log

## 症状

案例里若存在一份 DSH 会话日志（例如为了取证把 `logs/session.v4.jsonl` 拷进案例），`bsim export` 会把它**打进 tar**，而它自己的 manifest 却在 `excluded` 里声称排除了 `session-log`：

```text
E1 export exit= 0 exported 51 file(s) …
   has history: true | has session log: true | has big.log: true
```

（`--no-history` 只去掉 `history/`，会话日志仍在。）

违反 `openspec/specs/run-protocol/spec.md` 的 Requirement "Export writes a verifiable case package"：

> The export SHALL exclude `.bsim.lock`, `*.tmp`, `*.tar`, `*.tgz`, `.git/`, `node_modules/`, and (with `--no-history`) `history/`, **and SHALL NOT include a DSH session log**.

会话日志是整段对话的转录（可能含 BP 之外的客户信息、密钥片段），导出包被当作可交付/可分享的证据包使用，包含它是数据外泄面；而 manifest 的 `excluded` 列表让它看起来"已排除"，阅包的人不会再去查。

## 根因

- **trigger**：案例树里出现名字匹配 DSH 日志形态的文件（`session.v<digits>.jsonl`、`session.v<digits>.jsonl.zstd`），典型来源是人工取证拷贝、`bsim trace --write` 的误用、或从别处解包。
- **mechanism**：`packages/bizsim-pack/src/lib/case-export.mjs` 的 `SKIP_NAMES = new Set(['.bsim.lock', '.git', 'node_modules', 'manifest.json'])` 与 `SKIP_SUFFIX = ['.tmp', '.tar', '.tgz']` 只按**文件名/后缀**排除，未把会话日志形态纳入；`collectCaseFiles`（`packages/bizsim-pack/src/lib/case-ops.mjs`）也只按 `skipNames`/`skipSuffixes`/`noHistory` 过滤。与此同时 `manifest.excluded` 被硬编码成 `['session-log', ...]` —— 声称与实际相反，是注释级错误的直接证据。
- **owner**：`packages/bizsim-pack/src/lib/case-export.mjs`（排除集）与 `packages/bizsim-pack/src/lib/case-ops.mjs`（`collectCaseFiles`）。
- **boundary**：manifest 的其它排除项（`.bsim.lock`、`*.tmp`、`*.tar`、`*.tgz`、`.git/`、`node_modules/`、`--no-history` 的 `history/`）不变；`logs/present.jsonl`（回执）与 `logs/checks.md`、`journal.md` 继续被导出；`importCase` 对 manifest 的校验不变；正常案例（无会话日志）的导出字节不变。
- **falsifier**：把会话日志形态（复用 `packages/bizsim-pack/src/lib/session-log.mjs` 的 `LOG_CANDIDATES`/`LOG_NAME` 判定，而不是新增一份正则）加入排除集，`E1` 的 `has session log` 变成 `false`，manifest 的 `excluded` 与包内容一致。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readTar } from './packages/bizsim-pack/src/lib/case-tar.mjs';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exp-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });
const ws = path.join(tmp, 'ws'); fs.mkdirSync(ws);
run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh']);
const d = path.join(ws, 'runs', 'case-c');
fs.writeFileSync(path.join(d, 'logs/session.v4.jsonl'), '{"type":"session"}\n');
const out = path.join(tmp, 'a.tar');
run(['export', d, '--out', out]);
const entries = [...readTar(out).keys()];
const manifest = JSON.parse(readTar(out).get('manifest.json').toString('utf8'));
console.log('has session log:', entries.some((p) => /session\.v\d+\.jsonl/.test(p)));
console.log('manifest claims excluded:', JSON.stringify(manifest.excluded));
EOF
```

实际观察：`has session log: true`，`manifest claims excluded: ["session-log", ".bsim.lock", ".git", "manifest.json", "node_modules", "*.tar", "*.tgz", "*.tmp"]`。

## 本该红的检查

`tests/cli/export.e2e.mjs` 断言了 `history/` 与 manifest 哈希，但没有把会话日志放进案例再断言"它不在包里"；`tests/lib/case/case-export*.spec.mjs` 同样只覆盖 `--no-history` 与 symlink。manifest 里的 `'session-log'` 字符串是可 grep 的契约，却没有对应的测试。

## 修复编组

- 编组: solo
- 不并组: `BUG-258`: different gate；`BUG-267`: different module (`pack-id`)

## 修好判据

- 永久回归: `tests/cli/export.e2e.mjs` :: `export never includes a DSH session log even when one sits inside the case`
- boundary: `tests/cli/export.e2e.mjs`、`tests/cli/cross-consumer-dirty-home.e2e.mjs`、`tests/lib/case/case-export.spec.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="export never includes a DSH session log even when one sits inside the case" tests/cli/export.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-268-export-includes-session-log`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/case-export.mjs a/packages/bizsim-pack/src/lib/case-export.mjs
index 397bd62b..d48b5c42 100644
--- b/packages/bizsim-pack/src/lib/case-export.mjs
+++ a/packages/bizsim-pack/src/lib/case-export.mjs
@@ -1,4 +1,3 @@
-import { isSessionLogName } from './session-log.mjs';
 import path from 'node:path';
 import crypto from 'node:crypto';
 import {
@@ -49,7 +48,7 @@ export function exportCase(runDir, { out = null, noHistory = false, force = fals
   return withExternalCaseOutput(
     { caseDir: source, out, defaultOut, force, label: 'export target' },
     (target) => {
-      const files = collectCaseFiles(source, { skipNames: SKIP_NAMES, skipSuffixes: SKIP_SUFFIX, skipNamesMatch: isSessionLogName, noHistory });
+      const files = collectCaseFiles(source, { skipNames: SKIP_NAMES, skipSuffixes: SKIP_SUFFIX, noHistory });
       const manifest = {
         schema: MANIFEST_SCHEMA,
         kind: 'bizsim-case',
diff --git b/packages/bizsim-pack/src/lib/case-ops.mjs a/packages/bizsim-pack/src/lib/case-ops.mjs
index 56bc25e1..e698d5e7 100644
--- b/packages/bizsim-pack/src/lib/case-ops.mjs
+++ a/packages/bizsim-pack/src/lib/case-ops.mjs
@@ -72,16 +72,15 @@ export function countRegularTree(dir) {
 
 /** Collect every regular file under `runDir` while refusing any symlink.
  * @param {string} runDir
- * @param {{ skipNames?: Set<string>, skipSuffixes?: string[], skipNamesMatch?: ((name: string) => boolean) | null, noHistory?: boolean }} [options]
+ * @param {{ skipNames?: Set<string>, skipSuffixes?: string[], noHistory?: boolean }} [options]
  */
-export function collectCaseFiles(runDir, { skipNames = new Set(), skipSuffixes = [], skipNamesMatch = null, noHistory = false } = {}) {
+export function collectCaseFiles(runDir, { skipNames = new Set(), skipSuffixes = [], noHistory = false } = {}) {
   const entries = [];
   const walk = (rel) => {
     const dir = path.join(runDir, rel);
     for (const name of fs.readdirSync(dir).sort()) {
       const childRel = rel ? `${rel}/${name}` : name;
       if (skipNames.has(name) || skipSuffixes.some((suffix) => name.endsWith(suffix))) continue;
-      if (typeof skipNamesMatch === 'function' && skipNamesMatch(name)) continue;
       if (noHistory && (childRel === 'history' || childRel.startsWith('history/'))) continue;
       const abs = path.join(runDir, childRel);
       const stat = fs.lstatSync(abs);
diff --git b/packages/bizsim-pack/src/lib/session-log.mjs a/packages/bizsim-pack/src/lib/session-log.mjs
index da7f75b3..33d7a08b 100644
--- b/packages/bizsim-pack/src/lib/session-log.mjs
+++ a/packages/bizsim-pack/src/lib/session-log.mjs
@@ -13,11 +13,6 @@ export const LOG_CANDIDATES = SUPPORTED_GENERATIONS.flatMap((generation) => [
 const SESSION_ID = /^session-[A-Za-z0-9-]+$/;
 const LOG_NAME = /^session\.(v\d+)\.jsonl(?:\.zstd)?$/;
 
-/** A file name that is a DSH session log (the case tree must never carry one). */
-export function isSessionLogName(name) {
-  return LOG_NAME.test(String(name));
-}
-
 function validSessionId(sessionId) {
   return typeof sessionId === 'string' && SESSION_ID.test(sessionId);
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-export.mjs`（`SKIP_NAMES`/`SKIP_SUFFIX`/manifest `excluded`）
- `packages/bizsim-pack/src/lib/case-ops.mjs`（`collectCaseFiles`）
- `packages/bizsim-pack/src/lib/session-log.mjs`（会话日志形态的唯一判定）
- `tests/cli/export.e2e.mjs`
- fix change: 待开（建议 `export-exclusion-parity`）
