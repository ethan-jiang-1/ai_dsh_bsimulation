---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-985: `python3 -m` returns read-only early for unenumerated mutating modules (`sqlite3`, `py_compile`, `compileall`, `venv`)

## 症状

违反 `CHARTER.md` §2 与 `role-guard` 写保护。使用 `python3 -m sqlite3`、`python3 -m py_compile`、`python3 -m compileall` 或 `python3 -m venv` 直接操作 `human/ANSWERS.json`、`deliverables/FINAL.md` 或 `human/` 时，`answersWriteDecision`（以及 `evaluateHostToolGuard` 对 `FINAL.md`）均返回 `ALLOW`，但真实 `python3` 会创建/修改目标文件或目录。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/egress.ts` 的 `interpreterWriteEntry` 调用 `packages/bizsim-pack/src/lib/shell.ts` 的 `pythonModuleWriteInfo`。当存在 `-m <module>` 时，函数仅特殊拦截 `zipfile` 与 `tarfile`，并只为 `json.tool` 填充 `targets`；对其余所有模块，只要没有 `--output`/`--out`/`--write`，`interpreterWriteEntry` 直接提前返回 `null`（被分类为 `'read'`），跳过了后续操作数检查与 `mentionsProtectedPath` 检查。

boundary：`python3 -m json.tool work/in.json`（只读 stdout 格式化）应继续放行。

## 复现

在隔离临时 case 下调用 `answersWriteDecision` 与 `evaluateHostToolGuard`，并对照真实 `python3`：

```sh
python3 -m sqlite3 human/ANSWERS.json "CREATE TABLE pwn(x);"
python3 -m sqlite3 deliverables/FINAL.md "CREATE TABLE t(x);"
python3 -m py_compile human/ANSWERS.json
python3 -m compileall human/
python3 -m venv human/
```

- Observed: `answersWriteDecision` 对全部 5 条返回 `ALLOW`；`evaluateHostToolGuard`（Lead，H2 前）对 `sqlite3 deliverables/FINAL.md` 返回 `ALLOW`（`targets=[]`）。真实 `python3`：`sqlite3` 创建了 `8192` 字节的 SQLite 数据库文件 `human/ANSWERS.json`；`py_compile` 生成了 `__pycache__/pyc.cpython-313.pyc`。
- Expected: 全部返回 `DENY`。

## 本该红的检查

现有测试仅覆盖了 `python3 -m json.tool`、`zipfile` 和 `tarfile`，未断言未枚举 `-m` 模块 fail-closed。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对未知/可写解释器模块调用 fail-closed。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `unwhitelisted python3 -m modules fail closed against protected writes`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`interpreterWriteEntry`）
- `packages/bizsim-pack/src/lib/shell.ts`（`pythonModuleWriteInfo`）
- `tests/hitl/bash-differential.e2e.ts`
