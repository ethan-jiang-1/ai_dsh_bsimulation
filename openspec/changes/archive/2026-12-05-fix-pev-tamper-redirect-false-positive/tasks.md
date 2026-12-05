# Tasks

## 1. Tighten PEV shell redirect target detection

- [x] 1.1 Add failing regression `BUG-586: a read-only cat/sed with 2>/dev/null mentioning VALIDATE.md is not tampering` in `tests/lib/gates/gates.spec.mjs`
- [x] 1.2 Split `SHELL_REDIRECT_VALIDATE` out of `SHELL_MUTATE` and extract `shellCommandText` in `packages/bizsim-pack/src/lib/gates/pev.mjs`
- [x] 1.3 Audit sibling `packages/bizsim-pack/src/host/trace-log.mjs` (`SHELL_REDIRECT_PROTECTED_RE` already excludes `/dev/null` and `>&`)

## 2. Sighting

- [x] 2.1 Real entry: `bsim check . --gate pev` / `checkPev` on Lead session JSONL containing `cat pev/a/iter-1/VALIDATE.md 2>/dev/null | head -30` passes without tamper error, while `echo x 1> pev/a/iter-1/VALIDATE.md` fails with `Lead session directly modified VALIDATE.md`
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-586-pev-tamper-false-positive-forces-rerun` applies reverse patch to `packages/bizsim-pack/src/lib/gates/pev.mjs` and confirms `BUG-586` fails RED, then restores GREEN

## Delivery Record

- 外部行为: Lead 用带 `2>/dev/null`、`2>&1` 或重定向至无关文件的只读命令读取 `VALIDATE.md` 时，`bsim check . --gate pev` 不再误报篡改并逼迫 rerun
- 影响面: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate false positive / false negative on shell tool call regex
- 选层理由: `tests/lib/gates/gates.spec.mjs` 直接驱动真实 `checkGate(runDir, 'pev')` 与 `LeadSession` JSONL（与 CLI 同一门禁路径）；更低层纯正则单测看不到 JSONL tool payload 解析与 verdict/child session 上下文
- 台阶: 3
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/gates/gates.spec.mjs tests/lib/gates/pev-contract.e2e.mjs` (23/23 pass)
- 证据坐标: `tests/lib/gates/gates.spec.mjs` (`BUG-586`) + `pnpm backlog:prove-red BUG-586-pev-tamper-false-positive-forces-rerun`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-586" tests/lib/gates/gates.spec.mjs` -> `FAIL: Lead session directly modified VALIDATE.md (bash)` on `cat pev/a/iter-1/VALIDATE.md 2>/dev/null | head -30`
- 未执行的检查: none

## Deviation Register

- none: contract-conforming PEV gate anti-tamper fix within `run/gates`
