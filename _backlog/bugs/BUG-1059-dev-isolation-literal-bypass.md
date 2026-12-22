---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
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

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1059`（反向补丁待落修时填）

## 修复关联

- `checks/gates/dev-isolation.ts`
- `tools/dev/env.sh`
