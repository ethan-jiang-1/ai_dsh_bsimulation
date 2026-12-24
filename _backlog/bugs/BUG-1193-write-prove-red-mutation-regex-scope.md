---
status: 调查中
opened: 2026-12-25
severity: P2
source: toolchain
fix: none
family: none
---

# BUG-1193: writeProveRedMutation matches /^- 变异:/m on the whole card: rejects valid * / spaced bullets and rewrites another section

## 症状

`redGreenEvidence()` 的 `field()` 正则 `^[-*][ \t]*变异:` 接受 `* 变异:` 与 `-  变异:`，但
`writeProveRedMutation` 用 `/^- 变异:.*$/m` 扫整张卡：
- 合法 `* 变异:` / `-  变异:` 的卡在全部证明通过后 `--write-cards` 抛 `## 红绿证据 needs 变异`；
- 若前面 section（如 `## 复现`）有一行 `- 变异: old`，被改写的是那一行，`## 红绿证据` 的 变异 行仍 stale。
  gate 本身接受 asterisk 形式（`redGreenErrors` 返回 []），只有 writer 抛。

```text
asterisk-bullet: writeProveRedMutation threw: Error: BUG-1130-sample: ## 红绿证据 needs 变异
spaced-bullet: writeProveRedMutation threw: Error: … needs 变异
earlier-section line rewritten: true
evidence mutation after write: "old evidence line"
```

## 根因

writer 不用 `section(text, '红绿证据')` / `field()`；正则既锁死一个 hyphen+space，也不限定 evidence section。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-write-mutation.ts
```

## 本该红的检查

新的 `--write-cards` 测试只用模板的 `- 变异:` 形状，也没有 earlier-section 行。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— writer 必须用与 reader 相同的 field 规则且只改 `## 红绿证据` 内的行。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/prove-red.ts`
- 来源：Round 8 closeout-proof hunter。
