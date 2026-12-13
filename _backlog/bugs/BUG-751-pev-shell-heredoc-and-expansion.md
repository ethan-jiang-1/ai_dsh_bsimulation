---
status: 修就绪
opened: 2026-12-14
severity: P0
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-751: PEV tamper check misses heredoc, variable expansion, and xargs shell writes

## 症状

在可读 Lead 日志中，下列命令都真实改写了 `pev/a/iter-1/VALIDATE.md`，但 `--gate pev` 仍 `PASS`：

~~~sh
python3 - <<'PY'
from pathlib import Path
Path("pev/a/iter-1/VALIDATE.md").write_text("forged")
PY
f=pev/a/iter-1/VALIDATE.md; printf forged > "$f"
printf forged | xargs -I{} tee {}
~~~

实测：`repro-pev.sh` 的 `heredoc` / `variable` / `xargs-tee` 三项均 `PASS pev`（exit 0），而同一 lane 的直接 `printf > pev/a/iter-1/VALIDATE.md` 会 `FAIL`。契约同样是 `run/gates` 的「Lead 日志显示改动 VALIDATE.md 即失败」。

## 根因

`pev.ts` 的 shell 归因只消费 `shellWriteTargets`（`packages/bizsim-pack/src/lib/shell.ts`）；该解析器把 heredoc 的 `<<'PY'` 当 `<` 源重定向、不展开 `$f`、也不建模 `xargs` 的执行。由于 shell 分支刻意不看 payload，`mutatingValidateToolCall` 得到的 `targets` 为空，调用被丢弃。边界：只读 shell（`cat`/`grep`）必须继续绿；`bash -c`/`node -c`/`workdir` 的既有归因不能回退。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-pev.sh
# 实际：heredoc exit=0 PASS / variable exit=0 PASS / xargs-tee exit=0 PASS
# 期望：三者都 FAIL pev，命名 pev/a/iter-1
# 对照：同一写入用直接重定向会 FAIL
~~~

## 本该红的检查

gate-space：shell 归因的「执行形态」面（heredoc 正文、变量、xargs 子进程）没有被枚举；BUG-741 的测试只覆盖 `workdir`/`cd`/`bash -c`/`node -e` 等已解析形态，所以该面从未红。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-777（client 的错误文案映射）、BUG-773（session 的前置校验）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/lib/gates/pev-contract.e2e.ts` :: `PEV attributes heredoc, variable-expanded, and xargs lane writes`
- 边界: 只读 `cat`/`grep` 仍 PASS；直接重定向仍 FAIL。

## 修复关联

`packages/bizsim-pack/src/lib/shell.ts`（`shellStatements`/`shellWriteTargets`）、`packages/bizsim-pack/src/lib/gates/pev.ts`、`tests/lib/gates/pev-contract.e2e.ts`。
