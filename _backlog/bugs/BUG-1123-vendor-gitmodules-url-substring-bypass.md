---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: round7-unanchored-substring-match
---

# BUG-1123: checkVendor validates .gitmodules upstream URL with unanchored text.includes(urlStr)

## 症状

Setting `.gitmodules` `url = https://evil.example/fork.git?orig=<urlStr>` passes `checkVendor` cleanly.

## 根因

`checks/gates/vendor.ts` (`checkVendor`) checks `if (!urlStr || !text.includes(urlStr))` instead of parsing `submodule.<name>.url` and comparing exact equality. Boundary: exact matching URL stays accepted.

## 复现

Temp repo with `MANIFEST.json` url `https://github.com/example/dsh.git` and `.gitmodules` `url = https://evil.example/fork.git?orig=https://github.com/example/dsh.git`:
- `r.errors.filter(e => e.includes("gitmodules") || e.includes("URL"))` → `[]`.

## 本该红的检查

`vendor.test.ts` 缺少包含原 URL 子串的恶意 `.gitmodules` URL 反例。

## 修复编组

- 编组: cluster
- 共同契约: Version range and immutable upstream URL checks must parse and compare exact boundaries instead of using unanchored `.includes()`.
- 同组: BUG-1122, BUG-1123

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.ts` :: `requires exact submodule URL equality in .gitmodules`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/gates/vendor.ts` (`checkVendor`)
- 来源：Round 7 Hunter #5。
