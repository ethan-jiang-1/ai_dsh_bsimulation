---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-rule-enforcement-truth
family: placeholder-predicate-gap
---

# BUG-1187: Delivery Record.删除项 accepts placeholder / non-field text (—, TODO, bare none, fenced code block, indented next line)

## 症状

rev-4 fixture 的 `删除项` gate 对 `—`、`TODO`、裸 `none`、只写在 fenced code block 里、
空字段借下一行缩进、都 PASS（0 errors）；control 缺字段是红的。
gate 自己的 message 要求点名被删掉的 rule/gate/lane「或说明为什么还不能删」，
`—`/`TODO`/`none` 什么都没说。

```text
missing (control, red): [ 'Delivery Record.删除项 is empty — …' ]
em dash only: PASS (0 errors)
TODO: PASS (0 errors)
bare none: PASS (0 errors)
only inside a fenced code block: PASS (0 errors)
empty field + indented next line: PASS (0 errors)
```

## 根因

`checks/gates/openspec.ts` 的 `isPlaceholderValue` 不把 `—`/`TODO`/裸 `none` 当 placeholder；
`field()`（`tools/backlog/card.ts`）把任何缩进行当 continuation，也不跳过 code fence。

owner: `checks/gates/openspec.ts`（`删除项` 校验）与 `tools/backlog/card.ts`（`field`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f7-subtraction-placeholder.ts
```

## 本该红的检查

没有任何测试断言 rev-4 的 `删除项` requirement 能变红；46803f4b 只把它加进现有 rev-4 fixture。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: placeholder-predicate-gap
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 上述五种 placeholder/非字段文本都必须红。
- 保持绿色: 真实答案（点名删掉的 rule/gate/lane）仍 PASS。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/openspec.ts`
- `tools/backlog/card.ts`
- 来源：Round 8 rule-enforcement hunter。
