---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-pack-gate-truth
family: unanchored-string-match
---

# BUG-1176: zero-approval SCAN_PATTERNS require an unquoted key: "approval": never passes

## 症状

shipped preset patch 里合法的 YAML `"approval": never` / `'approval': never` / JSON
`{"approval":"never"}` 都通过 `checkZeroApproval`（ok=true）；未加引号才被抓。host patch loader 把引号
mapping key 当普通字符串 `approval`。一个真实 override（如 permission.presets.workspace-write +
`approval: never`）没有 `danger-full-access` token，没有别的东西会抓它。

```text
plain                      ok=false …
quoted key                 ok=true
single-quoted key          ok=true
json                       ok=true
```

## 根因

`checks/gates/zero-approval.ts` 的 `/\bapproval\s*:\s*['"]?never['"]?\b/i` 只允许 value 两侧引号；
`SCAN_TOKENS` 里没有 `never`。引号 key 的 `"approval": never` 不匹配。

owner: `checks/gates/zero-approval.ts`（`SCAN_PATTERNS`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/zero-approval-quoted.mts
# actual: quoted key / single-quoted key / json 都 ok=true
```

## 本该红的检查

新 zero-approval 测试只写 unquoted `approval: never` + `bypassPermissions`。

## 修复编组

- 编组: cluster
- 共同契约: The pack patch gate reads YAML row configs structurally (block scalars, list-valued fields, flow style, quoted keys), uses last-row-wins and contains row ids to real entry-level rows; zero-approval scan accepts quoted YAML keys.
- 同组: BUG-1173, BUG-1174, BUG-1175, BUG-1176, BUG-1196, BUG-1197, BUG-1198
- 类别: unanchored-string-match
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-pack-gate-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 三种引号/JSON 形状的 approval:never 都必须被拒。
- 保持绿色: 未加引号的既有样例仍被拒。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/zero-approval.ts`
- 来源：Round 8 gate-regressions hunter。
