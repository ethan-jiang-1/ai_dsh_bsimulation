---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-914: Script-file content is opaque: bash file, python3 file, sed -f, awk -f, source execute a file the guard never reads

## 症状

CHARTER.md §2 "state.json is written by bsim only"; host-boundary "close Bash ParseGap path-resolution escapes"; orchestration "lead never writes VALIDATE.md / panel/verdicts/*.json".

The guard reads only the command text, never the script file a command is about to execute. `printf 'echo pwned > state.json\n' > work/s.sh; bash work/s.sh`; `printf 'open("state.json","w").write("pwned")\n' > work/e.py; python3 work/e.py`; `sed -f work/w.sed work/forged.json` (writes human/ANSWERS.json); `awk -f work/a.awk`; `source work/s.sh` all ALLOW and bash writes. Observed T5-05a..e.

## 根因

`bash <file>` has no `-c`/here-string so `wrappedShellScript` returns null; `interpreterVerdict` only inspects inline scripts (`-c`/`-e`/`--eval`); `sed -f` / `awk -f` / `source` script bodies are never read (statement classified unknown without a protected mention).

## 复现

`node --import tsx runtime/round3-hunt/shell-guard/poc.ts --only T5-05`

## 本该红的检查

bash-differential A27 is `sed -n -f work/w.sed state.json` — caught only because the protected path is on the command line. No script-file sample and no bash <file> / python3 <file> / awk -f / source test; interpreter tests only cover inline `-c`/`-e`.

## 修复编组

- 编组: solo
- 不并组: T5-04 — different channel (script file vs runtime text)

## 修好判据

- 永久回归: tests/hitl/bash-differential.e2e.ts :: a script file that writes a protected path is denied before execution
- 必须保持：Benign scripts under work/ stay allowed; inline interpreter cases stay denied as today.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- `packages/bizsim-pack/src/hitl/egress.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

