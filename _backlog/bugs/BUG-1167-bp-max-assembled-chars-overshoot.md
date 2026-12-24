---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1167: Assembled BP.md overshoots maxAssembledChars by the truncation note (+170)

## 症状

`limits.maxAssembledChars = 1000` 或 `5000` 时，写出的 `BP.md` 长度是 1170 / 5170 —— 超出预算 170。
契约 lifecycle spec:112 要求 bounded `BP.md`。

```text
{ limit: 1000, bpLength: 1170, overBy: 170 }
{ limit: 5000, bpLength: 5170, overBy: 170 }
```

## 根因

`ingest.ts` 的 `buildDirectoryBpMarkdown` 用 `body.length + header.length` 扣预算，却没扣切完后追加的
`> [Truncated; …]` / `> [Truncated for summary budget; …]` 注记；下一轮 `remaining` 已为负还会再加一条。
边界：不截断的短 BP 正常。

owner: `packages/bizsim-pack/src/lib/ingest.ts`（`buildDirectoryBpMarkdown`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-bp-budget.ts
```

## 本该红的检查

现有测试只断言 limit 450 时含 `/Truncated/`（恰好 432）；从不断言 `BP.md.length <= maxAssembledChars`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 任意 limit 下 BP.md 长度必须 ≤ maxAssembledChars。
- 保持绿色: 不截断的 BP 内容不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest.ts`
- 来源：Round 8 ingest-parsers hunter。
