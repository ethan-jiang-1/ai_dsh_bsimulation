---
status: 修就绪
opened: 2026-11-23
severity: P2
fix: none
---

# BUG-242: manual-drift-reports-unreadable-as-missing

## 症状

当 case 中的手册文件（如 `AGENTS.md`、`NODES.md`、`method-library.md`、`question-patterns.md` 或 `reference/*`）因权限不可读（`EACCES`，例如 `chmod 000`）或被替换为目录（`EISDIR`）时，`manualDrift` 与 `describeManualDrift` 将其错误归类为 `missing` 而 `unreadable` 为空；此外当 `reference/PHASES.md` 不可读（非 `GrammarError`）时，`manualDrift` 还会直接跳过所有 `reference/*` 文件的漂移检查。这违反 `openspec/specs/run-gates/spec.md#L661-L665`（"the file is reported unreadable, not missing"）以及 `manual.mjs` 自身契约注释（不可读文件必须归入 `unreadable` 而非误导用户去拷贝一个已存在的文件）。

实测输出：
- `fs.chmodSync(path.join(runDir, 'AGENTS.md'), 0o000)` 后：
  - `manualDrift(runDir)` -> `{ stale: [], missing: [ 'AGENTS.md' ], unreadable: [] }`
  - `describeManualDrift(runDir)` -> `run manual does not match the pack (missing AGENTS.md); compare packages/bizsim-pack/scaffold before trusting this run`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: run 目录内 `AGENTS.md` 等手册或 `reference/*` 文件存在，但权限不可读（`EACCES`）或是目录（`EISDIR`）。
- **mechanism**: `packages/bizsim-pack/src/lib/manual.mjs` 中的 `runText(target)` 捕获异常后只识别 `if (error instanceof GrammarError) return { unreadable: target };`，随后紧接一句 `return null;` 把 `EACCES` / `EISDIR`（以及任何其他非 `GrammarError` 读错）都折叠成与文件不存在相同的 `null`。同时因为 `catch` 块里有一条 `if` 分支，也绕过了 `checks/gates/document-only.mjs` 的 `no-silent-error-collapse` 检查。且外层第 70 行 `if (runText(path.join(runDir, 'reference/PHASES.md')) !== null)` 把 `reference/PHASES.md` 的 `EACCES`/`EISDIR` 当成“旧版不存在 `reference/`”，静默跳过整个 `reference/` 检查。
- **owner**: `packages/bizsim-pack/src/lib/manual.mjs` 中的 `manualDrift` / `runText`。
- **boundary**: 文件真实不存在（`ENOENT`）时仍必须归入 `missing`；早于 `reference/PHASES.md` 的旧 run 在 `reference/PHASES.md` 确实不存在（`null`）时仍不检查 `reference/`；`GrammarError`（越界 symlink）继续归入 `unreadable`。
- **falsifier**: 在 `runText` 中对 `ENOENT`（`files.exists(target)` 为 false）返回 `null`，对 `GrammarError`、`EACCES`、`EISDIR`、`ENOTDIR` 返回 `{ unreadable: target }`（未知异常上抛），再跑同一 repro 时 `manualDrift(runDir)` 返回 `{ stale: [], missing: [], unreadable: ['AGENTS.md'] }`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { manualDrift, describeManualDrift } from './packages/bizsim-pack/src/lib/manual.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug242-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  fs.chmodSync(path.join(runDir, 'AGENTS.md'), 0o000);
  console.log(manualDrift(runDir));
  console.log(describeManualDrift(runDir));
  fs.chmodSync(path.join(runDir, 'AGENTS.md'), 0o600);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`manualDrift` 输出 `{ stale: [], missing: [ 'AGENTS.md' ], unreadable: [] }`，`describeManualDrift` 输出 `missing AGENTS.md`。

## 本该红的检查

- **静态领域门禁 / 执行面**：`checks/gates/document-only.mjs` 的 `no-silent-error-collapse` 仅匹配只做 `return null` 的简单 `catch` 块，而 `runText` 的 `catch` 块先判 `if (error instanceof GrammarError)` 后 `return null` 绕过了静态检查；且现有测试未对 `AGENTS.md` / `reference/` 注入 `EACCES` / `EISDIR`。

## 修复编组

- 编组: solo
- 不并组: BUG-230: different module/contract (`cockpit/cases.mjs` workspace scan)

## 修好判据

- 永久回归: `tests/lib/gates/` 或 `tests/lib/run/` :: `manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing`
- boundary: 真实缺失仍入 `missing`，老 run 缺失 `reference/PHASES.md` 仍跳过 `reference/*`，正常手册对比结果不变。

## 红绿证据

- 先红: 补丁合入前执行上述回归测试
- 后绿: 修复后同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-242`

```diff
```

## 修复关联

- `packages/bizsim-pack/src/lib/manual.mjs` (`manualDrift`, `describeManualDrift`)
- `checks/gates/document-only.mjs` (`no-silent-error-collapse`)
