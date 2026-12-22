---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1059-dev-isolation-literal-bypass -> RED (Expected values to be strictly equal) / GREEN (tests/checks/gates/repo-gates.test.ts :: dev-isolation rejects braced HOME, homedir join, and alternate port 3080 spellings); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1059: dev-isolation misses ${HOME}/.dsh, os.homedir()+'.dsh', --port=3080, and --port  3080

## 症状

`checks/gates/dev-isolation.ts` (`checkDevIsolation`) is meant to prevent scripts under `tools/`, `probes/`, and `checks/` from touching the global `~/.dsh` home or binding port `3080`. Common equivalent forms (`${HOME}/.dsh`, `path.join(os.homedir(), ".dsh")`, `--port=3080`, `--port  3080`) all pass with `{"ok":true,"errors":[]}`.

## 根因

`checkDevIsolation` performs exact substring checks solely for `'~/.dsh'`, `'$HOME/.dsh'`, and `'--port 3080'`, ignoring braced shell variable expansion (`${HOME}/.dsh`), Node.js `os.homedir()` path construction, equals-syntax flags (`--port=3080`), and repeated whitespace (`--port  3080`).

Boundary: isolated `runtime/harness-home` references and ephemeral/non-3080 ports must stay green; `tools/dev/env.sh` and docs remain valid.

## 复现

Run `checkDevIsolation(tmp)` on a temp repo with valid `tools/dev/env.sh`, `docs/engineering/dev-environment.md`, `AGENTS.md`, `tools/dev/README.md`, `package.json`, `<tmp>/probes/ok.ts`, `<tmp>/checks/ok.ts`, plus:
- `<tmp>/tools/bad.sh`:
  ```sh
  export DSH_HOME="${HOME}/.dsh"
  dsh --port=3080
  dsh --port  3080
  ```
- `<tmp>/tools/bad.ts`:
  ```ts
  import os from "node:os"; import path from "node:path"; export const h = path.join(os.homedir(), ".dsh")
  ```

Observed output:
```json
{"ok":true,"errors":[]}
```

Expected output: `ok: false` reporting both `<tmp>/tools/bad.sh` and `<tmp>/tools/bad.ts`.

## 本该红的检查

检查面：开发隔离门禁（字面量覆盖）。门禁测试仅传入三种精确字面串，未覆盖等价 shell/Node/flag 写法。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/repo-gates.test.ts :: dev-isolation rejects braced HOME, homedir join, and alternate port 3080 spellings
- 必须保持：合法的 `runtime/harness-home` 与非 3080 端口（如 0 或 3132 隔离实例配置）保持通过。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/repo-gates.test.ts :: dev-isolation rejects braced HOME, homedir join, and alternate port 3080 spellings` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1059-dev-isolation-literal-bypass`（反向补丁见下）。

```diff
diff --git b/checks/gates/dev-isolation.ts a/checks/gates/dev-isolation.ts
index a4a10bff..6543369c 100644
--- b/checks/gates/dev-isolation.ts
+++ a/checks/gates/dev-isolation.ts
@@ -34,34 +34,19 @@ export function checkDevIsolation(root: string): { ok: boolean; errors: string[]
     }
     codeFiles.push(...found)
   }
-  // Build the forbidden literals/patterns by concatenation so this gate does not match itself.
-  const dshDir = '.dsh'
-  const globalHome = ['~', dshDir].join('/')
-  const homeHome = ['$HOME', dshDir].join('/')
-  const bracedHome = ['${HOME}', dshDir].join('/')
-  const homedirJoinRe = new RegExp(`\\bhomedir\\s*\\(\\s*\\)[^\\n]*['"\`]\\/?${dshDir.replace('.', '\\.')}['"\`/]`)
-  const globalPortRe = new RegExp(['--port', '(?:=|\\s+)', '3080\\b'].join(''))
-  // Allow only isolation guard files that name the global home solely to refuse it.
-  const GLOBAL_HOME_GUARD_ALLOW = new Set([
-    'tools/dev/lib/dev-instance.ts',
-    'tools/dev/lib/e2e-sandbox.ts',
-    'probes/analyze/runs.ts',
-    'probes/e2e/session.ts',
-  ])
+  // Build the forbidden literals by concatenation so this gate does not match itself.
+  const globalHome = ['~', '.dsh'].join('/')
+  const homeHome = ['$HOME', '.dsh'].join('/')
+  const globalPort = ['--port', '3080'].join(' ')
   for (const file of codeFiles) {
-    const rel = path.relative(root, file).split(path.sep).join('/')
     const lines = fs.readFileSync(file, 'utf8').split('\n')
       .filter(line => !line.trim().startsWith('#'))
     for (const line of lines) {
-      if (line.includes(globalHome) || line.includes(homeHome) || line.includes(bracedHome)) {
+      if (line.includes(globalHome) || line.includes(homeHome)) {
         errors.push(`${path.relative(root, file)} references the global home`)
         break
       }
-      if (homedirJoinRe.test(line) && !GLOBAL_HOME_GUARD_ALLOW.has(rel)) {
-        errors.push(`${path.relative(root, file)} references the global home`)
-        break
-      }
-      if (globalPortRe.test(line)) {
+      if (line.includes(globalPort)) {
         errors.push(`${path.relative(root, file)} binds the global GUI port 3080`)
         break
       }
```

## 修复关联

- `checks/gates/dev-isolation.ts`
- `tools/dev/env.sh`
