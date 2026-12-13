---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-762: The shell fence treats find's -fprint0/-fprintf output primaries as reads, a write path to ANSWERS.json

## 症状

在真实案件上调用 `answersWriteDecision`：

~~~text
bash {command:"find . -fprint0 human/ANSWERS.json"}          -> ALLOW (null)
bash {command:"find . -fprintf human/ANSWERS.json 'x'"}      -> ALLOW (null)
bash {command:"find . -fprint human/ANSWERS.json"}           -> DENY BIZSIM_HITL_SHELL_WRITE_DENIED
~~~

GNU findutils 的 `-fprint0`/`-fprintf` 会打开并截断目标文件；本机 BSD find 对两个 primary 报 `unknown primary`（平台说明），Linux CI 上同一命令行会真的写。契约：`egress.ts` 自己的规则「Several "read" commands can be pointed at an output file … A statement that names a protected path is a write then」。

## 根因

`findVerdict`（`packages/bizsim-pack/src/hitl/egress.ts`）只枚举 `-delete|-exec|-execdir|-ok|-okdir|-fprint|-fls`，漏了 `-fprint0` 与 `-fprintf`；statement 因此被判 read。边界：普通 `find` 列举、`-print` 仍必须允许；字面 deny 的既有形态不变。

## 复现

~~~sh
node --import tsx/esm runtime/explore/fence-explorer/probe5-fp.ts
# 期望三行都 DENY；实际前两行 ALLOW
# 本机 BSD find 执行 -fprint0 会报 unknown primary；决策缺口与平台无关
~~~

## 本该红的检查

gate-space：read-only head 的「输出 primary」面；现有 allowlist 只覆盖已枚举的 `-fprint`。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-766（列表布局）、BUG-777（错误呈现）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `find -fprint0 and -fprintf are writes, not reads`
- 边界: `find . -name …`、`-print` 仍允许；普通 protected 写仍拒绝。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`findVerdict`）、`tests/hitl/egress.spec.ts`。
