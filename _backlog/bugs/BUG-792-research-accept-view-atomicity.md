---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: none
family: command-commit-atomicity
---

# BUG-792: BUG-792: research accept updates sources.json, then fails the BASIS row

## 症状

在 approved plan + recorded source + `reviewed` 的 case 上，把 `basis/BASIS.md` 换成同名目录：

~~~text
bsim research accept <case> --source SRC-2 --reviewer DEC-001  -> exit 2
basis/sources.json: SRC-2 "readiness": "evidence_ready"
basis/BASIS.md:     没有 SRC-2 行（是目录）
journal.md:         没有 accept 行
~~~

两个视图对同一份 readiness 给出不同答案，命令报告失败；恢复 BASIS.md 后重试会再写一遍 journal。

契约：`run/protocol::Public research runs only from an approved frozen batch with provenance`
（"`bsim research record` and `accept` SHALL record full provenance in one auditable batch"）+
`artifacts/basis::Captured research is a reference-only source until accepted`。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts::accept` 依次调用
`writeSources`（basis/sources.json）→ `updateSourceReadiness`（basis/BASIS.md）→ `appendJournal`；
`src/lib/research.ts` 的两个 writer 各自 `writeAtomic`，三段写没有共享事务。owner 是 accept handler 与 writer 组。

边界：正常 accept 仍必须让三个视图同时更新；reviewer id、phase=reviewed、`kind=url` 的拒绝不变；
`research record` 的 SRC 单调与四视图一致（BUG-785）不变。

## 复现

1. 按 `tests/lib/method/research.e2e.ts::plannedAtBasis()` 造 case：plan → approve → advance framed,basis → record → advance simulated,reviewed。
2. `rm <case>/basis/BASIS.md && mkdir <case>/basis/BASIS.md`
3. `node packages/bizsim-pack/scripts/bsim/cli.mjs research accept <case> --source SRC-2 --reviewer DEC-001; echo exit=$?`
   → `exit=2`；`bsim: basis/BASIS.md: is a directory, not a regular file`；
   `grep -A2 SRC-2 <case>/basis/sources.json` → `evidence_ready`（实测）。

## 本该红的检查

`tests/lib/method/research.e2e.ts` 覆盖 accept 的成功路径（三视图一致）与拒绝路径；
没有一个用例让 BASIS.md 的写失败，然后读 sources.json。缺的是「同一采集的多视图 = 一次提交」这一维度。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界；它的修复先落，本组的新失败路径继承那条句子）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a research accept whose BASIS write fails leaves no readiness change`
- 边界: 正常 accept 的三视图一致；record 的四视图一致（BUG-785）；reviewer/phase/kind 拒绝不变。

## 红绿证据

- 先红: （落修时填实测）
- 后绿: （落修时填实测）
- 变异: `pnpm backlog:prove-red BUG-792-research-accept-view-atomicity`

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/research.ts`（`accept`）、`packages/bizsim-pack/src/lib/research.ts`（`writeSources`/`updateSourceReadiness`）、`tests/cli/commands.spec.ts`。
