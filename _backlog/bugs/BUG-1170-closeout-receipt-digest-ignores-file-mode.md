---
status: 修就绪
opened: 2026-12-25
severity: P1
source: toolchain
fix: round8-closeout-proof-truth
family: runner-gate-selection-gap
---

# BUG-1170: hashFileList ignores file mode: chmod -x tools/dev/run-silent.sh keeps the test:checks HIT

## 症状

`tests/checks/dev/run-silent.test.ts` 断言 `fs.statSync(tools/dev/run-silent.sh).mode & 0o111 !== 0`。
去掉 executable bit 后 digest 不变，`hasCommandReceipt(root, 'test:checks')` 仍 true——closeout 会跳过
一个本应失败的 lane。

```text
mode after chmod: 0 (0 = non-executable)
digests unchanged after chmod: true
test:checks stale HIT after chmod -x: true
test:spec stale HIT after chmod -x: true
```

## 根因

`tools/dev/closeout-receipt.ts` 的 `hashFileList` 只 hash `file:<rel>\0<len>\0` + 内容 + `\0`；
`st.mode` 只用于 `other:` 条目，也不看 git index mode（`git ls-files` 只取名字）。

owner: `tools/dev/closeout-receipt.ts`（`hashFileList`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-mode-digest.ts
```

## 本该红的检查

没有 receipt 测试改动 mode bit；digest fixture 只写内容。

## 修复编组

- 编组: cluster
- 共同契约: Closeout receipts and prove-red tooling must digest every input the covered suites read and parse patch/card evidence structurally.
- 同组: BUG-1169, BUG-1170, BUG-1171, BUG-1172, BUG-1193, BUG-1194, BUG-1195
- 类别: runner-gate-selection-gap
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/dev/round8-closeout-proof-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— chmod -x 后 test:checks 的 receipt 不得命中。
- 保持绿色: 内容不变的正常 digest 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/dev/closeout-receipt.ts`
- 来源：Round 8 closeout-proof hunter。
