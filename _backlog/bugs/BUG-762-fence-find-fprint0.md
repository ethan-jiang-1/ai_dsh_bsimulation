---
status: 调查中
opened: 2026-12-14
severity: P1
fix: none
family: none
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

- 编组: solo
- 不并组: BUG-752（glob 名称隐藏；这里路径是字面量）

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `find -fprint0 and -fprintf are writes, not reads`
- 边界: `find . -name …`、`-print` 仍允许；普通 protected 写仍拒绝。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`findVerdict`）、`tests/hitl/egress.spec.ts`。
