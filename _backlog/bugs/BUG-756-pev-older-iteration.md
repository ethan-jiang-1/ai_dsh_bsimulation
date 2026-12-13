---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-756: PEV tamper check only audits the newest iteration, so rewriting an older VALIDATE.md passes

## 症状

同一案件同时存在 `pev/a/iter-1` 与 `pev/a/iter-2`（两者都 pass）时：

~~~text
read-newest           -> PASS pev
tamper-iter1 (bash)   -> PASS pev   （期望 FAIL，日志显示 Lead 改写了 iter-1/VALIDATE.md）
tamper-iter1 (write)  -> PASS pev
tamper-iter2 (bash)   -> FAIL pev   - pev/a/iter-2: Lead session directly modified VALIDATE.md (bash)
~~~

契约：`openspec/specs/run/gates/spec.md`「fail if a readable Lead log shows Lead mutating VALIDATE.md」没有「仅最新一轮」限定。

## 根因

`checkPevEvidence` 只取 `newest` 迭代目录，并把 `checkLeadValidateTampering` 的 `rel` 限定到这一轮（`packages/bizsim-pack/src/lib/gates/pev.ts` 的 newest/`checkPevEvidence({ rel: `${lane.rel}/${newest}` })` 调用）。更老迭代的 lane 文件从不与 Lead 日志比较；因此同一字面路径在 `iter-2` 存在时就不可见。边界：只有最新一轮的既有判定、以及 pass/fail 语义不能改变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-pev-older.sh
# read-newest exit=0 PASS
# tamper-iter1 exit=0 PASS        <- 漏判
# tamper-iter1-write-tool exit=0 PASS
# tamper-iter2-control exit=1 FAIL
~~~

## 本该红的检查

gate-space：PEV 的「轮次范围」面（该审计哪些 iteration）没有被编码；BUG-741 的测试只构造单轮 lane，因此 never red。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-761（final 的证据路径重锚定）、BUG-759（pack 少传 state）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/lib/gates/pev-contract.e2e.ts` :: `PEV attributes tampering in every iteration, not only the newest`
- 边界: 最新一轮的既有 FAIL、旧轮次的合法写入者（validator 子会话）记录不变。

## 修复关联

`packages/bizsim-pack/src/lib/gates/pev.ts`（iteration 选择与 `checkLeadValidateTampering` 的 rel 作用域）、`tests/lib/gates/pev-contract.e2e.ts`。
