---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-684: The pack README links a retired docs/reference/decisions.md


# BUG-684: The pack README links a retired docs/reference/decisions.md

## 症状

No docs/reference/decisions.md in the tree, so the absolute master URL 404s. Every other absolute GitHub link in the audited docs maps to an existing file.

契约：packages/bizsim-pack/README.md:200 — "see [decisions](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/reference/decisions.md) D3"

影响：The pack README is the page a publisher/consumer reads; its only pointer to why `finance` is not a preset (D3) dead-ends, so the deferred-work note cannot be verified from the shipped docs.

## 根因

期望：The decisions ledger resolves (or the reference names the current openspec/specs decision record).

文档与实现分叉：`docs/reference/decisions.md — missing; docs/reference/ contains only spec-trace.md and surface-redirects.md`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
ls docs/reference/  ->  spec-trace.md, surface-redirects.md; test -e docs/reference/decisions.md  ->  exit 1.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the pack README links only existing documents`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the pack README links only existing documents`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`docs/reference/decisions.md — missing; docs/reference/ contains only spec-trace.md and surface-redirects.md`
